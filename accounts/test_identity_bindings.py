from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.identity_binding_service import (
    FIXTURE_ISSUER, approve_binding, revoke_binding, current_candidate,
)
from accounts.models import AccessAudit, ExternalStaffBinding
from rollflow.identity_policy import IdentityKey, IdentityPolicy, VerifiedEvidence


@override_settings(ROLLFLOW_SCHOOL_MODE=False, ROLLFLOW_LIVE_TIMETABLE=False)
class ExternalBindingTests(TestCase):
    def setUp(self):
        users = get_user_model().objects
        self.admin = users.create_superuser(username="fictional-admin", password=None)
        self.staff = users.create_user(username="fictional-staff", password=None)
        self.other = users.create_user(username="fictional-other", password=None)
        self.subject = "fictional-staff-001"
        self.now = timezone.now()
        self.policy = IdentityPolicy(FIXTURE_ISSUER, "fictional-client", "fictional-mfa")
        self.evidence = VerifiedEvidence(
            IdentityKey(FIXTURE_ISSUER, self.subject), self.policy.audience,
            self.policy.mfa_context, self.now - timedelta(seconds=5),
            self.now + timedelta(minutes=1))

    def approve(self):
        return approve_binding(self.admin, self.staff.pk, FIXTURE_ISSUER, self.subject)

    def candidate(self):
        return current_candidate(self.policy, self.evidence, now=self.now)

    def test_persistent_binding_and_revocation(self):
        self.assertIsNone(self.candidate())
        binding = self.approve()
        self.assertEqual(self.candidate(), self.staff.pk)
        self.assertEqual(ExternalStaffBinding.objects.get(pk=binding.pk).user_id, self.staff.pk)
        revoke_binding(self.admin, self.staff.pk)
        self.assertIsNone(self.candidate())
        binding.refresh_from_db()
        self.assertIsNotNone(binding.revoked_at)
        self.assertEqual(binding.revoked_by_id, self.admin.pk)
        self.assertEqual(AccessAudit.objects.filter(target=self.staff).count(), 2)
        self.assertNotIn(self.subject, str(list(AccessAudit.objects.values("before", "after"))))
        with self.assertRaises(ValidationError):
            self.approve()
        with self.assertRaises(ValidationError):
            revoke_binding(self.admin, self.staff.pk)

    def test_unique_subject_and_unique_account(self):
        self.approve()
        with self.assertRaises(ValidationError):
            approve_binding(self.admin, self.other.pk, FIXTURE_ISSUER, self.subject)
        with self.assertRaises(ValidationError):
            approve_binding(self.admin, self.staff.pk, FIXTURE_ISSUER, "fictional-other-002")
        self.assertEqual(ExternalStaffBinding.objects.count(), 1)

    def test_administrator_and_fixture_requirements(self):
        with self.assertRaises(PermissionDenied):
            approve_binding(self.staff, self.other.pk, FIXTURE_ISSUER, self.subject)
        with self.assertRaises(PermissionDenied):
            approve_binding(self.admin, self.admin.pk, FIXTURE_ISSUER, self.subject)
        with self.assertRaises(ValidationError):
            approve_binding(self.admin, self.staff.pk, "https://real.example.invalid", self.subject)
        with self.assertRaises(ValidationError):
            approve_binding(self.admin, self.staff.pk, FIXTURE_ISSUER, "not-fixture")
        self.assertEqual(ExternalStaffBinding.objects.count(), 0)

    def test_local_account_deactivation_and_no_role_change(self):
        self.approve()
        self.staff.refresh_from_db()
        self.assertFalse(self.staff.is_superuser)
        self.assertFalse(self.staff.is_staff)
        self.assertFalse(self.staff.groups.exists())
        self.staff.is_active = False
        self.staff.save(update_fields=["is_active"])
        self.assertIsNone(self.candidate())

    @override_settings(ROLLFLOW_SCHOOL_MODE=True)
    def test_school_mode_refuses_service(self):
        with self.assertRaises(PermissionDenied):
            self.approve()
        with self.assertRaises(PermissionDenied):
            self.candidate()
