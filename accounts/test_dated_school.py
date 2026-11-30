"""Synthetic dated publication regressions; never load school exports in CI."""
import hashlib
import tempfile
from datetime import timedelta
from pathlib import Path
from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone
from .connected_school import current, visible_slots, personal_codes
from .dated_school import build_dated_candidate
from .models import (StaffProfile, Student, ImportedTimetable, ImportedTimetableDay,
    OneSchoolArchiveBatch, OneSchoolArchivedFile, OneSchoolClassMembership)
from .oneschool_csv import HEADER, parse
from .oneschool_storage import save_encrypted
from .test_connected_school import fictional_students

@override_settings(SECURE_SSL_REDIRECT=False, SESSION_COOKIE_SECURE=False, CSRF_COOKIE_SECURE=False)
class DatedSchoolTests(TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        flags = override_settings(ROLLFLOW_ARCHIVE_STATE_DIR=Path(temp.name))
        flags.enable()
        self.addCleanup(flags.disable)
        self.admin = User.objects.create_superuser("dated-admin", password="Fictional123!")
        self.a = User.objects.create_user("dated-a", password="Fictional123!")
        self.b = User.objects.create_user("dated-b", password="Fictional123!")
        self.profile = StaffProfile.objects.create(user=self.a, staff_id="ID-A", teaching_enabled=True, timetable_link_verified=True)
        StaffProfile.objects.create(user=self.b, staff_id="ID-B", teaching_enabled=True, timetable_link_verified=True)
        today = timezone.localdate()
        self.monday = today - timedelta(days=today.weekday())
        self.other_day = self.monday + timedelta(days=7)
        def csv_row(day, code, staff, period, start, end):
            return ",".join([code, "Fictional subject", "07", day.strftime("%a"), day.strftime("%d/%m/%Y"),
                period, start, end, staff, "", staff, "Ignored", "Name", "ROOM", "Fictional room"])
        raw = ("\n".join([",".join(HEADER),
            csv_row(self.monday, "DEMO07A", "ID-A", "Care class", "08:35", "08:50"),
            csv_row(self.monday, "DEMO07B", "ID-B", "PERIOD 1", "09:00", "10:10"),
            csv_row(self.other_day, "DEMO07A", "ID-C", "PERIOD 2", "10:15", "11:25")])+"\n").encode()
        days, summary, digest = parse(raw)
        self.version = ImportedTimetable.objects.create(name="Fictional dated feed", status="published",
            summary=summary, digest=digest, created_by=self.admin, published_at=timezone.now())
        ImportedTimetableDay.objects.bulk_create([ImportedTimetableDay(version=self.version, date=day, allocations=rows)
            for day, rows in days.items()])
        self.student = Student.objects.create(student_id="000FAKE01", first_name="Learner", last_name="Example", year_level=7)
        self.other = Student.objects.create(student_id="000FAKE02", first_name="Pupil", last_name="Practice", year_level=7)
        self.client.force_login(self.admin)
    def source(self, kind, filename, raw):
        batch = OneSchoolArchiveBatch.objects.create(kind=kind, label="Fictional", created_by=self.admin,
            status="applied", applied_at=timezone.now())
        OneSchoolArchivedFile.objects.create(batch=batch, original_name=filename, storage_token=save_encrypted(raw),
            sha256=hashlib.sha256(raw).hexdigest(), size=len(raw), format="."+filename.rsplit(".",1)[1])
        return batch
    def rosters(self):
        self.source("students", "fictional.xlsx", fictional_students())
        batch = self.source("class_members", "fictional.csv", b"EQID,Class_Name\n000FAKE01,DEMO07A\n000FAKE02,DEMO07B\n")
        OneSchoolClassMembership.objects.create(student=self.student, class_code="DEMO07A", source_batch=batch)
        OneSchoolClassMembership.objects.create(student=self.other, class_code="DEMO07B", source_batch=batch)
        OneSchoolClassMembership.objects.create(student=self.other, class_code="DEMO07A", source_batch=batch)
    def preview(self):
        response = self.client.get("/manage/connected/dated/")
        self.assertEqual(response.status_code, 200)
        self.assertIsNotNone(response.context["preview"], response.context["error"])
        return response.context["preview"]
    def publish(self):
        p = self.preview()
        response = self.client.post("/manage/connected/dated/", {"action":"publish", "digest":p["digest"], "confirm":"yes"})
        self.assertEqual(response.status_code, 302)
        return current()
    def test_exact_absent_student_exclusions_and_source_change(self):
        from .models import SecurityEvent
        self.source("students", "fictional.xlsx", fictional_students())
        batch = self.source("class_members", "fictional.csv",
            b"EQID,Class_Name\n000FAKE01,DEMO07A\n000LEFT99,DEMO07B\n")
        OneSchoolClassMembership.objects.create(student=self.student, class_code="DEMO07A", source_batch=batch)
        details = {}
        _, snapshot, digest = build_dated_candidate(self.version, details)
        self.assertEqual(snapshot["stats"]["skipped_pairs"], 1)
        self.assertEqual(details["pairs"], [("000LEFT99","DEMO07B")])
        self.assertFalse(details["confirmed"])
        url = "/manage/school-setup/"
        self.assertContains(self.client.get(url+"?step=7"), "Students absent from the active SM110 directory")
        self.assertEqual(self.client.post(url,{"action":"absent_students","digest":"bad","confirm":"yes"}).status_code,400)
        self.assertContains(self.client.post("/manage/connected/dated/",{"action":"publish","digest":digest,"confirm":"yes"}), "Unresolved membership pairs")
        self.assertIsNone(current())
        self.assertRedirects(self.client.post(url,{"action":"absent_students","digest":details["digest"],"confirm":"yes"}),url+"?step=7")
        _, snapshot, next_digest = build_dated_candidate(self.version)
        self.assertNotEqual(digest,next_digest)
        self.assertEqual(snapshot["stats"]["confirmed_excluded_pairs"],1)
        self.assertEqual(snapshot["stats"]["skipped_pairs"],0)
        self.assertEqual(snapshot["stats"]["memberships"],1)
        self.assertTrue(SecurityEvent.objects.filter(event="setup_absent_student_review",subject=details["digest"]).exists())
        self.publish()
        self.source("students","new.xlsx",fictional_students())
        _, snapshot, _ = build_dated_candidate(self.version)
        self.assertEqual(snapshot["stats"]["skipped_pairs"],1)
        self.assertEqual(snapshot["stats"]["confirmed_excluded_pairs"],0)

    def test_unknown_class_is_not_excludable(self):
        self.source("students", "fictional.xlsx", fictional_students())
        self.source("class_members", "fictional.csv", b"EQID,Class_Name\n000LEFT99,MISSING\n")
        details = {}
        _, snapshot, _ = build_dated_candidate(self.version,details)
        self.assertEqual(snapshot["stats"]["skipped_pairs"],1)
        self.assertEqual(details["pairs"],[])

    def test_timetable_only_and_missing_staff(self):
        p = self.preview()
        self.assertFalse(p["stats"]["rosters_ready"])
        self.assertEqual(p["stats"]["staff"], 3)
        self.assertEqual(p["stats"]["missing_profiles"], ["ID-C"])
        self.assertEqual(self.client.post("/manage/connected/dated/", {"action":"prepare","digest":p["digest"],"confirm":"yes"}).status_code, 302)
        pending = User.objects.get(username="oneschool-id-c")
        self.assertFalse(pending.is_active)
        self.assertFalse(pending.has_usable_password())
        self.assertFalse(pending.staff_profile.teaching_enabled)
        self.assertFalse(pending.staff_profile.timetable_link_verified)
        # Old approval invalid after identity inventory changes.
        self.assertContains(self.client.post("/manage/connected/dated/", {"action":"publish","digest":p["digest"],"confirm":"yes"}), "Review")
        self.assertIsNone(current())
        publication = self.publish()
        self.assertEqual(publication.snapshot["stats"]["memberships"], 0)
        self.assertEqual(publication.snapshot["stats"]["classes"], 2)
    def test_actual_dates_allocations_and_roster_scope(self):
        self.rosters()
        publication = self.publish()
        self.assertTrue(publication.snapshot["stats"]["rosters_ready"])
        self.assertEqual(publication.snapshot["stats"]["memberships"], 2)
        self.assertEqual(publication.snapshot["timetable_version"], self.version.pk)
        self.assertEqual(personal_codes(publication, self.a), {"ID-A"})
        self.assertEqual(visible_slots(publication, self.monday, {"ID-A"})[0]["period_label"], "Care class")
        self.assertEqual(visible_slots(publication, self.monday+timedelta(days=1)), [])
        self.assertEqual(visible_slots(publication, self.other_day, {"ID-A"}), [])
        self.client.force_login(self.a)
        path = "/teacher/roster/DEMO07A/?date="+self.monday.isoformat()
        self.assertContains(self.client.get(path), "Learner")
        self.assertNotContains(self.client.get(path), "Pupil")
        self.assertEqual(self.client.get("/teacher/roster/DEMO07A/?date="+self.other_day.isoformat()).status_code,403)
        self.assertEqual(self.client.get("/teacher/roster/DEMO07B/?date="+self.monday.isoformat()).status_code,403)
        self.assertEqual(self.client.get("/manage/connected/dated/").status_code,403)
        self.profile.teaching_enabled = False
        self.profile.save(update_fields=["teaching_enabled"])
        self.assertEqual(personal_codes(publication, self.a), set())
    def test_new_import_does_not_silently_replace_connected_publication(self):
        publication = self.publish()
        self.version.status = "archived"
        self.version.save(update_fields=["status"])
        self.assertEqual(current().pk, publication.pk)
        self.assertEqual(len(visible_slots(current(), self.monday)),2)

    def test_data_centre_source_freshness_and_duplicate_publication(self):
        from .attendance import publication_ready
        self.rosters()
        publication = self.publish()
        self.assertTrue(publication_ready(publication))
        response = self.client.get("/manage/school-data/")
        self.assertContains(response, "Candidate changes and validation")
        self.assertEqual(response.context["changes"]["membership_added"], 0)
        self.assertEqual(self.publish().pk, publication.pk)
        self.source("students", "replacement.xlsx", fictional_students())
        self.assertFalse(publication_ready(publication))
        self.assertContains(self.client.get("/manage/school-data/"), "Review and republish the student directory")
        self.assertNotEqual(self.publish().pk, publication.pk)
        self.assertTrue(publication_ready(current()))
        self.client.force_login(self.a)
        self.assertEqual(self.client.get("/manage/school-data/").status_code,403)
        self.assertEqual(self.client.get("/manage/school-data/transfers/").status_code,403)

    def test_safe_restore_requires_exact_sources_and_creates_new_identity(self):
        from .models import ConnectedSchoolPublication
        self.rosters()
        original = self.publish()
        original.active=False
        original.save(update_fields=["active"])
        path=f"/manage/school-data/restore/{original.pk}/"
        self.assertEqual(self.client.post(path,{"confirm":"yes","digest":"wrong"}).status_code,400)
        self.assertEqual(self.client.post(path,{"confirm":"yes","digest":original.digest}).status_code,302)
        self.assertNotEqual(current().pk,original.pk)
        self.assertEqual(current().digest,original.digest)
        self.assertFalse(ConnectedSchoolPublication.objects.get(pk=original.pk).active)
        active=current()
        active.active=False
        active.save(update_fields=["active"])
        self.source("students","changed.xlsx",fictional_students())
        self.assertContains(self.client.post(path,{"confirm":"yes","digest":original.digest}),"Current sources or identities differ")
        self.assertIsNone(current())

    def test_restore_and_replacement_protect_recorded_rolls(self):
        from .models import AttendanceRoll
        self.rosters()
        original=self.publish()
        roll=AttendanceRoll.objects.create(publication=original,lesson_date=self.monday,
            class_code="DEMO07A",period="Care class",start="08:35",end="08:50",
            teacher=self.a,roster=[self.student.pk],marks={str(self.student.pk):"P"})
        self.source("students","replacement.xlsx",fictional_students())
        p=self.preview()
        request={"action":"publish","digest":p["digest"],"confirm":"yes"}
        self.assertContains(self.client.post("/manage/connected/dated/",request),"explicitly acknowledge")
        self.assertEqual(current().pk,original.pk)
        request["acknowledge_rolls"]="yes"
        self.assertEqual(self.client.post("/manage/connected/dated/",request).status_code,302)
        latest=current()
        latest.active=False
        latest.save(update_fields=["active"])
        self.assertContains(self.client.post(f"/manage/school-data/restore/{latest.pk}/",
            {"confirm":"yes","digest":latest.digest}),"Attendance exists")
        roll.refresh_from_db()
        self.assertEqual(roll.publication_id,original.pk)
        self.assertIsNone(current())
