"""Synthetic staging batch onboarding; never enable school mode."""
import re
import secrets

from django.conf import settings
from django.contrib.auth.models import User
from django.core import signing
from django.db import transaction, IntegrityError
from django.http import HttpResponseForbidden
from django.shortcuts import render, redirect
from django.contrib import messages
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods
from .models import StaffProfile, PendingTeacherSetup
from .staff_views import administrator, revoke_sessions, log
from .security_service import lock_administrator, audit, account_state

SALT = "rollflow.bulk-onboarding.v1"
MAX_BATCH = 100


def enabled():
    return (settings.ROLLFLOW_PROTECTED_WORKSPACE and not settings.ROLLFLOW_SCHOOL_MODE
            and not settings.ROLLFLOW_LIVE_TIMETABLE)


def demo_account(user, profile):
    return bool(profile and re.fullmatch(r"DEMO-[A-Z0-9-]{1,30}", profile.staff_id or "")
                and user.username == "oneschool-" + profile.staff_id.lower()
                and user.first_name == "Fictional")


def eligible(user, profile, pending):
    return bool(profile and profile.staff_id and (profile.timetable_link_verified or user.username == 'oneschool-' + profile.staff_id.lower())
                and user.first_name.strip() and user.last_name.strip()
                and not user.is_active and not user.is_staff and not user.is_superuser
                and not user.has_usable_password() and user.pk not in pending
                and not user.user_permissions.exists())


def snapshot(user, profile):
    # Signed review binds the exact identity and password state, without exposing
    # password hashes or any actual passwords in the review token.
    from django.utils.crypto import salted_hmac
    stamp = salted_hmac(SALT, user.password, algorithm="sha256").hexdigest()
    return [user.pk, user.username, user.first_name, user.last_name, profile.staff_id, profile.timetable_link_verified, stamp]


@administrator
@csrf_protect
@require_http_methods(["GET", "POST"])
def onboard(request):
    if not enabled():
        return HttpResponseForbidden("Synthetic staging only.")
    if request.method == "GET":
        pending = set(PendingTeacherSetup.objects.filter(activated_at__isnull=True).values_list("user_id", flat=True))
        inactive = list(User.objects.filter(is_active=False, is_staff=False, is_superuser=False)
                        .select_related("staff_profile").order_by("last_name", "first_name", "pk"))
        ready = [(u, u.staff_profile) for u in inactive
                 if eligible(u, getattr(u, "staff_profile", None), pending)]
        batch = ready[:MAX_BATCH]
        review = signing.dumps({"actor": request.user.pk,
                                "rows": [snapshot(u, p) for u, p in batch]}, salt=SALT)
        return render(request, "bulk_onboarding.html", {"rows": batch,
            "ready_count": len(ready), "blocked_count": len(inactive)-len(ready),
            "review": review, "max_batch": MAX_BATCH})
    try:
        if request.POST.get("confirm") != "yes":
            raise ValueError("Confirm the reviewed fictional staff identities.")
        action = request.POST.get("action")
        if action not in ("selected", "all"):
            raise ValueError("Choose a bulk action.")
        mode = request.POST.get("mode")
        if mode not in ("unique", "demo"):
            raise ValueError("Choose temporary password mode.")
        reviewed = signing.loads(request.POST.get("review", ""), salt=SALT, max_age=900)
        if reviewed["actor"] != request.user.pk:
            raise ValueError("Review expired. Reload the page.")
        allowed = {r[0]: r for r in reviewed["rows"]}
        ids = set(allowed) if action == "all" else {int(v) for v in request.POST.getlist("staff")}
        if not ids or len(ids) > MAX_BATCH or not ids <= set(allowed):
            raise ValueError("Select accounts from this review.")
        with transaction.atomic():
            if not lock_administrator(request.user):
                return HttpResponseForbidden("Administrator access revoked.")
            users = list(User.objects.select_for_update(no_key=True).filter(pk__in=ids).order_by("pk"))
            profiles = {p.user_id: p for p in StaffProfile.objects.select_for_update()
                        .filter(user_id__in=ids).order_by("pk")}
            pending = set(PendingTeacherSetup.objects.filter(user_id__in=ids,
                          activated_at__isnull=True).values_list("user_id", flat=True))
            if len(users) != len(ids):
                raise ValueError("Accounts changed. Review again.")
            for u in users:
                p = profiles.get(u.pk)
                if (not eligible(u, p, pending) or snapshot(u, p) != allowed[u.pk]
                        or StaffProfile.objects.filter(staff_id__iexact=p.staff_id).count() != 1):
                    raise ValueError("An identity or account changed. Nothing activated.")
                if mode == "demo" and not demo_account(u, p):
                    raise ValueError("Shared demo passwords are only for explicitly fictional DEMO- identities.")
                if mode == "demo" and (u.groups.exclude(name="Teacher").exists()
                        or u.school_access_grants.exists()):
                    raise ValueError("Shared demo passwords cannot be assigned to privileged accounts.")
            if any(not profiles[u.pk].timetable_link_verified for u in users) and request.POST.get("verify_ids") != "yes":
                raise ValueError("Explicit batch staff-ID verification is required for unverified identities.")
            shared = "Demo-" + secrets.token_urlsafe(15) if mode == "demo" else None
            credentials = []
            for u in users:
                p = profiles[u.pk]
                before = account_state(u)
                password = shared or ("Start-" + secrets.token_urlsafe(18))
                u.set_password(password)
                u.is_active = True
                u.save(update_fields=["password", "is_active"])
                p.must_change_password = True
                if not p.timetable_link_verified:
                    p.timetable_link_verified = True
                    audit(request.user, "bulk_staff_id_verified", u, before={"identity_verified": False}, after={"identity_verified": True})
                    log(request, "staff_link_verified", u)
                p.save(update_fields=["must_change_password", "timetable_link_verified"])
                revoke_sessions(u)
                audit(request.user, "bulk_temporary_activation", u, before=before,
                      after={**account_state(u), "must_change_password": True})
                log(request, "account_activated", u)
                credentials.append((u.username, password))
        # Render secrets once. Never persist plaintext in messages, session or audit.
        return render(request, "bulk_onboarding_result.html", {"credentials": credentials,
                       "shared": bool(shared)})
    except (ValueError, KeyError, TypeError, signing.BadSignature, IntegrityError) as exc:
        messages.error(request, str(exc) if isinstance(exc, ValueError)
                       else "Review expired or account changed. Nothing activated.")
        return redirect("bulk-onboarding")
