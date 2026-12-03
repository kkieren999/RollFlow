"""Build the public fictional Pages bundle. No upload or deployment."""
import json
import os
import re
import shutil
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "_site"
FILES = tuple(json.loads((ROOT / "tests/public-assets.json").read_text(encoding="utf-8")))
assert len(set(FILES)) == len(FILES), "Duplicate public asset"
SHA = os.environ.get("GITHUB_SHA", "")
if not re.fullmatch(r"[0-9a-f]{40}", SHA):
    raise SystemExit("GITHUB_SHA must be the exact checked-out commit.")
if OUT.exists():
    raise SystemExit("Refusing to overwrite an existing _site directory.")
for filename in FILES:
    if not (ROOT / filename).is_file() or (ROOT / filename).is_symlink() or not (ROOT / filename).stat().st_size:
        raise SystemExit(f"Missing or empty public source: {filename}")
for filename in ("index.html", "setup-preview.html"):
    assert 'data-wizard-revision="P1.2-R1"' in (ROOT / filename).read_text(encoding="utf-8")
assert "Three essential OneSchool reports" in (ROOT / "index.html").read_text(encoding="utf-8")
styles = ROOT / "styles"
assert styles.is_dir() and not styles.is_symlink()
assert not any(p.is_symlink() for p in styles.rglob("*")), "Symlinks are not permitted in public assets"
# Catch missing allowlist entries before packaging, including relative assets in
# GitHub Pages' repository subpath. Dynamic design CSS is checked separately.
class AssetReferences(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and a.get("src"):
            self.refs.append(a["src"])
        if tag == "link" and a.get("rel") == "stylesheet" and a.get("href"):
            self.refs.append(a["href"])

for filename in FILES:
    if filename.endswith(".html"):
        parser = AssetReferences()
        parser.feed((ROOT / filename).read_text(encoding="utf-8"))
        for ref in parser.refs:
            url = urlsplit(ref)
            if not url.scheme and not url.netloc:
                assert not url.path.startswith("/"), f"Root-relative Pages asset: {ref} in {filename}"
                asset = (Path(filename).parent / url.path).as_posix()
                assert asset in FILES, f"Unlisted public asset: {ref} in {filename}"
assert "styles/rollflow-design.css" in FILES, "Missing dynamically loaded design CSS"
OUT.mkdir()
for filename in FILES:
    target = OUT / filename
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / filename, target)
(OUT / ".nojekyll").touch()
old = '<meta name="rollflow-build" content="development">'
new = f'<meta name="rollflow-build" content="{SHA}">'
for filename in ("index.html", "school-sandbox.html"):
    path = OUT / filename
    html = path.read_text(encoding="utf-8")
    assert html.count(old) == 1, f"Missing or duplicate build marker: {filename}"
    assert html.count('<meta name="rollflow-version" content="4.0.0-rc.2">') == 1, f"Wrong RC version: {filename}"
    path.write_text(html.replace(old, new), encoding="utf-8")
    assert path.read_text(encoding="utf-8").count(new) == 1
assert {p.relative_to(OUT).as_posix() for p in OUT.rglob("*") if p.is_file()} == set(FILES) | {".nojekyll"}
print(f"RollFlow 4.0 RC2 bundle prepared for {SHA}; no deployment performed.")
