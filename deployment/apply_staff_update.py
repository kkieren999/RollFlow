"""Offline RC6.1 staff update for exact qualified build 413; synthetic staging only."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tempfile

BASE = "cac217a91c54818d87cf1c167224f4c571b82fc1"
FILES = (
    "app/accounts/staff_views.py", "app/templates/staff_portal.html",
    "app/rollflow/management_urls.py", "app/accounts/tests.py",
)
META = ("BUILD-INFO.json", "SHA256SUMS.txt")
PACKAGE = Path(__file__).resolve().parent

def sha(p):
    with p.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def read_json(p):
    return json.loads(p.read_text(encoding="utf-8"))

def safe(root, relative):
    p = root / relative
    if not p.resolve().is_relative_to(root) or any(x.is_symlink() for x in [p,*p.parents] if x != root and root in x.parents):
        raise ValueError("Unsafe path: "+relative)
    return p

def manifest_entries(root):
    entries={}
    seen=set()
    for line in safe(root,"SHA256SUMS.txt").read_text(encoding="utf-8").splitlines():
        m=re.fullmatch(r"([a-f0-9]{64})  (.+)",line)
        if not m: raise ValueError("Invalid original manifest.")
        digest,name=m.groups()
        parts=PurePosixPath(name)
        if (not parts.parts or parts.is_absolute() or ".." in parts.parts or
                "\\" in name or ":" in name or parts.as_posix()!=name or
                name.casefold() in seen or name.casefold()=="sha256sums.txt"):
            raise ValueError("Unsafe manifest path: "+name)
        seen.add(name.casefold())
        entries[name]=digest
    if not entries: raise ValueError("Empty manifest.")
    return entries

def hidden_path(name):
    return any(part.startswith(".") for part in PurePosixPath(name).parts)

def cache_source(name, entries):
    """Only manifested CPython 3.14 source-backed dependency caches are repairable."""
    p = PurePosixPath(name)
    if p.parts[:3] != ("python", "Lib", "site-packages") or p.parent.name != "__pycache__":
        return None
    match = re.fullmatch(r"(.+)\.cpython-314(?:\.opt-[12])?\.pyc", p.name)
    if not match:
        return None
    source = (p.parent.parent / (match[1] + ".py")).as_posix()
    return source if source in entries else None


def verify_download(root, entries, repair_source=None, repair_entries=None):
    """Verify every original byte; allow only exact supplied cache repairs and missing hidden files."""
    missing=[]
    repair_entries=repair_entries or {}
    total = len(entries)
    print(f"Checking {total:,} installed files. This may take several minutes.", flush=True)
    for index, (name,digest) in enumerate(entries.items(), 1):
        if index == 1 or index % 250 == 0:
            print(f"  Files checked: {index-1:,}/{total:,}", flush=True)
        p=safe(root,name)
        exists = p.exists()
        if exists and not p.is_file():
            raise ValueError("Original bundle path is not a regular file: "+name)
        if exists and sha(p) == digest:
            continue
        repairable = cache_source(name, entries) or (not exists and hidden_path(name))
        if repairable and repair_source is not None and repair_entries.get(name) == digest:
            original = safe(repair_source,name)
            if not original.is_file() or sha(original) != digest:
                raise ValueError("Original repair payload missing or damaged: "+name)
            missing.append(name)
        elif exists:
            raise ValueError("Original bundle checksum mismatch: "+name)
        else:
            raise ValueError("Missing required original bundle file: "+name)
    print(f"  Files checked: {total:,}/{total:,}", flush=True)
    return missing

def repair_download(root,spec):
    entries=manifest_entries(root)
    repairs=spec.get("repair",{})
    if not isinstance(repairs,dict) or any(
            (not hidden_path(n) and not cache_source(n, entries)) or entries.get(n)!=d
            for n,d in repairs.items()):
        raise ValueError("Invalid exact-file repair list.")
    repair_source=PACKAGE/"repair"
    missing=verify_download(root,entries,repair_source,repairs)
    for name in missing:
        dest=safe(root,name)
        dest.parent.mkdir(parents=True,exist_ok=True)
        original = safe(repair_source,name).read_bytes()
        if hashlib.sha256(original).hexdigest() != entries[name]:
            raise ValueError("Repair payload changed during verification: "+name)
        if cache_source(name, entries):
            # The full manifest (including each corresponding .py source) was
            # verified before any writes. Restore only exact original cache bytes.
            write_atomic(dest, original)
        else:
            # Hidden non-cache repair remains missing-only and exclusive.
            with dest.open("xb") as stream:
                stream.write(original)
        if sha(dest)!=entries[name]:
            raise ValueError("Restored original file checksum mismatch: "+name)
    print(f"Restored {len(missing)} original cache or missing hidden files.", flush=True)
    return missing

def verify_bundle(root):
    # Use the original bundle verifier, not a freshly generated manifest that
    # could accidentally bless modified or missing runtime files.
    print("Checking complete bundle integrity (additional verification)...", flush=True)
    result = subprocess.run([str(root/"python/python.exe"), "-u", "-B", "-m", "deployment.bundle_integrity", str(root)], cwd=root/"app")
    if result.returncode:
        raise ValueError("Bundle checksum verification failed.")

def write_atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp=Path(f.name)
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    try:
        os.replace(tmp,path)
    finally:
        tmp.unlink(missing_ok=True)

def no_running(root):
    # Enumerate Windows processes rather than forcibly terminating anything.
    code = "$ErrorActionPreference='Stop'; Get-CimInstance Win32_Process | Where-Object {$_.ExecutablePath} | Select-Object ProcessId,ExecutablePath | ConvertTo-Json -Compress"
    print("Checking that all RollFlow processes are stopped...", flush=True)
    try:
        result = subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-Command",code],capture_output=True,text=True,check=True,timeout=60)
    except subprocess.TimeoutExpired as exc:
        raise ValueError("Windows process check timed out. Close RollFlow, check Windows Management Instrumentation, and retry. No process check was bypassed.") from exc
    rows=json.loads(result.stdout or "[]")
    if isinstance(rows,dict): rows=[rows]
    for row in rows:
        if row["ProcessId"] != os.getpid() and Path(row["ExecutablePath"]).resolve().is_relative_to(root):
            raise ValueError("Stop all RollFlow servers and commands using this folder before applying or rolling back.")

def states_and_snapshot(root):
    from deployment.database_manager import locations, read_instance, local_base
    from deployment.native import exclusive_operation
    from deployment.recovery import stopped, snapshot
    base=local_base()
    states=[]
    for p in locations(base):
        if not p.exists(): continue
        cfg=read_instance(p)
        if not cfg:
            print("Unrecognised database preserved:",p.name)
            if (p/"native-operation.lock").exists() or (p/"postgres/postmaster.pid").exists():
                raise ValueError("Unrecognised database may be running. Stop it first.")
            continue
        if any((p/name).exists() for name in ("native-operation.lock","upgrade-in-progress.lock","recovery-required.lock")):
            raise ValueError("Database busy or requires recovery: "+p.name)
        stopped(cfg)
        states.append((p,cfg))
    if not states:
        print("No recognised named staging database found. No database files will be touched.")
        if input("If you have any custom database, back it up separately. Type NO DATABASE to continue: ")!="NO DATABASE":
            raise ValueError("Cancelled.")
        return
    for i,(p,cfg) in enumerate(states,1): print(f"{i}. {p.name}")
    print("Create a verified snapshot of the database you plan to use. Other databases are unchanged; back them up separately before using the patched application.")
    n=input("Database number: ").strip()
    if not n.isdecimal() or not 1<=int(n)<=len(states): raise ValueError("Choose a listed database.")
    p,cfg=states[int(n)-1]
    dest=Path(input("New snapshot folder on approved encrypted storage (full path): ").strip().strip('"')).expanduser().resolve()
    if dest.exists() or not dest.parent.is_dir() or dest.is_relative_to(root) or any(dest.is_relative_to(x.resolve()) for x in locations(base)) or dest.is_relative_to(base/"RollFlow-LocalDatabases"):
        raise ValueError("Choose a new folder outside all application and database directories.")
    with exclusive_operation(p):
        print("Creating and verifying database snapshot; keep this window open.", flush=True)
        snapshot(cfg,dest)
        print("Database snapshot complete.", flush=True)

def check_payload(root, spec):
    if spec.get("base")!=BASE or set(spec.get("files",{}))!=set(FILES):
        raise ValueError("Unexpected patch scope.")
    if sha(safe(root,"SHA256SUMS.txt"))!=spec.get("base_manifest_sha256"):
        raise ValueError("Original RC6 checksum manifest differs from the qualified release.")
    info=read_json(root/"BUILD-INFO.json")
    if info.get("version")!="5.0.0-rc.6.1" or info.get("source_commit")!=BASE or info.get("wizard_revision")!="P1.2-R1" or info.get("staff_update_commit"):
        raise ValueError("This update requires the exact qualified RC6.1 LocalLab build 413 (cac217a).")
    for name, entry in spec["files"].items():
        if sha(safe(root,name))!=entry["old"] or sha(safe(PACKAGE/"payload",name))!=entry["new"]:
            raise ValueError("Patch or original file checksum mismatch: "+name)
    return info

def backup_files(root,backup):
    backup.mkdir()
    for name in FILES+META:
        dest=backup/name
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(safe(root,name),dest)
    (backup/"ROLLBACK.json").write_text(json.dumps({"target":str(root),"files":{n:sha(backup/n) for n in FILES+META}},indent=2),encoding="utf-8")

def restore_files(root,backup):
    journal=read_json(backup/"ROLLBACK.json")
    if journal.get("target")!=str(root) or set(journal.get("files",{}))!=set(FILES+META):
        raise ValueError("Rollback belongs to a different bundle.")
    for name,expected in journal["files"].items():
        if sha(safe(backup,name))!=expected: raise ValueError("Rollback copy damaged: "+name)
    for name in FILES+META:
        write_atomic(safe(root,name),(backup/name).read_bytes())
    verify_bundle(root)

def clear_caches(root):
    # Remove only Python bytecode caches for changed source modules.
    for name in FILES:
        p=root/name
        if p.suffix==".py" and (p.parent/"__pycache__").is_dir():
            for cache in (p.parent/"__pycache__").glob(p.stem+".*.pyc"):
                if cache.is_file() and not cache.is_symlink(): cache.unlink()

def apply(root, spec, backup):
    print("[1/5] Checking installed version and patch checksums...", flush=True)
    info=check_payload(root,spec)
    no_running(root)
    print("[2/5] Verifying original installation...", flush=True)
    repair_download(root,spec)
    verify_bundle(root)
    print("[3/5] Select database and create a verified snapshot...", flush=True)
    states_and_snapshot(root)
    print("[4/5] Rechecking installation and preparing rollback...", flush=True)
    no_running(root)
    check_payload(root,spec)
    repair_download(root,spec)
    verify_bundle(root)
    backup_files(root,backup)
    print("Application rollback folder:",backup,flush=True)
    print("[5/5] Applying staff update and verifying result...", flush=True)
    # A manifest is updated only for the exact changed files and metadata;
    # all other original checksums remain intact.
    try:
        for name in FILES:
            write_atomic(safe(root,name),safe(PACKAGE/"payload",name).read_bytes())
        info.update(staff_update_commit=spec["commit"],staff_update_revision="S1")
        write_atomic(root/"BUILD-INFO.json",(json.dumps(info,indent=2)+"\n").encode())
        updates={n:sha(root/n) for n in FILES+("BUILD-INFO.json",)}
        lines=[]
        found=set()
        for line in (backup/"SHA256SUMS.txt").read_text(encoding="utf-8").splitlines():
            match=re.fullmatch(r"([a-f0-9]{64})  (.+)",line)
            if not match: raise ValueError("Invalid original manifest.")
            checksum,name=match.groups()
            if name in updates:
                checksum=updates[name];found.add(name)
            lines.append(checksum+"  "+name)
        if found!=set(updates): raise ValueError("Original manifest did not contain all patch paths.")
        write_atomic(root/"SHA256SUMS.txt",("\n".join(lines)+"\n").encode())
        clear_caches(root)
        verify_bundle(root)
    except BaseException:
        print("Patch failed; restoring original application files.",flush=True)
        restore_files(root,backup)
        clear_caches(root)
        raise
    print("SUCCESS: RC6.1 Staff Update S1. No database schema or runtime replaced.", flush=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root",type=Path)
    parser.add_argument("--rollback",action="store_true")
    args=parser.parse_args()
    if os.name!="nt": raise ValueError("Run this updater on Windows.")
    root=args.root.resolve()
    if PACKAGE.is_relative_to(root) or not (root/"app/manage.py").is_file() or not (root/"python/python.exe").is_file():
        raise ValueError("Extract the update OUTSIDE the RollFlow folder and choose the RC6 LocalLab root.")
    backup=root.parent/(root.name+"-Staff-S1-rollback")
    # The bundled interpreter is started with -B; never generate new caches
    # while verifying, snapshotting or applying the offline update.
    sys.dont_write_bytecode=True
    os.environ["PYTHONDONTWRITEBYTECODE"]="1"
    no_running(root)
    if args.rollback:
        if input("Restore pre-update application files only, not database history? Type ROLLBACK: ")!="ROLLBACK": raise ValueError("Cancelled; no rollback applied.")
        spec=read_json(PACKAGE/"PATCH.json")
        # A used patched installation may have regenerated dependency caches.
        repair_download(root,spec)
        verify_bundle(root)
        restore_files(root,backup)
        clear_caches(root)
        print("Original RC6.1 application restored. Database history was not rolled back.")
    else:
        if backup.exists(): raise ValueError("Rollback folder already exists. Preserve it; do not overwrite.")
        spec=read_json(PACKAGE/"PATCH.json")
        if input("Apply unsigned fictional staging update only? Type YES: ")!="YES": raise ValueError("Cancelled; no update applied.")
        apply(root,spec,backup)

if __name__=="__main__":
    try: main()
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError) as exc:
        print("UPDATE NOT COMPLETED:",exc,flush=True)
        if sys.stdin.isatty():
            try: input("Press Enter to close this window.")
            except (EOFError, KeyboardInterrupt): pass
        sys.exit(1)
