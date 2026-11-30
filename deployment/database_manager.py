"""Guided local synthetic database lifecycle; no web-triggered OS commands."""
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def locations(base):
    return [base / "RollFlow-V3641-Staging", base / "RollFlow-V38-Fresh-Staging",
            base / "RollFlow-RC4-NewDatabase"] + sorted((base / "RollFlow-LocalDatabases").glob("*"))


def local_base():
    value = os.environ.get("LOCALAPPDATA")
    if not value or os.name != "nt":
        raise ValueError("Run this manager from a local Windows account.")
    return Path(value).resolve()


def new_state(base, name):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,39}", name) or name.upper() in {"CON","PRN","AUX","NUL","COM1","COM2","COM3","COM4","COM5","COM6","COM7","COM8","COM9","LPT1","LPT2","LPT3","LPT4","LPT5","LPT6","LPT7","LPT8","LPT9"}:
        raise ValueError("Use 1–40 letters, digits, hyphens or underscores; no reserved Windows device name.")
    root = base / "RollFlow-LocalDatabases"
    if root.is_symlink() or (root.exists() and root.resolve() != root):
        raise ValueError("Database folder must not be redirected.")
    path = root / name
    if path.exists() or path.is_symlink():
        raise ValueError("That database folder already exists. Choose another name; nothing was overwritten.")
    return path


def read_instance(path):
    if path.is_symlink() or not path.is_dir() or path.resolve() != path:
        return None
    try:
        cfg = json.loads((path / "instance.json").read_text(encoding="utf-8"))
        if not isinstance(cfg, dict) or cfg.get("state") != str(path) or cfg.get("mode") != "staging" or cfg.get("host") != "localhost":
            return None
        if not all(type(cfg.get(key)) is int and 1024 <= cfg[key] <= 65535 for key in ("db_port","web_port")) or cfg["db_port"] == cfg["web_port"]:
            return None
        return cfg
    except (OSError, ValueError, TypeError):
        return None


def available_port(port):
    try:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", port))
        return True
    except OSError:
        return False


def choose_ports(base):
    used = {55433, 55438, 55439, 18085, 18087, 18088}
    for p in locations(base):
        cfg = read_instance(p)
        if cfg:
            used.update((cfg["db_port"], cfg["web_port"]))
    for i in range(100):
        db, web = 55440+i, 18090+i
        if db not in used and web not in used and available_port(db) and available_port(web):
            return db, web
    raise ValueError("No free staging port pair. Ask ICT to review existing instances.")


def native(state, *args):
    # Reuse the same guarded native commands as the original launchers.
    return subprocess.run([sys.executable, "-B", "-m", "deployment.native", "--state", str(state), *map(str,args)], cwd=ROOT).returncode


def select_instance(base):
    found = [(p, read_instance(p)) for p in locations(base) if p.exists()]
    for n, (p, cfg) in enumerate(found, 1):
        status = f"http://localhost:{cfg['web_port']}/" if cfg else "Incomplete or unrecognised — preserve; cannot start"
        print(f"{n}. {p.name} — {status}")
    if not found:
        raise ValueError("No databases found. Create a fresh database first.")
    choice = input("Choose database number (blank to cancel): ").strip()
    if not choice:
        return None
    if not choice.isdecimal() or not 1 <= int(choice) <= len(found):
        raise ValueError("Choose a listed number.")
    path, cfg = found[int(choice)-1]
    if not cfg:
        raise ValueError("This database cannot be safely opened. Preserve it for recovery review.")
    return path, cfg


def confirmed(prompt):
    return input(prompt + " [type YES to continue]: ").strip() == "YES"


def main():
    base = local_base()
    while True:
        print("\nRollFlow Database Manager — fictional local staging only")
        print("GET STARTED\n1. Create a fresh named database\n2. Open an existing database\n\nICT MAINTENANCE\n3. Create private snapshot (server stopped)\n4. Restore snapshot into a NEW database\n5. Back up and upgrade (server stopped)\n6. Diagnostics\nQ. Exit")
        choice = input("Choose: ").strip().lower()
        if choice in ("q", ""):
            return
        try:
            if choice in ("1","4"):
                if choice == "4":
                    snapshot = Path(input("Verified private snapshot folder: ").strip().strip('"')).resolve()
                    if not snapshot.is_dir():
                        raise ValueError("Snapshot folder not found.")
                name = input("Name for the NEW database (e.g. Term4-Test): ").strip()
                if not name:
                    continue
                state = new_state(base, name)
                db, web = choose_ports(base)
                print(f"New location: {state}\nDatabase port: {db} | Browser: http://localhost:{web}/")
                if not confirmed("Use fictional data only; existing databases will not be changed."):
                    continue
                command = ["init"] if choice == "1" else ["restore-staging", str(snapshot)]
                rc = native(state, *command, "--db-port", db, "--web-port", web)
                if rc:
                    print("Setup did not complete. The new folder may contain partial state; preserve it and choose another name or seek recovery review.")
                elif confirmed("Database created successfully. Open it now?"):
                    print(f"Open http://localhost:{web}/ and keep this window running.")
                    native(state, "start")
            elif choice in ("2","3","5","6"):
                selected = select_instance(base)
                if not selected:
                    continue
                state, cfg = selected
                if choice == "2":
                    print(f"Open http://localhost:{cfg['web_port']}/. Ctrl+C stops the server.")
                    native(state, "start")
                elif choice == "3":
                    value = input("New private snapshot folder (approved encrypted storage): ").strip().strip('"')
                    if not value:
                        continue
                    dest = Path(value).expanduser().resolve()
                    if dest.exists() or dest.is_relative_to(ROOT.parent) or dest.is_relative_to(base / "RollFlow-LocalDatabases") or any(dest.is_relative_to(p.resolve()) for p in locations(base)):
                        raise ValueError("Choose a new backup directory outside application and database folders.")
                    if confirmed("Confirm the server is stopped and storage is private."):
                        native(state, "snapshot", dest)
                elif choice == "5":
                    if confirmed("Confirm stopped database, approved private backup storage and reviewed upgrade plan."):
                        native(state, "upgrade")
                else:
                    native(state, "diagnostics")
            else:
                print("Choose a listed option.")
        except KeyboardInterrupt:
            print("\nOperation interrupted. Review database status before retrying.")
        except (ValueError, OSError) as exc:
            print(f"Unable to continue: {exc}")


if __name__ == "__main__":
    main()
