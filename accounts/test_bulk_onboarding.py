from django.contrib.auth.models import User
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from accounts.models import StaffProfile, AccessAudit


@override_settings(ROLLFLOW_PROTECTED_WORKSPACE=True, ROLLFLOW_SCHOOL_MODE=False,
                   ROLLFLOW_LIVE_TIMETABLE=False, SECURE_SSL_REDIRECT=False,
                   SESSION_COOKIE_SECURE=False, CSRF_COOKIE_SECURE=False)
class BulkOnboardingTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("fictional-admin", password=None)
        self.client.force_login(self.admin)
        self.url = reverse("bulk-onboarding")
        self.a = self.create("DEMO-001")
        self.b = self.create("DEMO-002")

    def create(self, code):
        u = User.objects.create_user("oneschool-" + code.lower(), password=None,
                                     first_name="Fictional", last_name=code, is_active=False)
        StaffProfile.objects.create(user=u, staff_id=code, timetable_link_verified=True,
                                    teaching_enabled=True)
        return u

    def activate(self, mode="unique"):
        review = self.client.get(self.url).context["review"]
        return self.client.post(self.url, {"review": review, "action": "all",
                                          "mode": mode, "confirm": "yes"})

    def test_bulk_unique_and_mandatory_change(self):
        r = self.activate()
        self.assertEqual(r.status_code, 200)
        codes = dict(r.context["credentials"])
        self.assertNotEqual(codes[self.a.username], codes[self.b.username])
        self.assertIn("no-store", r.headers["Cache-Control"])
        self.a.refresh_from_db()
        self.assertTrue(self.a.is_active)
        self.assertTrue(self.a.staff_profile.must_change_password)
        self.assertFalse(self.a.is_superuser)
        staff = Client()
        old = codes[self.a.username]
        self.assertEqual(staff.post("/login/", {"username": self.a.username, "password": old}).status_code, 302)
        for path in ("/live/", "/teacher/", "/workspace/", "/admin/"):
            self.assertRedirects(staff.get(path), "/account/password/", fetch_redirect_response=False)
        self.assertEqual(staff.post("/live/roll/", {}).status_code, 403)
        self.assertEqual(staff.post("/account/password/", {"old_password": old,
            "new_password1": old, "new_password2": old}).status_code, 200)
        new = "Fictional-new-password-123!x"
        self.assertEqual(staff.post("/account/password/", {"old_password": old,
            "new_password1": new, "new_password2": new}).status_code, 302)
        self.a.refresh_from_db()
        self.assertTrue(self.a.check_password(new))
        self.assertFalse(self.a.staff_profile.must_change_password)
        self.assertNotIn(old, str(list(AccessAudit.objects.values("before", "after"))))
        self.assertNotEqual(staff.get("/live/").url if staff.get("/live/").status_code == 302 else "", "/account/password/")

    def test_demo_shared_and_non_demo_refused_atomically(self):
        ordinary = self.create("ORDINARY-001")
        self.assertEqual(self.activate("demo").status_code, 302)
        self.a.refresh_from_db()
        self.assertFalse(self.a.is_active)
        ordinary.first_name = ""
        ordinary.save(update_fields=["first_name"])
        r = self.activate("demo")
        self.assertEqual(r.status_code, 200)
        codes = dict(r.context["credentials"])
        self.assertEqual(codes[self.a.username], codes[self.b.username])

    def test_unverified_preserved_and_stale_review(self):
        review = self.client.get(self.url).context["review"]
        StaffProfile.objects.filter(user=self.a).update(timetable_link_verified=False)
        r = self.client.post(self.url, {"review": review, "action": "all", "mode": "unique", "confirm": "yes"})
        self.assertEqual(r.status_code, 302)
        self.b.refresh_from_db()
        self.assertFalse(self.b.is_active)
        r = self.activate()
        self.assertEqual(r.status_code, 302)
        review = self.client.get(self.url).context["review"]
        r = self.client.post(self.url, {"review": review, "action": "all", "mode": "unique", "confirm": "yes", "verify_ids": "yes"})
        self.assertEqual(len(r.context["credentials"]), 2)
        self.assertTrue(StaffProfile.objects.get(user=self.a).timetable_link_verified)

    def test_access_and_csrf(self):
        self.assertEqual(Client().get(self.url).status_code, 302)
        c = Client(enforce_csrf_checks=True)
        c.force_login(self.admin)
        self.assertEqual(c.post(self.url, {}).status_code, 403)

    @override_settings(ROLLFLOW_SCHOOL_MODE=True)
    def test_school_mode_refused(self):
        self.assertEqual(self.client.get(self.url).status_code, 403)
