"""Synthetic-only persistent staff identity lifecycle.

No login or permission changes. Only the reserved fixture issuer/subject
namespace is accepted. Revocation is permanent in this prototype.
"""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import ExternalStaffBinding
from .security_service import audit, eligible_account, lock_administrator

FIXTURE_ISSUER = "https://identity.example.invalid"


def _require_staging():
    if settings.ROLLFLOW_SCHOOL_MODE or settings.ROLLFLOW_LIVE_TIMETABLE:
        raise PermissionDenied("Synthetic identity rehearsal only.")


def _lock_actor_and_target(actor, target_id):
    if not actor.is_authenticated or not lock_administrator(actor):
        raise PermissionDenied("Authorised administrator required.")
    target = get_user_model().objects.select_for_update(no_key=True).get(pk=target_id)
    if actor.pk == target.pk:
        raise PermissionDenied("Independent administrator required.")
    return target


@transaction.atomic
def approve_binding(actor, target_id, issuer, subject):
    _require_staging()
    if (issuer != FIXTURE_ISSUER or not isinstance(subject, str)
            or not subject.startswith("fictional-") or not 10 < len(subject) <= 255
            or not subject.isascii() or not all(c.isalnum() or c in "-_" for c in subject)):
        raise ValidationError("Use synthetic identity fixtures only.")
    target = _lock_actor_and_target(actor, target_id)
    if not eligible_account(target):
        raise ValidationError("Account is not eligible.")
    try:
        with transaction.atomic():
            binding = ExternalStaffBinding.objects.create(
                user=target, issuer=issuer, subject=subject, approved_by=actor)
    except IntegrityError:
        raise ValidationError("Identity or account already has a binding.") from None
    audit(actor, "external_binding_approved", target, after={"binding": binding.pk})
    return binding


@transaction.atomic
def revoke_binding(actor, target_id):
    _require_staging()
    target = _lock_actor_and_target(actor, target_id)
    binding = ExternalStaffBinding.objects.select_for_update().filter(user=target).first()
    if binding is None or binding.revoked_at is not None:
        raise ValidationError("No current identity binding.")
    binding.revoked_at = timezone.now()
    binding.revoked_by = actor
    binding.save(update_fields=["revoked_at", "revoked_by"])
    audit(actor, "external_binding_revoked", target, before={"binding": binding.pk},
          after={"revoked": True})
    return binding


def current_candidate(policy, evidence, *, now):
    """Read current fixture binding and local eligibility; never create a session."""
    _require_staging()
    from rollflow.identity_policy import IdentityKey, ReviewedBinding, VerifiedEvidence, resolve_candidate
    if not isinstance(evidence, VerifiedEvidence) or not isinstance(evidence.key, IdentityKey):
        return None
    if evidence.key.issuer != FIXTURE_ISSUER or not isinstance(evidence.key.subject, str):
        return None
    binding = ExternalStaffBinding.objects.select_related("user").filter(
        issuer=evidence.key.issuer, subject=evidence.key.subject).first()
    if binding is None or binding.issuer != evidence.key.issuer or binding.subject != evidence.key.subject:
        return None
    return resolve_candidate(policy, evidence, [ReviewedBinding(
        IdentityKey(binding.issuer, binding.subject), binding.user_id, True,
        eligible_account(binding.user), binding.revoked_at is not None)], now=now)
