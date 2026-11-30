"""Isolated synthetic OIDC ID-token verification experiment, not a login backend.

No network or token exchange. The caller must supply a server-generated nonce
and a pinned fixture RSA public key. No real provider or credential is accepted.
PyJWT is an isolated qualification dependency, not a production runtime change.
"""
from datetime import datetime, timedelta, timezone
import hmac

from .identity_policy import IdentityKey, IdentityPolicy, VerifiedEvidence

FIXTURE_ISSUER = "https://identity.example.invalid"


def verify_fixture_token(token, public_key, policy, expected_nonce):
    import jwt
    from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicKey

    if (not isinstance(policy, IdentityPolicy) or policy.issuer != FIXTURE_ISSUER
            or not isinstance(policy.audience, str) or not policy.audience.startswith("fictional-")
            or not isinstance(policy.mfa_context, str) or not policy.mfa_context.startswith("fictional-")
            or not isinstance(public_key, RSAPublicKey) or public_key.key_size < 2048
            or not isinstance(token, str) or not 0 < len(token) <= 16384
            or not isinstance(expected_nonce, str) or not expected_nonce.isascii()
            or not 32 <= len(expected_nonce) <= 256):
        return None
    try:
        claims = jwt.decode(token, public_key, algorithms=["RS256"],
                            issuer=policy.issuer, audience=policy.audience,
                            options={"require": ["iss", "sub", "aud", "exp", "iat",
                                                  "auth_time", "nonce", "acr"],
                                     "strict_aud": True})
        now = datetime.now(timezone.utc)
        if any(type(claims[k]) is not int for k in ("exp", "iat", "auth_time")):
            return None
        if "nbf" in claims and type(claims["nbf"]) is not int:
            return None
        nonce = claims["nonce"]
        subject = claims["sub"]
        if (not isinstance(nonce, str) or not nonce.isascii()
                or not hmac.compare_digest(nonce, expected_nonce)
                or not isinstance(subject, str) or not subject.startswith("fictional-")
                or not subject.isascii() or not 10 < len(subject) <= 255
                or not all(c.isalnum() or c in "-_" for c in subject)
                or claims["acr"] != policy.mfa_context
                or ("azp" in claims and claims["azp"] != policy.audience)):
            return None
        auth = datetime.fromtimestamp(claims["auth_time"], timezone.utc)
        issued = datetime.fromtimestamp(claims["iat"], timezone.utc)
        expires = datetime.fromtimestamp(claims["exp"], timezone.utc)
        age = policy.max_evidence_age
        if not isinstance(age, timedelta) or not timedelta(0) < age <= timedelta(minutes=5):
            return None
        if not auth <= issued <= now < expires or now - auth > age:
            return None
        deadline = min(expires, auth + age)
        if now >= deadline:
            return None
        return VerifiedEvidence(IdentityKey(policy.issuer, subject), policy.audience,
                                policy.mfa_context, now, deadline)
    except (jwt.PyJWTError, ValueError, TypeError, OverflowError, OSError):
        return None
