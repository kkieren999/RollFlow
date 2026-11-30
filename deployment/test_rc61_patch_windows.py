"""Exercise patch and rollback on the exact downloaded RC6 Windows bundle."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

root=Path(sys.argv[1]).resolve()
package=Path(sys.argv[2]).resolve()
spec=importlib.util.spec_from_file_location("rc61",package/"apply_rc61.py")
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
manifest=(root/"SHA256SUMS.txt").read_bytes()
info=(root/"BUILD-INFO.json").read_bytes()
originals={n:module.sha(root/n) for n in module.FILES}
patch_spec=module.read_json(package/"PATCH.json")
repair=patch_spec["repair"]
assert "postgres/pgAdmin 4/docs/en_US/html/.buildinfo" in repair, "Known missing RC6 documentation file was not recovered"
assert all(not (root/n).exists() for n in repair)
assert all(module.sha(package/"repair"/n)==d for n,d in repair.items())
with tempfile.TemporaryDirectory(dir=root.parent) as folder:
    backup=Path(folder)/"rollback"
    # No school or staging database exists in this clean runner; the separate
    # PostgreSQL workflow tests the underlying private snapshot command.
    with patch.object(module,"states_and_snapshot") as snapshot, patch.object(module,"no_running"):
        module.apply(root,patch_spec,backup)
        snapshot.assert_called_once_with(root)
    assert all(module.sha(root/n)==d for n,d in repair.items())
    assert module.read_json(root/"BUILD-INFO.json")["version"]=="5.0.0-rc.6.1"
    assert module.read_json(root/"BUILD-INFO.json")["wizard_revision"]=="P1.2-R1"
    assert all(module.sha(root/n)==patch_spec["files"][n]["new"] for n in module.FILES)
    try:
        module.check_payload(root,patch_spec)
    except ValueError: pass
    else: raise AssertionError("Already patched bundle was accepted as RC6")
    module.restore_files(root,backup)
    assert (root/"SHA256SUMS.txt").read_bytes()==manifest
    assert (root/"BUILD-INFO.json").read_bytes()==info
    assert all(module.sha(root/n)==v for n,v in originals.items())
    # Tamper with one original application file: refusal before snapshot or writes.
    target=root/module.FILES[0]
    original=target.read_bytes()
    try:
        target.write_bytes(original+b"\n# checksum mismatch")
        try: module.check_payload(root,patch_spec)
        except ValueError: pass
        else: raise AssertionError("Changed base accepted")
    finally: target.write_bytes(original)
    module.verify_bundle(root)
    # Missing ordinary runtime/application files must never be excused.
    required=root/"app/manage.py"
    original=required.read_bytes()
    required.unlink()
    try:
        try: module.repair_download(root,patch_spec)
        except ValueError as exc: assert "Missing required original bundle file" in str(exc)
        else: raise AssertionError("Missing required application file accepted")
    finally: required.write_bytes(original)
    # Missing hidden repair payload must also block the update.
    name=next(iter(repair))
    restored=root/name
    payload=package/"repair"/name
    original=restored.read_bytes()
    restored.unlink()
    payload_original=payload.read_bytes()
    try:
        payload.write_bytes(payload_original+b"tampered")
        try: module.repair_download(root,patch_spec)
        except ValueError: pass
        else: raise AssertionError("Tampered hidden repair accepted")
        assert not restored.exists()
    finally:
        payload.write_bytes(payload_original)
        restored.write_bytes(original)
    module.verify_bundle(root)
print("Exact Windows RC6 bundle patch, checksums and rollback passed.")
