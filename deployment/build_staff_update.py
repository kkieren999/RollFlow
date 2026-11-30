"""Build a small update against the verified, exact distributed RC6 artifact."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from apply_staff_update import BASE, FILES, manifest_entries, verify_download, hidden_path, cache_source, sha, safe
from bundle_integrity import verify

ROOT=Path(__file__).resolve().parents[1]
def git(*args):
    return subprocess.check_output(["git",*args],cwd=ROOT)
def normalized_text(raw):
    # Git archive can apply Windows checkout line-ending conversions. Accept
    # only an LF/CRLF representation difference, never changed source text.
    return raw.replace(b"\r\n", b"\n")

def build(dest, base_bundle, installed_bundle):
    base_bundle=Path(base_bundle).resolve()
    installed_bundle=Path(installed_bundle).resolve()
    verify(installed_bundle)
    if sha(base_bundle/"SHA256SUMS.txt")!=sha(installed_bundle/"SHA256SUMS.txt"):
        raise ValueError("Original installer and portable manifests differ.")
    entries=manifest_entries(base_bundle)
    hidden={n:d for n,d in entries.items() if hidden_path(n)}
    missing=verify_download(base_bundle,entries,installed_bundle,hidden)
    info=json.loads((base_bundle/"BUILD-INFO.json").read_text(encoding="utf-8"))
    if (info.get("source_commit"),info.get("version"),info.get("wizard_revision")) != (BASE,"5.0.0-rc.6.1","P1.2-R1"):
        raise ValueError("Downloaded artifact is not the pinned RC6 release.")
    dest=Path(dest).resolve()
    dest.mkdir(parents=True,exist_ok=False)
    commit=git("rev-parse","HEAD").decode().strip()
    # Include exact original source-backed dependency cache bytes from the
    # verified installed base, not bytecode generated on the target computer.
    cache_names = {name for name in entries if cache_source(name, entries)}
    reported = "python/Lib/site-packages/_argon2_cffi_bindings/__pycache__/__init__.cpython-314.pyc"
    if reported not in cache_names:
        raise ValueError("Known reported cache is absent from the verified repair inventory.")
    repair_names = sorted(set(missing) | cache_names)
    spec={"base":BASE,"commit":commit,"files":{},
          "base_manifest_sha256":sha(base_bundle/"SHA256SUMS.txt"),
          "repair":{name:entries[name] for name in repair_names}}
    for name in repair_names:
        target=dest/"repair"/name
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(safe(installed_bundle,name),target)
        if sha(target) != entries[name]:
            raise ValueError("Repair payload does not match original manifest: "+name)
    print(f"Verified {len(entries)} original entries; supplied {len(cache_names)} exact source-backed cache files and {len(missing)} missing hidden files.",flush=True)
    for name in FILES:
        source=name.removeprefix("app/")
        original=git("show",BASE+":"+source)
        old=(base_bundle/name).read_bytes()
        if normalized_text(old)!=normalized_text(original):
            raise ValueError("Distributed RC6 source differs from pinned git source beyond line endings: "+name)
        if old!=original:
            print("Verified Windows line-ending difference:",name,flush=True)
        new=git("show",commit+":"+source)
        # Keep the original distributed file newline convention where uniform.
        if b"\r\n" in old and b"\n" not in old.replace(b"\r\n",b""):
            new=normalized_text(new).replace(b"\n",b"\r\n")
        target=dest/"payload"/name
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(new)
        spec["files"][name]={"old":hashlib.sha256(old).hexdigest(),"new":hashlib.sha256(new).hexdigest()}
    (dest/"PATCH.json").write_text(json.dumps(spec,indent=2)+"\n",encoding="utf-8")
    shutil.copyfile(ROOT/"deployment/apply_staff_update.py",dest/"apply_staff_update.py")
    return dest
if __name__=="__main__":
    print(build(sys.argv[1],sys.argv[2],sys.argv[3]))
