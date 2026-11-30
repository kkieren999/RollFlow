import secrets
import unittest
from dataclasses import replace
from datetime import datetime, timezone

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from rollflow.fixture_oidc import verify_fixture_token, FIXTURE_ISSUER
from rollflow.identity_policy import IdentityPolicy


class FixtureOIDCTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.other = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    def setUp(self):
        self.policy = IdentityPolicy(FIXTURE_ISSUER, "fictional-client", "fictional-mfa")
        self.nonce = secrets.token_urlsafe(32)
        now = int(datetime.now(timezone.utc).timestamp())
        self.claims = {"iss": FIXTURE_ISSUER, "sub": "fictional-staff-001",
                       "aud": self.policy.audience, "acr": self.policy.mfa_context,
                       "nonce": self.nonce, "iat": now, "auth_time": now - 10, "exp": now + 120}

    def verify(self, changes=None, key=None, policy=None):
        token = jwt.encode({**self.claims, **(changes or {})}, key or self.key, algorithm="RS256")
        return verify_fixture_token(token, self.key.public_key(), policy or self.policy, self.nonce)

    def test_verified_fixture(self):
        evidence = self.verify()
        self.assertEqual(evidence.key.subject, self.claims["sub"])
        self.assertEqual(evidence.auth_context, self.policy.mfa_context)

    def test_signature_and_algorithm(self):
        self.assertIsNone(self.verify(key=self.other))
        token = jwt.encode(self.claims, key=None, algorithm="none")
        self.assertIsNone(verify_fixture_token(token, self.key.public_key(), self.policy, self.nonce))

    def test_bad_claims(self):
        for changes in ({"iss": "https://other.example.invalid"}, {"aud": "other"},
                        {"aud": [self.policy.audience]}, {"nonce": "wrong"},
                        {"acr": "password"}, {"auth_time": self.claims["iat"] - 301},
                        {"auth_time": True}, {"iat": self.claims["iat"] + 600},
                        {"exp": self.claims["iat"] - 1}, {"sub": "actual-user"},
                        {"azp": "other"}):
            with self.subTest(changes=changes):
                self.assertIsNone(self.verify(changes))

    def test_missing_claim_and_nonfixture_provider(self):
        claims = dict(self.claims)
        del claims["nonce"]
        token = jwt.encode(claims, self.key, algorithm="RS256")
        self.assertIsNone(verify_fixture_token(token, self.key.public_key(), self.policy, self.nonce))
        self.assertIsNone(self.verify(policy=replace(self.policy, issuer="https://real.example.invalid")))
