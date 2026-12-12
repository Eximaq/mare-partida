#!/usr/bin/env python3
"""Check Impel's actual builder hooks in a temporary, scoped package.

This is not a full Pages build. The production builder and its gates are not
modified; selected AST statements run unchanged for this map's files only.
"""
import ast
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
import tempfile
from types import SimpleNamespace
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[3]
BUILDER = ROOT / 'tools/build_pages.py'
MODULES = ['impel-down-living-data.js', 'impel-down-living-terrain.js', 'impel-down-living.js']
ASSET_DIR = Path('assets/impel-down/living-prison')


def run_nodes(nodes, scope):
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(BUILDER), 'exec'), scope)


def writes_list(node):
    if isinstance(node, (ast.Assign, ast.AugAssign)):
        targets = node.targets if isinstance(node, ast.Assign) else [node.target]
        return any(isinstance(t, ast.Name) and t.id in ('web_files', 'review_scripts', 'living_world_modules') for t in targets)
    if isinstance(node, ast.Expr) and isinstance(node.value, ast.Call):
        call = node.value.func
        return isinstance(call, ast.Attribute) and isinstance(call.value, ast.Name) and call.value.id == 'web_files'
    if isinstance(node, ast.If):
        return any(writes_list(child) for child in node.body + node.orelse)
    return False


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = []

    def handle_starttag(self, tag, attrs):
        if tag == 'script':
            src = dict(attrs).get('src')
            if src:
                self.sources.append(src)


def verify():
    nodes = ast.parse(BUILDER.read_text(encoding='utf-8')).body
    sys.path.insert(0, str(BUILDER.parent))
    from player_v6_release import MODULES as player_modules
    from runtime_image_delivery import load_runtime_images, retired_runtime_sources
    item_art = json.loads((ROOT/'assets/ui/items-approved/manifest.json').read_text(encoding='utf8'))
    ui_art = json.loads((ROOT/'assets/ui/icon-formats/manifest.json').read_text(encoding='utf8'))
    scope = dict(PLAYER_V6_MODULES=player_modules, retired_item_inputs=set(item_art['retiredRuntimePaths']),
                 retired_ui_icon_inputs={icon['source'] for icon in ui_art['entries'] if icon['source'] != icon['runtime']},
                 retired_runtime_inputs=retired_runtime_sources(load_runtime_images(ROOT)), Path=Path, shutil=shutil, hashlib=hashlib, re=re, include_reviews=False,
                 args=SimpleNamespace(static_demo=True))
    run_nodes([n for n in nodes if writes_list(n)], scope)
    listed = scope['web_files']
    for name in MODULES:
        assert listed.count(name) == 1, f'Module must be in web_files exactly once: {name}'
    copy_loop = next(n for n in nodes if isinstance(n, ast.For) and isinstance(n.target, ast.Name)
                     and n.target.id == 'f' and isinstance(n.iter, ast.Name) and n.iter.id == 'web_files')
    version_fn = next(n for n in nodes if isinstance(n, ast.FunctionDef) and n.name == 'version_asset')
    page_loop = next(n for n in nodes if isinstance(n, ast.For) and isinstance(n.target, ast.Name) and n.target.id == 'page')
    assets_loop = next(n for n in nodes if isinstance(n, ast.For) and isinstance(n.target, ast.Name)
                       and n.target.id == 'folder' and isinstance(n.iter, ast.List)
                       and 'assets' in [v.value for v in n.iter.elts if isinstance(v, ast.Constant)])
    with tempfile.TemporaryDirectory(prefix='impel-package-') as work:
        base = Path(work); out = base / 'out'; out.mkdir()
        pages = ['index.html', 'ui-preview.html']
        scope.update(ROOT=ROOT, OUT=out, web_files=MODULES + pages, asset_versions={})
        run_nodes([copy_loop, version_fn, page_loop], scope)
        for name in MODULES:
            assert (out / name).read_bytes() == (ROOT / name).read_bytes(), f'Module changed while copying: {name}'
        for name in pages:
            parser = Scripts(); parser.feed((out / name).read_text(encoding='utf-8'))
            module_urls = [f'{m}?v={hashlib.sha256((ROOT / m).read_bytes()).hexdigest()[:16]}' for m in MODULES]
            for url in module_urls:
                assert url in parser.sources, f'Page did not version a module: {name}: {url}'
            positions = [parser.sources.index(url) for url in module_urls]
            assert positions == sorted(positions), f'Incorrect dependency order: {name}'
            assert parser.sources.index('world-ambient-motion.js') < positions[0], name
        # Run the real asset-copy loop on a scoped source with the final map bytes.
        scoped = base / 'source'; (scoped / 'icones_menu_pirata').mkdir(parents=True)
        shutil.copytree(ROOT / ASSET_DIR, scoped / ASSET_DIR)
        # The existing retirement rule is exercised, without affecting the map.
        (scoped / 'assets/sprites').mkdir(); (scoped / 'assets/sprites/retired.txt').write_text('fixture')
        scope['ROOT'] = scoped
        run_nodes([assets_loop], scope)
        assert not (out / 'assets/sprites').exists(), 'Production asset filter was not applied'
        copied = []
        for source in (ROOT / ASSET_DIR).iterdir():
            if source.is_file():
                relative = ASSET_DIR / source.name
                assert (out / relative).read_bytes() == source.read_bytes(), f'Missing or changed asset: {relative}'
                copied.append(source.name)
        atlas = json.loads((out / ASSET_DIR / 'atlas.json').read_text())
        for sheet in atlas['sheets'].values():
            assert (out / ASSET_DIR / sheet).is_file(), f'Atlas sheet unavailable: {sheet}'
        return {'scope': 'Impel package only; not a full Pages build', 'modules': len(MODULES),
                'versioned_pages': 2, 'atlas_sheets': len(atlas['sheets']), 'copied_assets': copied,
                'source_bytes_preserved': True, 'builder_asset_filter_executed': True}


if __name__ == '__main__':
    print(json.dumps(verify(), ensure_ascii=False, indent=2))
