"""First-password setup for inactive synthetic staff accounts.

An administrator delivers a short-lived code privately after checking the
recipient. Redemption sets a password only; it never activates or signs in
the account or grants a role. No email, external service or token in URLs.
"""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import signing
from django.db import transaction
from django.http import HttpResponseForbidden
from django.shortcuts import render
from django.utils.crypto import salted_hmac, constant_time_compare
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods

from .models import StaffProfile
from .security_service import audit, lock_administrator
from .staff_forms import ResetPasswordForm
from .staff_views import administrator
from .views import consume_attempt, limit_key

SALT = "rollflow.staff.first-password.v1"
MAX_AGE = 15 * 60


def _enabled():
    return (settings.ROLLFLOW_PROTECTED_WORKSPACE and not settings.ROLLFLOW_SCHOOL_MODE
            and not settings.ROLLFLOW_LIVE_TIMETABLE)


def _eligible(user):
    return (user is not None and not user.is_active and not user.is_staff
            and not user.is_superuser and not user.has_usable_password()
            and StaffProfile.objects.filter(user=user).exists())


def _stamp(user):
    return salted_hmac(SALT, str(user.pk) + ":" + user.password,
                       algorithm="sha256").hexdigest()


@administrator
@csrf_protect
@require_http_methods(["GET", "POST"])
def issue(request, pk):
    if not _enabled():
        return HttpResponseForbidden("Synthetic rehearsal only.")
    if request.method == "GET":
        return render(request, "password_enrollment_issue.html", {"pk": pk})
    with transaction.atomic():
        if not lock_administrator(request.user):
            return HttpResponseForbidden("Administrator access required.")
        user = get_user_model().objects.select_for_update(no_key=True).filter(pk=pk).first()
        if not _eligible(user) or user.pk == request.user.pk:
            return render(request, "password_enrollment_issue.html",
                          {"error": "Account is not eligible for initial password setup."}, status=400)
        code = signing.dumps({"id": user.pk, "stamp": _stamp(user)}, salt=SALT)
        audit(request.user, "initial_password_code_issued", user)
    return render(request, "password_enrollment_issue.html", {"code": code})


@never_cache
@csrf_protect
@require_http_methods(["GET", "POST"])
def redeem(request):
    if not _enabled():
        return HttpResponseForbidden("Synthetic rehearsal only.")
    if request.user.is_authenticated:
        return HttpResponseForbidden("Sign out before setting a first password.")
    if request.method == "GET":
        return render(request, "password_enrollment.html")
    if not consume_attempt(limit_key(request, "__initial_password__")):
        return render(request, "password_enrollment.html",
                      {"error": "Too many attempts. Try again in 15 minutes."}, status=429)
    code = request.POST.get("code", "")
    try:
        if not 1 <= len(code) <= 512:
            raise signing.BadSignature("Invalid")
        data = signing.loads(code, salt=SALT, max_age=MAX_AGE)
        if not isinstance(data, dict) or type(data.get("id")) is not int or not isinstance(data.get("stamp"), str):
            raise signing.BadSignature("Invalid")
    except (signing.BadSignature, ValueError, TypeError):
        return _invalid(request)
    with transaction.atomic():
        user = get_user_model().objects.select_for_update(no_key=True).filter(pk=data["id"]).first()
        if not _eligible(user) or not constant_time_compare(data["stamp"], _stamp(user)):
            return _invalid(request)
        form = ResetPasswordForm(request.POST, target=user)
        if not form.is_valid():
            return render(request, "password_enrollment.html", {"form": form}, status=400)
        user.set_password(form.cleaned_data["password"])
        user.save(update_fields=["password"])
        audit(user, "initial_password_set", user)
    return render(request, "password_enrollment.html", {"done": True})


def _invalid(request):
    return render(request, "password_enrollment.html",
                  {"error": "Code is invalid, expired or already used. Contact your administrator."}, status=400)
