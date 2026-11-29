import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from .database_manager import new_state, read_instance, choose_ports


class DatabaseManagerTests(unittest.TestCase):
    def test_new_state_never_overwrites(self):
        with tempfile.TemporaryDirectory() as folder:
            base = Path(folder).resolve()
            path = new_state(base, "Term4-Test")
            path.mkdir(parents=True)
            with self.assertRaises(ValueError):
                new_state(base, "Term4-Test")
            for bad in ("../other", "a/b", "CON", "", "a b"):
                with self.assertRaises(ValueError):
                    new_state(base, bad)

    def test_unrecognised_state_is_not_opened(self):
        with tempfile.TemporaryDirectory() as folder:
            base = Path(folder).resolve()
            self.assertIsNone(read_instance(base))
            (base / "instance.json").write_text('{"mode":"school"}')
            self.assertIsNone(read_instance(base))

    def test_ports_avoid_known_and_busy_pairs(self):
        with tempfile.TemporaryDirectory() as folder:
            with patch("deployment.database_manager.available_port", side_effect=lambda p:p not in {55440,18091}):
                self.assertEqual(choose_ports(Path(folder).resolve()), (55442,18092))
