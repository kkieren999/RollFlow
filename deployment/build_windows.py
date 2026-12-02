"""Build an offline Windows x64 distribution from approved runtime ZIP contents."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--python-runtime", required=True, type=Path,
                   help="Extracted official CPython 3.14 x64 embeddable distribution")
    p.add_argument("--postgres-runtime", required=True, type=Path,
                   help="Extracted Windows x64 PostgreSQL binary distribution (bin/lib/share)")
    p.add_argument("--output", required=True, type=Path)
    p.add_argument("--client-output", type=Path, help="Separate lightweight staff workstation bundle")
    args = p.parse_args()
    if sys.platform != "win32" or sys.version_info[:2] != (3, 14) or struct.calcsize("P") != 8:
        p.error("Build using Windows x64 CPython 3.14.")
    out = args.output.resolve()
    if out.exists():
        p.error("Output directory already exists.")
    if not (args.python_runtime / "python314._pth").is_file():
        p.error("Expected official CPython 3.14 embeddable runtime.")
    if not all((args.postgres_runtime / name).is_dir() for name in ("bin", "lib", "share")):
        p.error("Expected PostgreSQL binary distribution.")
    if args.client_output and (args.client_output.resolve().exists() or args.client_output.resolve().is_relative_to(out)):
        p.error("Client output must be a new separate directory.")
    out.mkdir(parents=True)
    shutil.copytree(args.python_runtime, out / "python")
    shutil.copytree(args.postgres_runtime, out / "postgres")
    app = out / "app"
    app.mkdir()
    # Only tracked application source; no local databases, secrets or exports.
    archive = subprocess.check_output(["git", "archive", "--format=zip", "HEAD",
                                        "accounts", "rollflow", "templates", "deployment",
                                        "manage.py", "index.html", "requirements.txt", "README.md", "training", "docs"], cwd=ROOT)
    import io
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        z.extractall(app)
    wheelhouse = out / "wheelhouse"
    subprocess.run([sys.executable, "-m", "pip", "download", "--only-binary=:all:",
                    "-r", str(app / "requirements.txt"), "-d", str(wheelhouse)], check=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "--no-index", "--find-links",
                    str(wheelhouse), "--only-binary=:all:", "--target",
                    str(out / "python" / "Lib" / "site-packages"),
                    "-r", str(app / "requirements.txt")], check=True)
    (out / "python" / "python314._pth").write_text(
        "python314.zip\n.\nLib/site-packages\n../app\nimport site\n", encoding="ascii")
    subprocess.run([str(out / "python" / "python.exe"), "-c",
                    "import django, psycopg, waitress, whitenoise, PIL, argon2; print(django.get_version())"],
                   cwd=out, check=True)
    if __package__:
        from .windows_launchers import write_launchers
    else:
        from windows_launchers import write_launchers
    write_launchers(out)
    (out / "BUILD-INFO.json").write_text(json.dumps({
        "version": "5.0.0-rc.6.1",
        "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "wizard_revision": "P1.2-R1",
        "website_commit": (app / "training" / "SOURCE_COMMIT.txt").read_text().strip(),
        "website_version": "4.0.0-rc.2",
        "website_mode": "exact offline public workspace; fictional data only",
        "protected_mode": "database-backed staging with shared protected interface",
        "channel": "unsigned synthetic staging release candidate"
    }, indent=2) + "\n", encoding="utf-8")
    (out / "READ FIRST.txt").write_text(
        "ROLLFLOW 5.0 RC6.1 - QUICK START (STAGING)\n"
        "1. Install the LocalLab Setup.exe, or extract the entire portable package to a new folder.\n"
        "2. Open RollFlow from the desktop or Start menu (portable: Start RollFlow.cmd).\n"
        "3. Choose Create a fresh named database or Open an existing database.\n"
        "4. For a new database, follow the prompts to create your administrator account.\n"
        "5. Open the local address shown, sign in, and choose School Setup Wizard.\n"
        "Only synthetic records are permitted. Production school mode is blocked.\n"
        "Existing database: stop the old server and take a verified private snapshot before any upgrade.\n"
        "Never delete the old runtime or initialise an existing database.\n"
        "ICT tools and the separate fictional training workspace are optional Start menu entries.\n"
        "See app/docs/v5.0-rc6-three-file-setup.md for details.\n",
        encoding="utf-8")
    (out / "Verify Package.cmd").write_text('@echo off\n"%~dp0python\\python.exe" -B -m deployment.bundle_integrity "%~dp0."\npause\n',encoding="ascii")
    if __package__:
        from .bundle_integrity import manifest
    else:
        from bundle_integrity import manifest
    (out / "Production Readiness.cmd").write_text('@echo off\n"%~dp0python\\python.exe" -B -m deployment.release_readiness\npause\n',encoding="ascii")
    (out / "Pilot Readiness.cmd").write_text('@echo off\n"%~dp0python\\python.exe" -B -m deployment.pilot_readiness --bundle "%~dp0."\npause\n',encoding="ascii")
    manifest(out)
    if args.client_output:
        client=args.client_output.resolve()
        client.mkdir()
        shutil.copytree(args.python_runtime,client/"python")
        for name in ("workstation.py","bundle_integrity.py","Verify-SignedInstaller.ps1"):
            shutil.copyfile(ROOT/"deployment"/name,client/name)
        for name,cmd in (("Configure School Server.cmd","configure"),("Open School Server.cmd","open"),("School Connection Diagnostics.cmd","diagnose")):
            (client/name).write_text('@echo off\n"%~dp0python\\python.exe" -B "%~dp0workstation.py" '+cmd+'\nif errorlevel 1 pause\n'+('pause\n' if cmd!="open" else ''),encoding="ascii")
        (client/"BUILD-INFO.json").write_text(json.dumps({"version":"5.0.0-rc.6.1","channel":"unsigned synthetic staging release candidate","source_commit":subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip(),"mode":"HTTPS browser launcher only"},indent=2),encoding="utf-8")
        (client/"READ FIRST.txt").write_text("Configure the exact school ICT-approved HTTPS server. No database, credentials or student records are stored by the launcher. Use your browser to sign in. Unsigned staging; no real records. See pilot-docs/v5.0-rc4-ict-handover.md.\n",encoding="utf-8")
        pilot_docs=client/"pilot-docs"
        pilot_docs.mkdir()
        for path in sorted([*(app/"docs").glob("v5.0-rc3-*.md"),*(app/"docs").glob("v5.0-rc4-*.md"),*(app/"docs").glob("v5.0-rc5-*.md"),*(app/"docs").glob("v5.0-rc6-*.md")]):
            shutil.copyfile(path,pilot_docs/path.name)
        shutil.copyfile(app/"docs"/"v5-production-qualification.md",pilot_docs/"v5-production-qualification.md")
        manifest(client)


if __name__ == "__main__":
    main()
