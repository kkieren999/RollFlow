from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings, Client
from django.urls import reverse
from accounts.models import StaffProfile, AccessAudit


@override_settings(ROLLFLOW_PROTECTED_WORKSPACE=True, ROLLFLOW_SCHOOL_MODE=False,
                   ROLLFLOW_LIVE_TIMETABLE=False)
class PasswordEnrollmentTests(TestCase):
    def setUp(self):
        users = get_user_model().objects
        self.admin = users.create_superuser(username="fictional-admin", password=None)
        self.staff = users.create_user(username="fictional-staff", password=None, is_active=False)
        StaffProfile.objects.create(user=self.staff)
        self.admin_client = Client()
        self.admin_client.force_login(self.admin)
        self.issue = reverse("initial-password-issue", args=[self.staff.pk])
        self.redeem = reverse("initial-password")
        self.password = "Fictional-test-password-739!x"

    def get_code(self):
        response = self.admin_client.post(self.issue)
        self.assertEqual(response.status_code, 200)
        return response.context["code"]

    def submit(self, code):
        return self.client.post(self.redeem, {"code": code, "password": self.password,
                                             "password_confirm": self.password})

    def test_first_password_does_not_activate_or_login(self):
        code = self.get_code()
        self.assertEqual(self.submit(code).status_code, 200)
        self.staff.refresh_from_db()
        self.assertTrue(self.staff.check_password(self.password))
        self.assertFalse(self.staff.is_active)
        self.assertNotIn("_auth_user_id", self.client.session)
        self.assertEqual(self.submit(code).status_code, 400)
        self.assertEqual(AccessAudit.objects.filter(target=self.staff).count(), 2)

    def test_invalid_and_expired_code(self):
        code = self.get_code()
        self.assertEqual(self.submit(code + "x").status_code, 400)
        import time
        with patch("django.core.signing.time.time", return_value=time.time() + 901):
            self.assertEqual(self.submit(code).status_code, 400)
        self.staff.refresh_from_db()
        self.assertFalse(self.staff.has_usable_password())

    def test_unauthorised_issue_and_active_account(self):
        self.assertEqual(self.client.post(self.issue).status_code, 302)
        self.staff.is_active = True
        self.staff.save(update_fields=["is_active"])
        self.assertEqual(self.admin_client.post(self.issue).status_code, 400)

    def test_csrf_required(self):
        client = Client(enforce_csrf_checks=True)
        self.assertEqual(client.post(self.redeem, {"code": "fake"}).status_code, 403)

    @override_settings(ROLLFLOW_SCHOOL_MODE=True)
    def test_production_still_blocked(self):
        self.assertEqual(self.admin_client.post(self.issue).status_code, 403)
        self.assertEqual(self.client.get(self.redeem).status_code, 403)
