"""Offline proposed school-host configuration preflight.

Never starts a service, reads a database, writes files, or authorises production.
Reports check identifiers and booleans only, never environment values.
Run on approved synthetic infrastructure; release_policy remains authoritative.
"""
import json
import os
import re
from pathlib import Path

from rollflow.release_policy import OPEN_GATES, VERSION

_HOST = re.compile(r"(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$")


def _separated_dirs(first, second):
    if not first or not second:
        return False
    try:
        a, b = Path(first), Path(second)
        if not a.is_absolute() or not b.is_absolute():
            return False
        a, b = a.resolve(), b.resolve()
        return a != b and a not in b.parents and b not in a.parents
    except (OSError, ValueError, RuntimeError):
        return False


def inspect(env):
    """Assess proposed environment, without altering it or returning its values."""
    hosts = [h.strip() for h in env.get("ROLLFLOW_ALLOWED_HOSTS", "").split(",")]
    secret = env.get("ROLLFLOW_SECRET_KEY", "")
    checks = {
        "debug_explicitly_disabled": env.get("ROLLFLOW_DEBUG") == "0",
        "exact_dns_hostnames": bool(hosts) and all(_HOST.fullmatch(h) for h in hosts),
        "secret_minimum_length": len(secret) >= 50 and len(set(secret)) >= 12,
        "postgres_credentials_configured": all(bool(env.get(k, "").strip()) for k in (
            "ROLLFLOW_DB_NAME", "ROLLFLOW_DB_USER", "ROLLFLOW_DB_PASSWORD")),
        "postgres_loopback_only": env.get("ROLLFLOW_DB_HOST") in ("localhost", "127.0.0.1", "::1"),
        "private_and_static_paths_separate": _separated_dirs(
            env.get("ROLLFLOW_DATA_DIR"), env.get("ROLLFLOW_STATIC_ROOT")),
        "trusted_https_proxy_declared": env.get("ROLLFLOW_TRUST_HTTPS_PROXY") == "1",
        "school_mode_remains_disabled": env.get("ROLLFLOW_SCHOOL_MODE", "0") == "0",
        "live_timetable_remains_disabled": env.get("ROLLFLOW_LIVE_TIMETABLE", "0") == "0",
    }
    return {
        "version": VERSION,
        "configuration_checks": checks,
        "configuration_checks_pass": all(checks.values()),
        "production_approved": False,
        "school_startup": "blocked",
        "open_gates": [key for key, _ in OPEN_GATES],
        "limitations": [
            "Configuration checks only; no network, database or service probe.",
            "Directory ACLs, encryption, proxy header stripping, TLS trust, identity, signing and institutional approval are not verified.",
            "No result permits real records or changes the release policy.",
        ],
    }


def main():
    result = inspect(os.environ)
    print(json.dumps(result, indent=2))
    # Never report production success even if every configuration check passes.
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
