"""Build the public fictional Pages bundle. No upload or deployment."""
import os
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "_site"
FILES = ("index.html", "design-system.html", "setup-preview.html", "school-sandbox.html", "school-sandbox.js", "sm110-reader.js")
SHA = os.environ.get("GITHUB_SHA", "")
if not re.fullmatch(r"[0-9a-f]{40}", SHA):
    raise SystemExit("GITHUB_SHA must be the exact checked-out commit.")
if OUT.exists():
    raise SystemExit("Refusing to overwrite an existing _site directory.")
for filename in FILES:
    if not (ROOT / filename).is_file() or not (ROOT / filename).stat().st_size:
        raise SystemExit(f"Missing or empty public source: {filename}")
for filename in ("index.html", "setup-preview.html"):
    assert 'data-wizard-revision="P1.2-R1"' in (ROOT / filename).read_text(encoding="utf-8")
assert "Three essential OneSchool reports" in (ROOT / "index.html").read_text(encoding="utf-8")
styles = ROOT / "styles"
assert styles.is_dir() and not styles.is_symlink()
assert not any(p.is_symlink() for p in styles.rglob("*")), "Symlinks are not permitted in public assets"
OUT.mkdir()
for filename in FILES:
    shutil.copyfile(ROOT / filename, OUT / filename)
shutil.copytree(styles, OUT / "styles")
(OUT / ".nojekyll").touch()
old = '<meta name="rollflow-build" content="development">'
new = f'<meta name="rollflow-build" content="{SHA}">'
for filename in ("index.html", "school-sandbox.html"):
    path = OUT / filename
    html = path.read_text(encoding="utf-8")
    assert html.count(old) == 1, f"Missing or duplicate build marker: {filename}"
    assert html.count('<meta name="rollflow-version" content="4.0.0-rc.1">') == 1, f"Wrong RC version: {filename}"
    path.write_text(html.replace(old, new), encoding="utf-8")
    assert path.read_text(encoding="utf-8").count(new) == 1
assert {p.name for p in OUT.iterdir()} == set(FILES) | {"styles", ".nojekyll"}
print(f"RollFlow 4.0 RC1 bundle prepared for {SHA}; no deployment performed.")
