from datetime import date
from unittest.mock import patch
from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from .models import ImportedTimetable, ImportedTimetableDay, OneSchoolArchiveBatch, SchoolSetupProfile, SecurityEvent
from .setup_wizard import source_step, setup_state


@override_settings(ROLLFLOW_PROTECTED_WORKSPACE=True, SECURE_SSL_REDIRECT=False,
                   SESSION_COOKIE_SECURE=False, CSRF_COOKIE_SECURE=False)
class SetupWizardTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("fictional-setup-admin")
        self.staff = User.objects.create_user("fictional-setup-staff")
        self.url = reverse("school-setup-wizard")

    def test_admin_only_and_profile_persists(self):
        self.assertEqual(self.client.get(self.url).status_code, 302)
        self.client.force_login(self.staff)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.client.post(self.url, {"action":"profile"}).status_code, 403)
        self.client.force_login(self.admin)
        response = self.client.get(self.url)
        self.assertContains(response, "School Setup Wizard")
        self.assertEqual(response.context["completed"], 0)
        self.assertEqual(response.context["selected"]["number"], 1)
        self.assertIn("no-store", response["Cache-Control"])
        self.assertEqual(self.client.post(self.url, {"action":"profile","school_name":"Fictional school",
            "academic_year":2026,"period_label":"Term 4"}).status_code, 400)
        self.assertRedirects(self.client.post(self.url, {"action":"profile","school_name":"Fictional school",
            "academic_year":2026,"period_label":"Term 4","confirm":"yes"}), self.url)
        self.assertEqual(SchoolSetupProfile.objects.get(pk=1).school_name, "Fictional school")
        response = self.client.get(self.url)
        self.assertEqual(response.context["selected"]["number"], 2)
        self.assertEqual(response.context["completed"], 1)
        self.assertFalse(response.context["all_done"])

    def test_progress_uses_actual_latest_source_status(self):
        self.client.force_login(self.admin)
        batch = OneSchoolArchiveBatch.objects.create(kind="students", label="Fictional", created_by=self.admin)
        self.assertFalse(source_step("students")[0])
        self.assertContains(self.client.get(self.url, {"step":2}), "Uploaded")
        batch.status = "applied"
        batch.save(update_fields=["status"])
        self.assertTrue(source_step("students")[0])
        self.assertContains(self.client.get(self.url, {"step":2}), "Applied source reviewed")
        batch.source_purged_at = timezone.now()
        batch.save(update_fields=["source_purged_at"])
        self.assertFalse(source_step("students")[0])
        self.assertContains(self.client.get(self.url, {"step":2}), "Original purged")
        response = self.client.get(reverse("oneschool-documents"), {"kind":"class_members"})
        self.assertEqual(response.context["form"].initial["kind"], "class_members")

    def test_inline_timetable_precedes_class_memberships(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.client.force_login(self.admin)
        source = self.client.get(reverse("oneschool-sample")).content
        step = self.client.get(self.url, {"step":4})
        self.assertEqual(step.context["selected"]["title"], "Import school timetable")
        self.assertContains(step, 'action="/manage/oneschool/?setup=1"')
        self.assertContains(self.client.get(self.url, {"step":5}), "Publish the dated timetable")
        upload = self.client.post(reverse("oneschool-centre")+"?setup=1",
            {"name":"Fictional schedule","fictional":"on","csv":SimpleUploadedFile("timetable.csv",source)})
        self.assertRedirects(upload, self.url+"?step=4")
        version = ImportedTimetable.objects.get()
        self.assertEqual(version.status,"draft")
        publish_url = reverse("oneschool-publish",args=[version.pk])+"?setup=1"
        self.assertContains(self.client.get(self.url,{"step":4}), publish_url)
        self.assertRedirects(self.client.post(publish_url,{"ack":"yes"}),self.url)
        version.refresh_from_db()
        self.assertEqual(version.status,"published")
        self.assertTrue(self.client.get(self.url,{"step":4}).context["selected"]["done"])

    def test_stale_or_missing_review_token_cannot_complete_step(self):
        self.client.force_login(self.admin)
        self.assertEqual(self.client.post(self.url, {"action":"validation","digest":"a"*64,"confirm":"yes"}).status_code,400)
        v = ImportedTimetable.objects.create(name="Fictional dated source", digest="a"*64,
                status="published", published_at=timezone.now(), created_by=self.admin)
        ImportedTimetableDay.objects.create(version=v, date=date(2026,11,30), allocations=[{
            "code":"FAKE7A","subject":"Fictional English","year":7,"period":"1",
            "start":"09:00","end":"10:00","staff_id":"FICT01","staff_code":"FAKE","room":"R1"}])
        self.assertEqual(self.client.post(self.url, {"action":"periods","digest":"b"*64,"confirm":"yes"}).status_code,400)
        self.assertRedirects(self.client.post(self.url, {"action":"periods","digest":v.digest,"confirm":"yes"}), self.url)
        self.assertTrue(SecurityEvent.objects.filter(event="setup_period_review", subject=v.digest).exists())
        self.assertTrue(setup_state()["periods_ok"])
        self.assertFalse(setup_state()["ready"])
        self.assertEqual(self.client.post(self.url, {"action":"rehearsal","digest":v.digest,"confirm":"yes"}).status_code,400)
        v.status="archived"
        v.save(update_fields=["status"])
        ImportedTimetable.objects.create(name="Replacement", digest="c"*64, status="published", published_at=timezone.now(),created_by=self.admin)
        self.assertFalse(setup_state()["periods_ok"])
