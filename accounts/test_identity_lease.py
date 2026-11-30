from datetime import timedelta
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from django.core.exceptions import PermissionDenied
from accounts.identity_binding_service import FIXTURE_ISSUER, approve_binding, revoke_binding
from accounts.identity_lease import issue_fixture_lease, fixture_lease_current
from rollflow.identity_policy import IdentityKey, IdentityPolicy, VerifiedEvidence


@override_settings(ROLLFLOW_SCHOOL_MODE=False, ROLLFLOW_LIVE_TIMETABLE=False)
class IdentityLeaseTests(TestCase):
    def setUp(self):
        users = get_user_model().objects
        self.admin = users.create_superuser(username="fictional-admin", password=None)
        self.user = users.create_user(username="fictional-user", password=None)
        subject = "fictional-user-001"
        self.now = timezone.now()
        self.policy = IdentityPolicy(FIXTURE_ISSUER, "fictional-client", "fictional-mfa")
        self.evidence = VerifiedEvidence(IdentityKey(FIXTURE_ISSUER, subject),
            self.policy.audience, self.policy.mfa_context, self.now, self.now + timedelta(minutes=2))
        approve_binding(self.admin, self.user.pk, FIXTURE_ISSUER, subject)

    def lease(self):
        return issue_fixture_lease(self.policy, self.evidence, now=self.now)

    def current(self, lease):
        return fixture_lease_current(lease, user_id=self.user.pk, now=self.now)

    def test_current_and_expired_or_wrong_user(self):
        lease = self.lease()
        self.assertTrue(self.current(lease))
        self.assertFalse(fixture_lease_current(lease, user_id=self.admin.pk, now=self.now))
        self.assertFalse(fixture_lease_current(lease, user_id=self.user.pk, now=lease.expires_at))
        self.assertFalse(self.current({"binding_id": lease.binding_id}))

    def test_revoked_lease(self):
        lease = self.lease()
        revoke_binding(self.admin, self.user.pk)
        self.assertFalse(self.current(lease))
        self.assertIsNone(self.lease())

    def test_deactivated_account(self):
        lease = self.lease()
        self.user.is_active = False
        self.user.save(update_fields=["is_active"])
        self.assertFalse(self.current(lease))
        self.assertIsNone(self.lease())

    @override_settings(ROLLFLOW_SCHOOL_MODE=True)
    def test_no_school_mode(self):
        with self.assertRaises(PermissionDenied):
            self.lease()
