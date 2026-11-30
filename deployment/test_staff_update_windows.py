"""Exact installed base patch and rollback test; database snapshot tested separately in full CI."""
import importlib.util
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

root=Path(sys.argv[1]).resolve()
package=Path(sys.argv[2]).resolve()
spec=importlib.util.spec_from_file_location("staff_update",package/"apply_staff_update.py")
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
manifest=(root/"SHA256SUMS.txt").read_bytes()
info=(root/"BUILD-INFO.json").read_bytes()
originals={n:module.sha(root/n) for n in module.FILES}
payload=module.read_json(package/"PATCH.json")
with tempfile.TemporaryDirectory(dir=root.parent) as folder:
    backup=Path(folder)/"rollback"
    with patch.object(module,"states_and_snapshot") as snapshot, patch.object(module,"no_running"):
        module.apply(root,payload,backup)
        snapshot.assert_called_once_with(root)
    assert module.read_json(root/"BUILD-INFO.json")["staff_update_revision"]=="S1"
    assert all(module.sha(root/n)==payload["files"][n]["new"] for n in module.FILES)
    try: module.check_payload(root,payload)
    except ValueError: pass
    else: raise AssertionError("Already patched bundle was accepted")
    module.restore_files(root,backup)
    assert (root/"SHA256SUMS.txt").read_bytes()==manifest
    assert (root/"BUILD-INFO.json").read_bytes()==info
    assert all(module.sha(root/n)==v for n,v in originals.items())
    target=root/module.FILES[0]
    old=target.read_bytes()
    try:
        target.write_bytes(old+b"\n# tamper")
        try: module.check_payload(root,payload)
        except ValueError: pass
        else: raise AssertionError("Changed base accepted")
    finally: target.write_bytes(old)
    module.verify_bundle(root)
    # A hung Windows process check must terminate without bypassing the guard.
    import subprocess
    with patch.object(module.subprocess,"run",side_effect=subprocess.TimeoutExpired("powershell",60)):
        try: module.no_running(root)
        except ValueError as exc: assert "timed out" in str(exc)
        else: raise AssertionError("Process check timeout ignored")
print("Exact RC6.1 patch and rollback verified.")
