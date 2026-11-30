"""Local-only simulated identity chooser; not an Active Directory adapter."""
from django.conf import settings
from django.contrib.auth import get_user_model, login
from django.http import HttpResponseForbidden
from django.shortcuts import render, redirect
from django.urls import path
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods
from accounts.models import StaffProfile, SecurityEvent
from accounts.security_service import eligible_account
from accounts.views import portal_allowed
from .urls import urlpatterns as normal_patterns

CHOICES = {
    "teacher": ("browser_teacher", "BROWSER001", "Fictional teacher — class 7"),
    "other": ("browser_other", "BROWSER002", "Fictional teacher — class 8"),
    "leader": ("browser_principal", "BROWSER_PRINCIPAL", "Fictional principal"),
}


def enabled(request):
    return (getattr(settings, "ROLLFLOW_PC_LAB", False) and settings.DEBUG
            and not settings.ROLLFLOW_SCHOOL_MODE and not settings.ROLLFLOW_LIVE_TIMETABLE
            and settings.DATABASES["default"]["ENGINE"] == "django.db.backends.sqlite3"
            and request.META.get("REMOTE_ADDR") == "127.0.0.1"
            and request.get_host().split(":")[0] == "127.0.0.1"
            and not any(k in request.META for k in ("HTTP_FORWARDED", "HTTP_X_FORWARDED_FOR",
                         "HTTP_X_FORWARDED_HOST", "HTTP_X_REAL_IP", "HTTP_REMOTE_USER")))


class LocalLabOnly:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not enabled(request):
            return HttpResponseForbidden("Local fictional PC lab only.")
        return self.get_response(request)


@never_cache
@csrf_protect
@require_http_methods(["GET", "POST"])
def choose(request):
    if not enabled(request):
        return HttpResponseForbidden("Local fictional PC lab only.")
    if request.method == "GET":
        if request.user.is_authenticated:
            return redirect("live-home")
        return render(request, "pc_lab_login.html", {"choices": CHOICES})
    choice = CHOICES.get(request.POST.get("identity", ""))
    if choice is None or request.user.is_authenticated:
        return HttpResponseForbidden("Select an assigned fictional identity after signing out.")
    username, staff_id, _ = choice
    user = get_user_model().objects.filter(username=username, is_staff=False,
                                           is_superuser=False).first()
    if (not user or not eligible_account(user) or not portal_allowed(user, "unified")
            or not StaffProfile.objects.filter(user=user, staff_id=staff_id).exists()):
        return HttpResponseForbidden("Fictional identity is not mapped or enabled.")
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    SecurityEvent.objects.create(actor=user, event="fictional_pc_login", subject="simulated")
    return redirect("live-home")


urlpatterns = [
    path("", choose, name="pc-lab-login"),
    path("login/", choose),
] + normal_patterns
