"""Build a small update against the verified, exact distributed RC6 artifact."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from apply_rc61 import BASE, FILES, manifest_entries, verify_download, hidden_path, sha, safe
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
    if (info.get("source_commit"),info.get("version"),info.get("wizard_revision")) != (BASE,"5.0.0-rc.6","P1.1-R2"):
        raise ValueError("Downloaded artifact is not the pinned RC6 release.")
    dest=Path(dest).resolve()
    dest.mkdir(parents=True,exist_ok=False)
    commit=git("rev-parse","HEAD").decode().strip()
    spec={"base":BASE,"commit":commit,"files":{},
          "base_manifest_sha256":sha(base_bundle/"SHA256SUMS.txt"),
          "repair":{name:entries[name] for name in missing}}
    for name in missing:
        target=dest/"repair"/name
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(safe(installed_bundle,name),target)
        print("Recover original omitted file:",name,flush=True)
    print(f"Verified {len(entries)} original manifest entries; {len(missing)} hidden files supplied for exact restoration.",flush=True)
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
    shutil.copyfile(ROOT/"deployment/apply_rc61.py",dest/"apply_rc61.py")
    for name,flag in [("Apply RollFlow Update.cmd",""),("Rollback RollFlow Update.cmd"," --rollback")]:
        (dest/name).write_text(
            '@echo off\nsetlocal DisableDelayedExpansion\n'
            'echo RC6.1 staging application patch - no runtime reinstall\n'
            'echo Close all RollFlow windows and stop the server first.\n'
            'set /p "RFROOT=Paste or drag in your extracted RC6 folder: "\n'
            'set "RFROOT=%RFROOT:"=%"\n'
            'if not exist "%RFROOT%\\python\\python.exe" (echo RC6 portable folder not found. & pause & exit /b 1)\n'
            '"%RFROOT%\\python\\python.exe" -B "%~dp0apply_rc61.py" "%RFROOT%"'+flag+'\n'
            'set "RFEXIT=%ERRORLEVEL%"\npause\nexit /b %RFEXIT%\n',encoding="ascii")
    (dest/"READ FIRST.txt").write_text(
        "RC6.1 / P1.2-R1 — unsigned fictional staging only.\n"
        "For exact RC6 LocalLab build 066c911 only. Extract this update to a separate folder.\n"
        "Close RollFlow and stop servers. Double-click Apply RollFlow Update.cmd. Paste the RC6 folder (the one containing Start RollFlow.cmd). Type YES. Select the test database and enter a new snapshot destination on approved encrypted storage.\n"
        "The updater restores exact original hidden files omitted by GitHub (if needed), verifies the complete RC6 manifest and source checksums, creates a private database snapshot and preserves old application files in a sibling rollback folder. No migration, Python or PostgreSQL replacement.\n"
        "Open your existing Start RollFlow.cmd, then Database Manager to open the test database. Confirm RC6.1 / P1.2-R1 in the School Setup Wizard.\n"
        "If application rollback is needed, stop RollFlow and double-click Rollback RollFlow Update.cmd. Database history is NOT rolled back; re-review any new publication. Preserve the rollback folder and private snapshot.\n"
        "Never publish real school data or put database snapshots in GitHub.\n",encoding="utf-8")
    return dest
if __name__=="__main__":
    print(build(sys.argv[1],sys.argv[2],sys.argv[3]))
