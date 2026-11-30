"""One entry point for the complete website; explicit, separate protected mode."""
from pathlib import Path

EXISTING = r"%LOCALAPPDATA%\RollFlow-V3641-Staging"
FRESH = r"%LOCALAPPDATA%\RollFlow-V38-Fresh-Staging"


def launcher_text(state, command, options=""):
    return (
        '@echo off\nsetlocal\n'
        '"%~dp0python\\python.exe" -m deployment.native --state "' + state + '" ' +
        command + options + ' %*\n'
        'if errorlevel 1 pause\n'
    )


def write_launchers(out: Path):
    website = (
        '@echo off\nsetlocal\n'
        'title RollFlow - School Management System (fictional workspace)\n'
        '"%~dp0python\\python.exe" -m deployment.training\n'
        'if errorlevel 1 pause\n'
    )
    for name in ("Open Training Demo.cmd",):
        (out / name).write_text(website, encoding="ascii")
    (out / "Open Fictional Windows Login Lab.cmd").write_text(
        '@echo off\nsetlocal\n"%~dp0python\\python.exe" -B -m deployment.pc_lab\nif errorlevel 1 pause\n',
        encoding="ascii")
    commands = {
        "First Setup Fresh.cmd": (FRESH, "init", " --db-port 55438 --web-port 18087"),
        "Start Fresh Protected.cmd": (FRESH, "start", ""),
        "Upgrade Fresh Protected.cmd": (FRESH, "upgrade", ""),
        "Manage Fresh Protected.cmd": (FRESH, "manage", ""),
        "Snapshot Fresh Protected.cmd": (FRESH, "snapshot", ""),
        "Diagnose Fresh Protected.cmd": (FRESH, "diagnostics", ""),
        "Snapshot Existing Protected.cmd": (EXISTING, "snapshot", ""),
        "Diagnose Existing Protected.cmd": (EXISTING, "diagnostics", ""),
        "Backup Fresh Protected.cmd": (FRESH, "backup", ""),
        "Start Existing Protected.cmd": (EXISTING, "start", ""),
        "Upgrade Existing.cmd": (EXISTING, "upgrade", ""),
        "Manage RollFlow.cmd": (EXISTING, "manage", ""),
        "Backup RollFlow.cmd": (EXISTING, "backup", ""),
    }
    # Retain the old setup name, but explicitly initialise a fresh database.
    commands["First Setup.cmd"] = commands["First Setup Fresh.cmd"]
    for name, (state, command, options) in commands.items():
        (out / name).write_text(launcher_text(state, command, options), encoding="ascii")
    (out / "Database Manager.cmd").write_text(
        '@echo off\nsetlocal\n"%~dp0python\\python.exe" -B -m deployment.database_manager\nif errorlevel 1 pause\n', encoding="ascii")
    # Single normal entry point; the database manager owns all state selection.
    # Training and legacy maintenance launchers remain separate, opt-in tools.
    (out / "Protected Workspace.cmd").write_text(
        '@echo off\nsetlocal\n'
        'title RollFlow - protected school workspace (staging)\n'
        'call "%~dp0Database Manager.cmd"\n'
        'exit /b %errorlevel%\n', encoding="ascii")

    (out / "Start RollFlow.cmd").write_text('@echo off\ncall "%~dp0Protected Workspace.cmd"\n', encoding="ascii")
