"""Guided, resumable school setup. Existing guarded import/publish endpoints remain authoritative."""
import hashlib
from django import forms
from django.db import transaction
from django.utils import timezone
from django.http import HttpResponseBadRequest, HttpResponseForbidden
from django.shortcuts import render, redirect
from django.urls import reverse
from django.views.decorators.http import require_http_methods
from .staff_views import administrator
from .security_service import lock_administrator
from .models import OneSchoolArchiveBatch, SecurityEvent, ImportedTimetable, SchoolSetupProfile
from .dated_school import published_version, build_dated_candidate
from .connected_school import current
from .data_reconciliation import source_issues, diagnostics, compare_publications

WIZARD_REVISION = 'P1.2-R1'


class SchoolProfileForm(forms.Form):
    school_name = forms.CharField(max_length=120, label="Fictional school name")
    academic_year = forms.IntegerField(min_value=1900, max_value=2099)
    period_label = forms.CharField(max_length=80, required=False, label="Term or semester (optional)")


def source_step(kind):
    batch = OneSchoolArchiveBatch.objects.filter(kind=kind).order_by("-created_at", "-pk").first()
    if batch and batch.source_purged_at:
        return False, "Original purged — upload a replacement", reverse("oneschool-documents") + "?kind=" + kind
    if batch and batch.status == "applied":
        return True, "Applied source reviewed", reverse("oneschool-documents-review", args=[batch.pk])
    if batch:
        return False, "Uploaded — review and apply this report", reverse("oneschool-documents-review", args=[batch.pk])
    return False, "No current report uploaded", reverse("oneschool-documents") + "?kind=" + kind


def reviewed(event, subject):
    return bool(subject and SecurityEvent.objects.filter(event=event, subject=subject).exists())


def setup_state():
    profile = SchoolSetupProfile.objects.filter(pk=1).first()
    version = published_version()
    pub = current()
    draft = ImportedTimetable.objects.filter(status="draft").order_by("-created_at", "-pk").first()
    pending_draft = draft if draft and (not version or not version.published_at or draft.created_at > version.published_at) else None
    candidate = None
    digest = ""
    error = ""
    exclusion_review = {}
    try:
        _, candidate, digest = build_dated_candidate(version, exclusion_review)
    except (ValueError, OSError) as exc:
        error = str(exc)
    stats = candidate["stats"] if candidate else {}
    warnings = diagnostics(candidate) if candidate else {}
    sources_ok = all(source_step(k)[0] for k in ("students", "class_members"))
    periods_ok = reviewed("setup_period_review", version.digest if version else "")
    validated = bool(candidate and sources_ok and stats.get("rosters_ready") and stats.get("memberships", 0) > 0 and not stats.get("skipped_pairs") and not warnings.get("duplicate_lesson_keys"))
    validation_reviewed = validated and reviewed("setup_validation_review", digest)
    mapped = bool(stats.get("staff") and stats.get("verified_mappings") == stats.get("staff") and not stats.get("unassigned_slots"))
    fresh = bool(pub and digest and pub.digest == digest and not source_issues(pub) and not pending_draft and sources_ok)
    ready = bool(profile and periods_ok and validation_reviewed and mapped and fresh)
    rehearsal_subject = hashlib.sha256((digest + profile.updated_at.isoformat()).encode()).hexdigest() if digest and profile else ""
    return dict(exclusion_review=exclusion_review, candidate=candidate, profile=profile, rehearsal_subject=rehearsal_subject, version=version, pending_draft=pending_draft, pub=pub, stats=stats, warnings=warnings, digest=digest, error=error,
                periods_ok=periods_ok, validated=validated, validation_reviewed=validation_reviewed,
                mapped=mapped, fresh=fresh, ready=ready)


@administrator
@require_http_methods(["GET", "POST"])
def wizard(request):
    state = setup_state()
    version = state["version"]
    digest = state["digest"]
    profile = state["profile"]
    initial = dict(school_name=profile.school_name, academic_year=profile.academic_year,
                   period_label=profile.period_label) if profile else {"academic_year": timezone.localdate().year}
    action = request.POST.get("action") if request.method == "POST" else ""
    profile_form = SchoolProfileForm(request.POST if action == "profile" else None, initial=initial)
    if action == "profile" and profile_form.is_valid():
        if request.POST.get("confirm") != "yes":
            return HttpResponseBadRequest("Confirm fictional setup metadata.")
        with transaction.atomic():
            if not lock_administrator(request.user):
                return HttpResponseForbidden("Administrator access revoked.")
            SchoolSetupProfile.objects.update_or_create(pk=1, defaults=profile_form.cleaned_data)
            SecurityEvent.objects.create(actor=request.user, event="setup_profile_saved", subject="school-setup-profile")
        return redirect("school-setup-wizard")
    if request.method == "POST" and action == "absent_students":
        witness = state["exclusion_review"]
        if not witness.get("digest") or request.POST.get("digest") != witness["digest"] or request.POST.get("confirm") != "yes":
            return HttpResponseBadRequest("Review and confirm the exact absent-student pairs.")
        with transaction.atomic():
            if not lock_administrator(request.user):
                return HttpResponseForbidden("Administrator access revoked.")
            list(ImportedTimetable.objects.select_for_update().order_by("pk"))
            list(OneSchoolArchiveBatch.objects.select_for_update().order_by("pk"))
            latest = setup_state()["exclusion_review"]
            if latest.get("digest") != witness["digest"]:
                return HttpResponseBadRequest("Sources changed; review again.")
            SecurityEvent.objects.create(actor=request.user, event="setup_absent_student_review", subject=witness["digest"])
        return redirect(reverse("school-setup-wizard")+"?step=7")
    if request.method == "POST" and action != "profile":
        choices = {
            "periods": ("setup_period_review", version.digest if version else "", bool(version)),
            "validation": ("setup_validation_review", digest, state["validated"]),
            "rehearsal": ("setup_rehearsal_review", state["rehearsal_subject"], state["ready"]),
        }
        if action not in choices:
            return HttpResponseBadRequest("Unknown review action.")
        event, subject, allowed = choices[action]
        if not allowed or not subject or request.POST.get("digest") != subject or request.POST.get("confirm") != "yes":
            return HttpResponseBadRequest("Review the current source and confirm the exact step.")
        with transaction.atomic():
            if not lock_administrator(request.user):
                return HttpResponseForbidden("Administrator access revoked.")
            latest = setup_state()
            latest_version = latest["version"]
            expected = latest_version.digest if action == "periods" and latest_version else latest["rehearsal_subject"] if action == "rehearsal" else latest["digest"]
            permitted = bool(latest_version) if action == "periods" else latest["validated"] if action == "validation" else latest["ready"]
            if subject != expected or not permitted:
                return HttpResponseBadRequest("Source changed. Reload and review.")
            SecurityEvent.objects.create(actor=request.user, event=event, subject=subject)
        return redirect("school-setup-wizard")
    return render_setup(request, state, profile_form, action=action)


def inline_upload_error(request, step, **overrides):
    return render_setup(request, setup_state(), selected_step=step, **overrides)


def render_setup(request, state, profile_form=None, action="", selected_step=None, document_form=None, timetable_form=None):
    from .oneschool_document_views import SourceForm, review_context
    from .oneschool_views import ImportForm
    profile, version, digest = state["profile"], state["version"], state["digest"]
    if profile_form is None:
        initial = dict(school_name=profile.school_name, academic_year=profile.academic_year,
                       period_label=profile.period_label) if profile else {"academic_year": timezone.localdate().year}
        profile_form = SchoolProfileForm(initial=initial)
    students = source_step("students")
    staff = source_step("staff_pdf")
    memberships = source_step("class_members")
    draft = state["pending_draft"]
    csv_url = reverse("oneschool-review", args=[draft.pk]) if draft else reverse("oneschool-centre")
    stats = state["stats"]
    rehearsal = state["ready"] and reviewed("setup_rehearsal_review", state["rehearsal_subject"])
    def step(title, detail, done, status, url="", label="Open step", action="", subject="", optional=False, confirm=""):
        return dict(title=title, detail=detail, done=done, status=status, url=url, label=label,
                    action=action, subject=subject, optional=optional, confirm=confirm)
    steps = [
        step("School information", "Set the local fictional school name, academic year and term or semester. These labels do not replace authoritative imported dates. School mode and real records remain blocked.", bool(profile), "School information saved" if profile else "Enter school information", reverse("admin-pilot-readiness"), "View staging requirements"),
        step("Import student directory", "Upload SM110 Excel, review validation and explicitly apply the student directory.", *students, label="Import or review SM110"),
        step("Advanced optional imports", "Optional whole-staff timetable PDF or advanced weekly reports are not required for the three-file dated setup.", *staff, label="Import or review staff PDF", optional=True),
        step("Import school timetable", "Upload the complete dated OneSchool timetable CSV, validate the date coverage and publish the source version.", bool(version and not draft), "Draft requires publication" if draft else "Published source available" if version else "Upload required", csv_url if draft or not version else reverse("oneschool-review", args=[version.pk]), "Review timetable"),
        step("Import class memberships", "Upload ExportStudentClass CSV after the student directory and published timetable. Review unmatched IDs and apply class links.", *memberships, label="Import or review class links"),
        step("Review school periods and dates", "Check dated bell times and periods in the imported source. Confirm that the intended date range is covered; no extra lessons are inferred.", state["periods_ok"], "Reviewed for this source" if state["periods_ok"] else "Review required", reverse("oneschool-review", args=[version.pk]) if version else csv_url, "Review dates and times", "periods" if version and not state["periods_ok"] else "", version.digest if version else "", confirm="I checked the dates, period labels and bell times for this source."),
        step("Validate and connect data", "Review source coverage, unmatched class links, overlaps, empty rosters and duplicate lesson keys. Review absent-directory exclusions separately; resolve other skipped links and duplicate lesson keys before confirming.", state["validation_reviewed"], "Reviewed exact candidate" if state["validation_reviewed"] else "Review warnings" if state["validated"] else "Missing sources or blocking validation issues", reverse("school-data-overview"), "Inspect validation", "validation" if state["validated"] and not state["validation_reviewed"] else "", digest, confirm="I reviewed all validation counts, overlaps and empty rosters for this candidate."),
        step("Configure staff accounts", "Prepare disabled accounts if needed, then verify each staff ID, set individual passwords and explicitly grant teaching access. Do not match by name alone.", state["mapped"], f"{stats.get('verified_mappings', 0)} of {stats.get('staff', 0)} timetable staff verified", reverse("connected-dated"), "Prepare missing accounts"),
        step("Review and publish connected school data", "Review and approve the current candidate. Existing attendance and source history are preserved; any source or binding change requires review again.", state["fresh"], "Current exact publication" if state["fresh"] else "Publication or republish required", reverse("connected-dated"), "Review and publish"),
        step("System readiness and backup", "Rehearse teacher and administrator access, class lists, daily schedule and attendance using fictional data. Stop the database and create a verified private snapshot with the Windows Database Manager.", rehearsal, "Rehearsal attested — not production approval" if rehearsal else "Rehearsal and backup confirmation required", reverse("admin-pilot-readiness"), "Open pilot readiness", "rehearsal" if state["ready"] and not rehearsal else "", state["rehearsal_subject"], confirm="I completed the fictional workflow rehearsal, verified restricted access and created a private snapshot."),
    ]
    for n, item in enumerate(steps, 1):
        item["number"] = n
    required = [s for s in steps if not s["optional"]]
    completed = sum(s["done"] for s in required)
    next_step = next((s for s in required if not s["done"]), steps[-1])
    try:
        selected = int(request.GET.get("step", next_step["number"]))
    except (ValueError, TypeError):
        selected = next_step["number"]
    selected = selected_step or (1 if action == "profile" else min(max(selected, 1), len(steps)))
    extra = {}
    kind = {2:"students", 3:"staff_pdf", 5:"class_members"}.get(selected)
    if kind:
        batch = OneSchoolArchiveBatch.objects.filter(kind=kind).order_by("-created_at", "-pk").first()
        extra.update(review_context(batch.pk) if batch else {})
        extra.update(document_form=document_form if document_form is not None else SourceForm(initial={"kind":kind}),
                     document_kind=kind, setup_inline=True)
    if selected in (4, 6):
        review_version = (state["pending_draft"] or version) if selected == 4 else version
        first = review_version.days.first() if review_version else None
        extra.update(timetable_form=timetable_form if timetable_form is not None else ImportForm(),
                     review_version=review_version, example_rows=first.allocations[:15] if first else [])
    if selected in (8, 9) and state["candidate"]:
        snapshot = state["candidate"]
        extra["publication_preview"] = dict(stats=stats, digest=digest,
            starts=snapshot["calendar"]["dates"][0], ends=snapshot["calendar"]["dates"][-1],
            changes=compare_publications(state["pub"], snapshot))
    return render(request, "school_setup_wizard.html", {**state, **extra, "revision":WIZARD_REVISION,
        "percent":round(100*completed/len(required)), "next_incomplete":next_step["number"], "steps":steps, "selected":steps[selected-1],
        "previous":selected-1 if selected>1 else None, "following":selected+1 if selected<len(steps) else None,
        "profile_form":profile_form, "completed":completed, "required_count":len(required), "all_done":completed==len(required)})
