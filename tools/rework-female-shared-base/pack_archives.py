"""Package unchanged female PNGs in deterministic, stored ZIPs of at most 1 MiB.

Rebuild from the loose assets or an external PNG backup with --source DIR.
Removing loose PNGs requires --remove-loose --backup DIR outside the repository.
The rendering index is read only; the archive index uses the existing HD loader.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import tempfile
import zipfile
import zlib

HERE = Path(__file__).resolve().parent
LIMIT = 1024 * 1024
PNG_NAME = re.compile(r'^[a-f0-9]{64}\.png$')
SHA = re.compile(r'[a-f0-9]{64}')
ORDER = ('garment', 'signedGarments', 'atomicNorth', 'recoveredLayers', 'atomicWeapon')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def references(value):
    if isinstance(value, dict):
        for key, child in value.items():
            yield from references(key)
            yield from references(child)
    elif isinstance(value, list):
        for child in value:
            yield from references(child)
    elif isinstance(value, str):
        yield from SHA.findall(value)


def verify(archive_bytes, members, pngs):
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        if archive.testzip() is not None:
            raise ValueError('ZIP CRC verification failed')
        if archive.namelist() != [key + '.png' for key in members]:
            raise ValueError('ZIP entries differ from the registered order')
        for key in members:
            name = key + '.png'
            info = archive.getinfo(name)
            expected = pngs[key]
            if (not PNG_NAME.fullmatch(info.filename) or
                    info.compress_type != zipfile.ZIP_STORED or
                    info.file_size != len(expected) or
                    info.CRC != zlib.crc32(expected) or info.extra):
                raise ValueError('Invalid stored PNG entry: ' + name)
            data = archive.read(name)
            if data != expected or digest(data) != key:
                raise ValueError('PNG bytes changed inside ZIP: ' + name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=HERE / 'assets')
    parser.add_argument('--backup', type=Path)
    parser.add_argument('--remove-loose', action='store_true')
    args = parser.parse_args()
    source = args.source.resolve()
    if args.remove_loose and source != (HERE / 'assets').resolve():
        parser.error('--remove-loose only removes this package\'s assets directory')
    if args.remove_loose and not args.backup:
        parser.error('--remove-loose requires an external --backup directory')
    if args.backup and args.backup.resolve().is_relative_to(HERE.parents[1]):
        parser.error('--backup must be outside the repository')

    render_bytes = (HERE / 'index.json').read_bytes()
    render = json.loads(render_bytes)
    files = sorted(source.glob('*.png'))
    if not files:
        raise ValueError('No PNG sources; use --source with the external backup')
    pngs = {}
    for file in files:
        if not PNG_NAME.fullmatch(file.name) or file.is_symlink():
            raise ValueError('Unsafe PNG source name: ' + file.name)
        data = file.read_bytes()
        if not data.startswith(b'\x89PNG\r\n\x1a\n') or digest(data) != file.stem:
            raise ValueError('PNG source hash mismatch: ' + file.name)
        pngs[file.stem] = data
    ordered = dict.fromkeys(key for section in ORDER
                            for key in references(render[section]) if key in pngs)
    if set(ordered) != set(pngs):
        raise ValueError('Unreferenced PNG sources: ' + ','.join(sorted(set(pngs) - set(ordered))))

    shards, members, size = [], [], 22  # ZIP end-of-central-directory record.
    for key in ordered:
        cost = len(pngs[key]) + 76 + 2 * len(key + '.png')
        if cost + 22 > LIMIT:
            raise ValueError('One PNG exceeds the archive size limit: ' + key)
        if size + cost > LIMIT:
            shards.append(members)
            members, size = [], 22
        members.append(key)
        size += cost
    if members:
        shards.append(members)

    if args.backup:
        backup = args.backup.resolve()
        backup.mkdir(parents=True, exist_ok=True)
        for key, data in pngs.items():
            file = backup / (key + '.png')
            if file.exists():
                if file.is_symlink() or file.read_bytes() != data:
                    raise ValueError('Existing backup differs: ' + str(file))
            else:
                with file.open('xb') as output:
                    output.write(data)
            if digest(file.read_bytes()) != key:
                raise ValueError('PNG backup verification failed: ' + key)

    index = {'schema': 'hd-source-archives-v1', 'archives': [], 'sources': {}}
    output_dir = HERE / 'archives'
    with tempfile.TemporaryDirectory(prefix='pack-', dir=HERE) as temporary:
        staged = Path(temporary)
        for number, members in enumerate(shards, 1):
            name = f'female-shared-{number:03d}.zip'
            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_STORED) as archive:
                for key in members:
                    info = zipfile.ZipInfo(key + '.png', date_time=(1980, 1, 1, 0, 0, 0))
                    info.compress_type = zipfile.ZIP_STORED
                    info.create_system = 3
                    info.external_attr = 0o100644 << 16
                    archive.writestr(info, pngs[key])
                    index['sources'][key] = {'archive': name, 'path': key + '.png', 'bytes': len(pngs[key])}
            data = buffer.getvalue()
            if len(data) > LIMIT:
                raise ValueError('Archive exceeds 1 MiB: ' + name)
            verify(data, members, pngs)
            (staged / name).write_bytes(data)
            index['archives'].append({'file': name, 'sha256': digest(data), 'bytes': len(data),
                                      'pngCount': len(members), 'compression': 'stored'})
        (staged / 'archive-index.json').write_text(json.dumps(index, indent=2) + '\n')
        output_dir.mkdir(exist_ok=True)
        expected = {row['file'] for row in index['archives']}
        unexpected = {file.name for file in output_dir.glob('*.zip')} - expected
        if unexpected:
            raise ValueError('Existing unregistered archives: ' + ','.join(sorted(unexpected)))
        for row in index['archives']:
            (staged / row['file']).replace(output_dir / row['file'])
        (staged / 'archive-index.json').replace(output_dir / 'archive-index.json')

    if (HERE / 'index.json').read_bytes() != render_bytes:
        raise ValueError('The rendering index changed while packaging')
    if args.remove_loose:
        # Complete backups and verified archives exist before the first removal.
        for file in files:
            if file.read_bytes() != pngs[file.stem]:
                raise ValueError('PNG changed before removal: ' + file.name)
        for file in files:
            file.unlink()
        if not any(source.iterdir()):
            source.rmdir()
    print(json.dumps({'pngCount': len(pngs), 'pngBytes': sum(map(len, pngs.values())),
                      'zipCount': len(shards), 'zipBytes': sum(r['bytes'] for r in index['archives']),
                      'maximumZipBytes': max(r['bytes'] for r in index['archives']),
                      'exactPNGEquivalence': True, 'crcVerified': True,
                      'renderIndexSHA256': digest(render_bytes), 'removedLoosePNGs': args.remove_loose,
                      'archives': index['archives']}, indent=2))


if __name__ == '__main__':
    main()
