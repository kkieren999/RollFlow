"""Launch a fresh, localhost-only fictional RollFlow workspace."""
import argparse
import os
from pathlib import Path
import secrets
import tempfile
import webbrowser


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check installed app without opening a browser.")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="RollFlow-PC-Lab-") as tmp:
        state = Path(tmp).resolve() / "rf-restored"
        state.mkdir()
        (state / ".pc-lab").write_text("fictional disposable lab", encoding="ascii")
        for key in list(os.environ):
            if key.startswith("ROLLFLOW_") or key.startswith("RF_PROTECTED_BROWSER_"):
                del os.environ[key]
        os.environ.update({
            "RF_PC_LAB_STATE": str(state),
            "ROLLFLOW_DEBUG": "1",
            "ROLLFLOW_SECRET_KEY": secrets.token_urlsafe(64),
            "ROLLFLOW_DATA_DIR": str(state),
            "ROLLFLOW_STATIC_ROOT": str(state / "static"),
            "ROLLFLOW_PROTECTED_WORKSPACE": "1",
            "RF_PROTECTED_BROWSER_FIXTURE": "yes",
            "RF_PROTECTED_BROWSER_PASSWORD": secrets.token_urlsafe(48),
            "DJANGO_SETTINGS_MODULE": "rollflow.pc_lab_settings",
        })
        import django
        django.setup()
        from django.db import connections
        try:
            run_lab(args.check)
        finally:
            connections.close_all()


def run_lab(check):
    from django.core.management import call_command
    call_command("migrate", interactive=False, verbosity=0)
    call_command("collectstatic", interactive=False, verbosity=0)
    from django.contrib.auth.models import User
    User.objects.create_user("upgrade-fixture", is_active=False)
    from deployment.protected_browser_fixture import seed
    seed()
    if check:
        from django.test import Client
        client = Client(REMOTE_ADDR="127.0.0.1", HTTP_HOST="127.0.0.1")
        assert client.get("/").status_code == 200
        for role in ("teacher", "other", "leader"):
            response = client.post("/", {"identity": role}, follow=True)
            assert response.status_code == 200, (role, response.status_code)
            assert client.session.get("_auth_user_id")
            assert client.post("/logout/").status_code == 302
        assert client.post("/", {"identity": "admin"}).status_code == 403
        assert Client(REMOTE_ADDR="192.168.1.10", HTTP_HOST="127.0.0.1").get("/").status_code == 403
        assert client.get("/", HTTP_X_FORWARDED_FOR="127.0.0.1").status_code == 403
        from django.contrib.auth.models import User
        User.objects.filter(username="browser_teacher").update(is_active=False)
        assert client.post("/", {"identity": "teacher"}).status_code == 403
        print("Fictional PC lab login, role dashboards and loopback restrictions passed.")
        return
    from django.core.wsgi import get_wsgi_application
    from waitress import create_server
    server = create_server(get_wsgi_application(), host="127.0.0.1", port=0)
    url = "http://127.0.0.1:" + str(server.effective_port) + "/"
    print("FICTIONAL PC LAB ONLY — " + url, flush=True)
    print("Close this window to stop the lab. Do not enter real records.", flush=True)
    try:
        webbrowser.open(url)
        server.run()
    except KeyboardInterrupt:
        pass
    finally:
        server.close()


if __name__ == "__main__":
    main()
