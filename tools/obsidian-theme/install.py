"""Install Kz Journal locally. Close the target vault before --apply-style."""
import argparse
import json
import shutil
from datetime import datetime
from pathlib import Path

NAME = "Kz Journal"
CONFLICTS = {"hx-color", "note-width", "highlight-txt", "theme-dark-img"}

def load_json(path):
    return json.loads(path.read_text()) if path.exists() else {}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--vault", type=Path, action="append", required=True)
    parser.add_argument("--apply-style", action="store_true", help="Select theme and align fonts, snippets and reading width; close the vault first")
    args = parser.parse_args()
    source = Path(__file__).resolve().parent / NAME
    for supplied in args.vault:
        vault = supplied.expanduser().resolve()
        config = vault / ".obsidian"
        if not config.is_dir():
            raise SystemExit(f"Not an existing Obsidian vault: {vault}")
        target = config / "themes" / NAME
        backup = config / "theme-backups" / ("kz-journal-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f"))
        backup.mkdir(parents=True)
        for filename in ["appearance.json", "app.json"]:
            path = config / filename
            if path.exists():
                shutil.copy2(path, backup / filename)
        if target.exists():
            shutil.copytree(target, backup / NAME)
        target.mkdir(parents=True, exist_ok=True)
        for filename in ["manifest.json", "theme.css"]:
            shutil.copy2(source / filename, target / filename)
        if args.apply_style:
            appearance = load_json(config / "appearance.json")
            appearance.update(cssTheme=NAME, accentColor="", interfaceFontFamily="", textFontFamily="", monospaceFontFamily="", translucency=False)
            if "enabledCssSnippets" in appearance:
                appearance["enabledCssSnippets"] = [name for name in appearance["enabledCssSnippets"] if name not in CONFLICTS]
            app = load_json(config / "app.json")
            app["readableLineLength"] = True
            for name, data in [("appearance.json", appearance), ("app.json", app)]:
                path = config / name
                temporary = path.with_suffix(".json.tmp")
                temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
                temporary.replace(path)
        print(f"Installed: {target}\nBackup: {backup}")

if __name__ == "__main__":
    main()
