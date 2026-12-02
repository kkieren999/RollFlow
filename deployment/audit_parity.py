"""Audit every tracked file and prove the exact public/Windows training snapshot.

Run in CI with only fictional repository fixtures. No database, school export,
browser profile, secret or untracked local file is read.
"""
import ast
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
def git(*args):
    return subprocess.check_output(["git",*args],cwd=ROOT)
def tracked(commit):
    rows=git("ls-tree","-r","-z",commit).split(b"\0")
    result={}
    for row in rows:
        if not row: continue
        meta,path=row.split(b"\t",1)
        mode,kind,sha=meta.decode().split()
        if kind!="blob" or mode not in ("100644","100755"):
            raise ValueError("Unexpected non-file entry in release tree.")
        result[path.decode("utf-8")]=sha
    return result

def audit():
    pin=(ROOT/"training/SOURCE_COMMIT.txt").read_text().strip()
    head=git("rev-parse","HEAD").decode().strip()
    public=tracked(pin)
    windows=tracked(head)
    files=[p for p in public if p in ("index.html","design-system.html","setup-preview.html","school-sandbox.html","school-sandbox.js","sm110-reader.js") or p.startswith(("styles/","tests/"))]
    expected={"training/"+p for p in files}|{"training/SOURCE_COMMIT.txt"}
    actual={p for p in windows if p.startswith("training/")}
    if actual!=expected: raise ValueError("Training file inventory differs from public allowlist.")
    for name in files:
        if public[name]!=windows["training/"+name]:
            raise ValueError("Shared Git blob differs: "+name)
    # Verify every tracked file is present, and its content matches the Git blob,
    # allowing checkout-only CRLF conversion for text.
    inventory=[]
    for name,sha in sorted(windows.items()):
        path=ROOT/name
        if path.is_symlink() or not path.is_file():
            raise ValueError("Missing or unsafe tracked file: "+name)
        raw=path.read_bytes()
        original=git("cat-file","blob",sha)
        if raw!=original and raw.replace(b"\r\n",b"\n")!=original.replace(b"\r\n",b"\n"):
            raise ValueError("Checkout file mismatch: "+name)
        if path.suffix==".py":
            ast.parse(raw.decode("utf-8-sig"),filename=name)
        inventory.append({"path":name,"git_blob":sha,"bytes":len(original),
                          "sha256":hashlib.sha256(original).hexdigest()})
    sys.path.insert(0,str(ROOT))
    import os
    os.environ.setdefault("DJANGO_SETTINGS_MODULE","rollflow.settings")
    import django
    django.setup()
    from django.template.loader import get_template
    templates=sorted(n.removeprefix("templates/") for n in windows if n.startswith("templates/") and n.endswith(".html"))
    for name in templates:
        get_template(name)
    wizard=(ROOT/"templates/school_setup_wizard.html").read_text(encoding="utf-8")
    preview=(ROOT/"training/setup-preview.html").read_text(encoding="utf-8")
    training=(ROOT/"training/index.html").read_text(encoding="utf-8")
    revision=re.search(r"WIZARD_REVISION\s*=\s*['\"]([^'\"]+)",(ROOT/"accounts/setup_wizard.py").read_text()).group(1)
    for name,html in [("offline",training),("preview",preview)]:
        if f'data-wizard-revision="{revision}"' not in html:
            raise ValueError("Wizard revision mismatch: "+name)
        # The offline index now embeds the functional sandbox, while the preview
        # remains the protected wizard's visual reference.
        labels = ("Three essential OneSchool reports",) if name == "offline" else ("Three essential OneSchool reports","Advanced optional imports","Import student directory","Import school timetable","Import class memberships","Validate and connect data")
        for label in labels:
            if label not in html or label not in wizard and label not in (ROOT/"accounts/setup_wizard.py").read_text():
                raise ValueError("Wizard feature label mismatch: "+label)
    for path in ("index.html","school-sandbox.html"):
        html=(ROOT/"training"/path).read_text(encoding="utf-8")
        if '<meta name="rollflow-version" content="4.0.0-rc.2">' not in html:
            raise ValueError("Training release version mismatch: "+path)
    css=re.search(r"<style>(.*?)</style>",wizard,re.S).group(1)
    if css not in preview:
        raise ValueError("Preview no longer contains the exact protected wizard stylesheet.")
    return {"windows_commit":head,"public_commit":pin,"wizard_revision":revision,
            "shared_files":[{"path":n,"git_blob":public[n]} for n in sorted(files)],
            "protected_templates_compiled":templates,"tracked_file_count":len(inventory),
            "files":inventory,"scope":"Exact shared files, source syntax and template compilation; not complete functional or visual equivalence."}
if __name__=="__main__":
    report=audit()
    Path(sys.argv[1]).write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(f"Audited {report['tracked_file_count']} tracked files; {len(report['shared_files'])} exact shared files; {len(report['protected_templates_compiled'])} protected templates compiled.")
