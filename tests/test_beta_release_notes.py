import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOL = Path(__file__).resolve().parents[1] / "tools/beta_release_notes.py"
FEED = Path("apps/account-client/server-updates.json")

class ReleaseNotes(unittest.TestCase):
    def test_promotions_retries_and_rollback(self):
        with tempfile.TemporaryDirectory() as root:
            base, one, two = [Path(root) / name for name in ("original", "beta-01", "beta-02")]
            for release in (base, one, two):
                (release / FEED.parent).mkdir(parents=True)
            def run(*args):
                return subprocess.run([sys.executable, str(TOOL), *map(str, args)], capture_output=True)
            def draft(release):
                (release / "server-update.json").write_text(json.dumps(dict(id=release.name, date="2026-11-28", title="Correio", changes=["O Correio passou a mostrar novidades da beta."])))
            draft(one)
            self.assertEqual(run("prepare", base, one, "--first").returncode, 0)
            initial = (one / FEED).read_bytes()
            self.assertEqual(run("prepare", base, one, "--first").returncode, 0)
            self.assertEqual(initial, (one / FEED).read_bytes())
            self.assertNotEqual(run("prepare", one, two).returncode, 0)
            self.assertFalse((two / FEED).exists())
            draft(two)
            self.assertEqual(run("prepare", one, two).returncode, 0)
            self.assertEqual(run("check", two).returncode, 0)
            self.assertEqual([r["id"] for r in json.loads((two / FEED).read_bytes())], ["beta-02","beta-01"])
            self.assertEqual((one / FEED).read_bytes(), initial)
            (two / FEED).write_bytes(initial)
            self.assertNotEqual(run("check", two).returncode, 0)
            self.assertNotEqual(run("prepare", two, one).returncode, 0)

if __name__ == "__main__":
    unittest.main()
