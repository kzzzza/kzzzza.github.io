"""Check that installing a theme preserves unrelated vault configuration."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent

class InstallTests(unittest.TestCase):
    def prepare(self, directory):
        vault = Path(directory) / "中文 笔记库"
        config = vault / ".obsidian"
        config.mkdir(parents=True)
        appearance = {"theme": "system", "cssTheme": "Old", "baseFontSize": 18,
                      "textFontFamily": "Custom", "enabledCssSnippets": ["home-dashboard", "hx-color", "my-personal-snippet"]}
        app = {"newFileFolderPath": "_drafts", "promptDelete": False, "readableLineLength": False}
        for name, data in [("appearance.json", appearance), ("app.json", app)]:
            (config / name).write_text(json.dumps(data, ensure_ascii=False))
        return vault, config, appearance, app

    def run_install(self, vault, *options):
        subprocess.run([sys.executable, str(ROOT / "install.py"), "--vault", str(vault), *options], check=True, capture_output=True)

    def test_copy_only_keeps_settings_and_backs_up_previous_theme(self):
        with tempfile.TemporaryDirectory() as directory:
            vault, config, appearance, app = self.prepare(directory)
            theme = config / "themes" / "Kz Journal"
            theme.mkdir(parents=True)
            (theme / "theme.css").write_text("/* previous custom theme */")
            self.run_install(vault)
            self.assertEqual(json.loads((config / "appearance.json").read_text()), appearance)
            self.assertEqual(json.loads((config / "app.json").read_text()), app)
            backup = next((config / "theme-backups").iterdir())
            self.assertEqual((backup / "Kz Journal" / "theme.css").read_text(), "/* previous custom theme */")
            self.assertEqual((theme / "theme.css").read_bytes(), (ROOT / "Kz Journal" / "theme.css").read_bytes())

    def test_apply_style_preserves_writing_paths_plugins_and_original_backup(self):
        with tempfile.TemporaryDirectory() as directory:
            vault, config, original, app = self.prepare(directory)
            self.run_install(vault, "--apply-style")
            appearance = json.loads((config / "appearance.json").read_text())
            current = json.loads((config / "app.json").read_text())
            self.assertEqual(appearance["cssTheme"], "Kz Journal")
            self.assertEqual(appearance["enabledCssSnippets"], ["home-dashboard", "my-personal-snippet"])
            self.assertEqual(appearance["baseFontSize"], 18)
            self.assertEqual(appearance["theme"], "system")
            self.assertTrue(current["readableLineLength"])
            self.assertEqual(current["newFileFolderPath"], "_drafts")
            self.assertEqual(current["promptDelete"], app["promptDelete"])
            backup = next((config / "theme-backups").iterdir())
            self.assertEqual(json.loads((backup / "appearance.json").read_text()), original)

if __name__ == "__main__":
    unittest.main()
