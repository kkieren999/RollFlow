from django.urls import include, path
from accounts.admin import admin_site
from accounts.master_views import master
from accounts.views import portal_login, teacher, sign_out, teacher_timetable
from accounts.teacher_week_views import week as teacher_week
from accounts.connected_views import roster as connected_roster
from accounts.school_access_views import workspace, manage_access

from accounts import live_views, security_views, movement_views, workforce_views, classroom_views, report_views

from accounts import ui_views, teacher_experience_views, leadership_views

from accounts import password_enrollment

urlpatterns = [
    path('account/first-password/', password_enrollment.redeem, name='initial-password'),
    path('manage/staff/<int:pk>/first-password/', password_enrollment.issue, name='initial-password-issue'),
    path('account/theme/', ui_views.theme, name='ui-theme'),
    path('live/leadership/', leadership_views.overview, name='leadership-overview'),
    path('live/reports/', report_views.reports, name='leadership-reports'),
    path('live/classroom/', classroom_views.classroom, name='classroom-tools'),
    path('live/support/', classroom_views.board, name='support-board'),
    path('live/support/<str:kind>/<int:pk>/change/', classroom_views.change, name='support-change'),
    path('live/workforce/', workforce_views.board, name='workforce-board'),
    path('live/workforce/mine/', workforce_views.mine, name='workforce-mine'),
    path('live/workforce/notices/<int:pk>/ack/', workforce_views.acknowledge, name='workforce-ack'),
    path('live/movements/', movement_views.board, name='movement-board'),
    path('live/movements/issue/', movement_views.issue, name='movement-issue'),
    path('live/movements/<int:pk>/', movement_views.detail, name='movement-detail'),
    path('live/movements/<int:pk>/day/', movement_views.student_day, name='movement-student-day'),
    path('live/movements/<int:pk>/change/', movement_views.change, name='movement-change'),
    path('manage/movement-destinations/', movement_views.destinations, name='movement-destinations'),
    path("manage/security/templates/", security_views.templates, name="security-templates"),
    path("manage/security/effective/<int:pk>/", security_views.effective, name="security-effective"),
    path("manage/security/history/", security_views.history, name="security-history"),
    path("account/password/", security_views.password, name="security-password"),
    path("live/", live_views.home, name="live-home"),
    path("live/day/", live_views.my_day, name="live-day"),
    path("live/teacher/master/", teacher_experience_views.schedule, {"mode":"master"}, name="teacher-personal-master"),
    path("live/teacher/classes/", teacher_experience_views.classes, name="teacher-class-finder"),
    path("live/teacher/classes/<str:code>/", teacher_experience_views.class_detail, name="teacher-class-detail"),
    path("live/teacher/students/", teacher_experience_views.students, name="teacher-student-search"),
    path("live/teacher/students/<int:pk>/", teacher_experience_views.student_detail, name="teacher-student-detail"),
    path("live/roll/", live_views.mark_roll, name="live-roll"),
    path("live/attendance/", live_views.monitor, name="live-monitor"),
    path("", portal_login, name="teacher-login"),
    path("login/", portal_login),
    path("admin-login/", portal_login, {"mode": "admin"}, name="admin-login"),
    path("teacher/master/", master, name="teacher-master"),
    path("teacher/timetable/", teacher_timetable, name="teacher-timetable"),
    path("teacher/week/", teacher_week, name="teacher-week"),
    path("teacher/", teacher, name="teacher"),
    path("teacher/roster/<str:code>/", connected_roster, name="connected-teacher-roster"),
    path("logout/", sign_out, name="logout"),
    path("workspace/", workspace, name="school-workspace"),
    path("workspace/<str:module>/", workspace, name="school-workspace-module"),
    path("manage/access/", manage_access, name="school-access-manage"),
    path("manage/", include("rollflow.management_urls")),
    path("admin/", admin_site.urls),
]
