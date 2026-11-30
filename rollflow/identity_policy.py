"""Offline identity-binding policy prototype; not a token verifier or login backend.

Inputs must originate from a future independently reviewed provider adapter.
Never construct evidence from browser input, headers, or an unverified JWT.
No Django session, account creation, privileges or production access is granted.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone


@dataclass(frozen=True)
class IdentityKey:
    issuer: str
    subject: str


@dataclass(frozen=True)
class IdentityPolicy:
    issuer: str
    audience: str
    mfa_context: str
    max_evidence_age: timedelta = timedelta(minutes=5)


@dataclass(frozen=True)
class VerifiedEvidence:
    # Adapter must validate signature, issuer, audience, expiry, nonce, state,
    # PKCE and provider-specific MFA semantics before constructing this object.
    key: IdentityKey
    audience: str
    auth_context: str
    checked_at: datetime
    expires_at: datetime


@dataclass(frozen=True)
class ReviewedBinding:
    key: IdentityKey
    local_account_id: int
    approved: bool
    active: bool
    revoked: bool


def resolve_candidate(policy, evidence, bindings, *, now):
    """Return a candidate account ID or None; never an authentication decision.

    A future integration must retrieve current bindings and eligibility from
    authoritative storage, check provider revocation and use transaction-safe
    account lifecycle controls. Email/name/OneSchool codes are not identity keys.
    """
    if not isinstance(policy, IdentityPolicy) or not isinstance(evidence, VerifiedEvidence):
        return None
    if not isinstance(evidence.key, IdentityKey):
        return None
    if not all(isinstance(x, str) and x and x == x.strip() for x in (
        policy.issuer, policy.audience, policy.mfa_context, evidence.key.subject,
    )):
        return None
    if not policy.issuer.startswith("https://"):
        return None
    if (evidence.key.issuer != policy.issuer or evidence.audience != policy.audience
            or evidence.auth_context != policy.mfa_context):
        return None
    dates = (now, evidence.checked_at, evidence.expires_at)
    if not all(isinstance(x, datetime) and x.utcoffset() is not None for x in dates):
        return None
    age = policy.max_evidence_age
    if not isinstance(age, timedelta) or not timedelta(0) < age <= timedelta(minutes=5):
        return None
    if not evidence.checked_at <= now < evidence.expires_at or now - evidence.checked_at > age:
        return None
    bindings = tuple(bindings)
    if not all(isinstance(b, ReviewedBinding) for b in bindings):
        return None
    matches = [b for b in bindings if b.key == evidence.key]
    if len(matches) != 1:
        return None
    binding = matches[0]
    if (type(binding.local_account_id) is not int or binding.local_account_id <= 0
            or binding.approved is not True or binding.active is not True
            or binding.revoked is not False):
        return None
    # Reject multiple external identities assigned to the same account,
    # including revoked historical mappings until a reviewed migration exists.
    if sum(b.local_account_id == binding.local_account_id for b in bindings) != 1:
        return None
    return binding.local_account_id
