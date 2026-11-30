"""Short-lived synthetic identity lease; not a Django authentication session.

A future session integration must be server-side, bind to the actual authenticated
user and recheck provider revocation; no browser supplied lease is trusted.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta

from .identity_binding_service import _require_staging, current_candidate
from .models import ExternalStaffBinding
from .security_service import eligible_account


@dataclass(frozen=True)
class FixtureLease:
    binding_id: int
    user_id: int
    issued_at: datetime
    expires_at: datetime


def issue_fixture_lease(policy, evidence, *, now):
    _require_staging()
    user_id = current_candidate(policy, evidence, now=now)
    if user_id is None:
        return None
    binding = ExternalStaffBinding.objects.filter(
        user_id=user_id, issuer=evidence.key.issuer, subject=evidence.key.subject,
        revoked_at__isnull=True).first()
    if binding is None:
        return None
    expiry = min(evidence.expires_at, evidence.checked_at + policy.max_evidence_age,
                 now + timedelta(minutes=5))
    if expiry <= now:
        return None
    return FixtureLease(binding.pk, user_id, now, expiry)


def fixture_lease_current(lease, *, user_id, now):
    _require_staging()
    if (not isinstance(lease, FixtureLease) or type(user_id) is not int
            or type(lease.binding_id) is not int or type(lease.user_id) is not int
            or user_id != lease.user_id or not all(isinstance(x, datetime) and
                x.utcoffset() is not None for x in (now, lease.issued_at, lease.expires_at))):
        return False
    if not lease.issued_at <= now < lease.expires_at <= lease.issued_at + timedelta(minutes=5):
        return False
    from .identity_binding_service import FIXTURE_ISSUER
    binding = ExternalStaffBinding.objects.select_related("user").filter(
        pk=lease.binding_id, user_id=user_id, issuer=FIXTURE_ISSUER,
        revoked_at__isnull=True).first()
    return bool(binding and eligible_account(binding.user))
