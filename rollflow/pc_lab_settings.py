"""Private disposable PC lab settings, never used by native server startup."""
import os
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured

state = Path(os.environ.get("RF_PC_LAB_STATE", "")).resolve()
if (not state.parent.name.startswith("RollFlow-PC-Lab-") or state.name != "rf-restored"
        or not (state / ".pc-lab").is_file()
        or os.environ.get("ROLLFLOW_DEBUG") != "1"
        or os.environ.get("ROLLFLOW_DATA_DIR") != str(state)
        or any(os.environ.get(k) for k in ("ROLLFLOW_DB_NAME", "ROLLFLOW_DB_USER",
            "ROLLFLOW_DB_PASSWORD", "ROLLFLOW_SCHOOL_MODE", "ROLLFLOW_LIVE_TIMETABLE",
            "ROLLFLOW_TRUST_HTTPS_PROXY"))):
    raise ImproperlyConfigured("Only the disposable local PC lab is supported.")

from .settings import *

if DATABASES["default"]["ENGINE"] != "django.db.backends.sqlite3":
    raise ImproperlyConfigured("The PC lab never uses a native school database.")

ROLLFLOW_PC_LAB = True
ROLLFLOW_PROTECTED_WORKSPACE = True
ALLOWED_HOSTS = ["127.0.0.1"]
ROOT_URLCONF = "rollflow.pc_lab_urls"
MIDDLEWARE = ["rollflow.pc_lab_urls.LocalLabOnly"] + MIDDLEWARE
SESSION_COOKIE_NAME = "rollflow_pc_lab_session"
CSRF_COOKIE_NAME = "rollflow_pc_lab_csrf"
SESSION_COOKIE_AGE = 3600
