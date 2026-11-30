"""Synthetic-only tests for the proposed configuration preflight."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from io import StringIO

from deployment.production_preflight import inspect, main
from rollflow.release_policy import OPEN_GATES, assert_school_release


class ProductionPreflightTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        self.env = {
            "ROLLFLOW_DEBUG": "0",
            "ROLLFLOW_ALLOWED_HOSTS": "rollflow.example.invalid",
            "ROLLFLOW_SECRET_KEY": "synthetic-only-0123456789-abcdefghijklmnopqrstuvwxyz-ABC",
            "ROLLFLOW_DB_NAME": "fictional_db",
            "ROLLFLOW_DB_USER": "fictional_user",
            "ROLLFLOW_DB_PASSWORD": "fictional_password",
            "ROLLFLOW_DB_HOST": "127.0.0.1",
            "ROLLFLOW_DATA_DIR": str(root / "private"),
            "ROLLFLOW_STATIC_ROOT": str(root / "static"),
            "ROLLFLOW_TRUST_HTTPS_PROXY": "1",
        }

    def test_configuration_pass_cannot_approve_or_launch(self):
        result = inspect(self.env)
        self.assertTrue(result["configuration_checks_pass"])
        self.assertFalse(result["production_approved"])
        self.assertEqual(result["school_startup"], "blocked")
        self.assertEqual(result["open_gates"], [key for key, _ in OPEN_GATES])
        with self.assertRaises(RuntimeError):
            assert_school_release()
        with patch.dict(os.environ, self.env, clear=True), patch("sys.stdout", new=StringIO()) as out:
            self.assertEqual(main(), 2)
            self.assertFalse(json.loads(out.getvalue())["production_approved"])

    def test_missing_configuration_and_unsafe_values(self):
        self.assertFalse(inspect({})["configuration_checks_pass"])
        cases = [
            ("ROLLFLOW_DEBUG", "1", "debug_explicitly_disabled"),
            ("ROLLFLOW_ALLOWED_HOSTS", "*.example.invalid", "exact_dns_hostnames"),
            ("ROLLFLOW_ALLOWED_HOSTS", "localhost", "exact_dns_hostnames"),
            ("ROLLFLOW_SECRET_KEY", "x" * 60, "secret_minimum_length"),
            ("ROLLFLOW_DB_PASSWORD", "", "postgres_credentials_configured"),
            ("ROLLFLOW_DB_HOST", "external.example.invalid", "postgres_loopback_only"),
            ("ROLLFLOW_DATA_DIR", self.env["ROLLFLOW_STATIC_ROOT"], "private_and_static_paths_separate"),
            ("ROLLFLOW_DATA_DIR", str(Path(self.env["ROLLFLOW_STATIC_ROOT"]) / "private"), "private_and_static_paths_separate"),
            ("ROLLFLOW_STATIC_ROOT", "relative", "private_and_static_paths_separate"),
            ("ROLLFLOW_TRUST_HTTPS_PROXY", "0", "trusted_https_proxy_declared"),
            ("ROLLFLOW_SCHOOL_MODE", "1", "school_mode_remains_disabled"),
            ("ROLLFLOW_LIVE_TIMETABLE", "1", "live_timetable_remains_disabled"),
        ]
        for key, value, check in cases:
            with self.subTest(key=key, check=check):
                result = inspect({**self.env, key: value})
                self.assertFalse(result["configuration_checks"][check])
                self.assertFalse(result["configuration_checks_pass"])

    def test_report_does_not_echo_configuration(self):
        result = json.dumps(inspect(self.env))
        for key in ("ROLLFLOW_SECRET_KEY", "ROLLFLOW_DB_PASSWORD", "ROLLFLOW_DB_USER",
                    "ROLLFLOW_DB_NAME", "ROLLFLOW_ALLOWED_HOSTS", "ROLLFLOW_DATA_DIR",
                    "ROLLFLOW_STATIC_ROOT"):
            self.assertNotIn(self.env[key], result)


if __name__ == "__main__":
    unittest.main()
