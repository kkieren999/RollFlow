"""Synthetic identity policy tests; no real IdP or account data."""
import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone

from rollflow.identity_policy import (
    IdentityKey, IdentityPolicy, VerifiedEvidence, ReviewedBinding, resolve_candidate,
)
from rollflow.release_policy import assert_school_release


class IdentityPolicyTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 1, 1, tzinfo=timezone.utc)
        self.key = IdentityKey("https://identity.example.invalid", "fictional-subject")
        self.policy = IdentityPolicy(self.key.issuer, "fictional-client", "fictional-mfa")
        self.evidence = VerifiedEvidence(
            self.key, self.policy.audience, self.policy.mfa_context,
            self.now - timedelta(minutes=1), self.now + timedelta(minutes=4))
        self.binding = ReviewedBinding(self.key, 42, True, True, False)

    def resolve(self, evidence=None, bindings=None, policy=None):
        return resolve_candidate(
            policy or self.policy, evidence or self.evidence,
            [self.binding] if bindings is None else bindings, now=self.now)

    def test_exact_binding_only_and_no_launch(self):
        self.assertEqual(self.resolve(), 42)
        with self.assertRaises(RuntimeError):
            assert_school_release()

    def test_wrong_provider_subject_audience_or_mfa(self):
        for evidence in (
            replace(self.evidence, key=replace(self.key, issuer="https://other.example.invalid")),
            replace(self.evidence, key=replace(self.key, subject="Fictional-subject")),
            replace(self.evidence, audience="other-client"),
            replace(self.evidence, auth_context="password-only"),
            replace(self.evidence, auth_context=""),
        ):
            with self.subTest(evidence=evidence):
                self.assertIsNone(self.resolve(evidence=evidence))

    def test_expired_future_stale_or_naive_evidence(self):
        for evidence in (
            replace(self.evidence, expires_at=self.now),
            replace(self.evidence, checked_at=self.now + timedelta(seconds=1)),
            replace(self.evidence, checked_at=self.now - timedelta(minutes=6)),
            replace(self.evidence, checked_at=self.now.replace(tzinfo=None)),
        ):
            self.assertIsNone(self.resolve(evidence=evidence))
        self.assertIsNone(self.resolve(policy=replace(self.policy, max_evidence_age=timedelta(hours=1))))

    def test_unapproved_revoked_inactive_or_ambiguous_binding(self):
        for binding in (
            replace(self.binding, approved=False),
            replace(self.binding, active=False),
            replace(self.binding, revoked=True),
            replace(self.binding, local_account_id=True),
            replace(self.binding, local_account_id=0),
        ):
            self.assertIsNone(self.resolve(bindings=[binding]))
        self.assertIsNone(self.resolve(bindings=[]))
        self.assertIsNone(self.resolve(bindings=[self.binding, replace(self.binding, local_account_id=43)]))
        other = replace(self.binding, key=replace(self.key, subject="another-fictional-subject"))
        self.assertIsNone(self.resolve(bindings=[self.binding, other]))

    def test_raw_claims_are_not_evidence(self):
        self.assertIsNone(resolve_candidate(self.policy, {"sub": self.key.subject},
                                           [self.binding], now=self.now))
        self.assertIsNone(self.resolve(bindings=[{"subject": self.key.subject}]))


if __name__ == "__main__":
    unittest.main()
