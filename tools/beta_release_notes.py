"""Prepare or validate the public release history served by the beta gateway."""
import argparse
import json
import os
import re
import tempfile
from datetime import date
from pathlib import Path

FEED = Path("apps/account-client/server-updates.json")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def validate(note):
    if not isinstance(note, dict) or set(note) != {"id", "date", "title", "changes"}:
        raise ValueError("Nota inválida")
    if not re.fullmatch(r"[a-zA-Z0-9._-]{1,100}", note["id"]):
        raise ValueError("Identificador de versão inválido")
    if date.fromisoformat(note["date"]).isoformat() != note["date"]:
        raise ValueError("Data inválida")
    changes = note["changes"]
    if not isinstance(changes, list) or not 1 <= len(changes) <= 30:
        raise ValueError("Descreva as mudanças publicadas")
    for text, limit in [(note["title"], 120), *((x, 600) for x in changes)]:
        if not isinstance(text, str) or not text.strip() or len(text) > limit:
            raise ValueError("Texto da nota inválido")


def draft(release):
    note = read(release / "server-update.json")
    validate(note)
    if note["id"] != release.name:
        raise ValueError("A nota pertence a outra versão")
    return note


def history(release):
    notes = read(release / FEED)
    if not isinstance(notes, list) or not notes or notes[0] != draft(release):
        raise ValueError("Histórico incompatível com a versão")
    for note in notes:
        validate(note)
    if len({note["id"] for note in notes}) != len(notes):
        raise ValueError("Versão duplicada")
    return notes


def prepare(previous, release, first):
    if previous.resolve() == release.resolve():
        raise ValueError("Prepare uma versão separada da publicada")
    note = draft(release)
    if first and not (previous / FEED).exists() and not (previous / "server-update.json").exists():
        old = []
    else:
        old = history(previous)
    if any(item["id"] == note["id"] for item in old):
        raise ValueError("A versão já está no histórico")
    destination = release / FEED
    payload = json.dumps([note, *old], ensure_ascii=False, indent=2) + "\n"
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as tmp:
        path = Path(tmp.name)
        try:
            tmp.write(payload.encode("utf-8"))
        except BaseException:
            tmp.close()
            path.unlink(missing_ok=True)
            raise
    try:
        path.chmod(0o644)
        os.replace(path, destination)
    finally:
        path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    prep = commands.add_parser("prepare")
    prep.add_argument("previous", type=Path)
    prep.add_argument("release", type=Path)
    prep.add_argument("--first", action="store_true", help="Inicializar histórico de uma beta anterior sem notas")
    check = commands.add_parser("check")
    check.add_argument("release", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "prepare":
            prepare(args.previous, args.release, args.first)
        history(args.release)
    except (OSError, ValueError, TypeError, KeyError) as error:
        parser.exit(1, f"Publicação bloqueada: {error}\n")


if __name__ == "__main__":
    main()
