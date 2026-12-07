/*
 * Canonical RollFlow workspace registry.
 * This registry describes destinations and aliases; it does not grant access.
 * Callers must keep using their existing record/action permission checks.
 */
(function (root) {
  'use strict';

  const modules = [
    ['dashboard', 'Dashboard', 'house', 'Workspace', [], ['dashboard'], ['dashboard'], 'shared'],
    ['daily-schedule', 'Daily Schedule', 'calendar-days', 'Workspace', ['today', 'week'], ['schedule'], ['timetable', 'teaching-schedule'], 'shared'],
    ['master-timetable', 'Master Timetable', 'calendar-days', 'Workspace', ['school', 'year-level', 'staff', 'classes', 'rooms'], ['master'], ['master-timetable', 'master'], 'shared'],
    ['staff-management', 'Staff Management', 'users', 'School Management', ['overview', 'timetable', 'classes', 'responsibilities', 'workforce', 'account'], ['staff'], ['staff-directory', 'staff'], 'shared'],
    ['student-management', 'Student Management', 'users', 'School Management', ['overview', 'attendance', 'timetable', 'classes-enrolments', 'movements', 'support-actions', 'activity-history'], ['students'], ['student-search', 'students'], 'shared'],
    ['class-creator', 'Class Creator', 'clipboard-check', 'School Management', [], ['class-creator'], [], 'shared'],
    ['class-management', 'Class Finder', 'clipboard-check', 'School Management', ['overview', 'students', 'attendance', 'timetable', 'classroom-management', 'seating-plan', 'enrolments'], ['classes'], ['class-finder', 'classes'], 'shared'],
    ['timetable-management', 'Timetable Management', 'calendar-days', 'School Management', ['overview', 'lesson-allocations', 'school-periods', 'rooms', 'scheduling-exceptions', 'conflicts', 'versions'], ['timetable'], ['timetable-admin'], 'shared'],
    ['attendance', 'Attendance', 'clipboard-check', 'Student Services', ['overview', 'daily-attendance', 'class-attendance', 'student-attendance', 'missing-rolls', 'drafts-approvals', 'trends'], ['attendance'], ['attendance-overview', 'attendance-review'], 'shared'],
    ['student-movements', 'Student Movements', 'arrow-left-right', 'Student Services', ['overview', 'active-passes', 'create-pass', 'movement-history', 'destinations', 'exceptions'], ['movements'], ['movements'], 'shared'],
    ['classroom-management', 'Classroom Management', 'clipboard-check', 'Student Services', ['overview', 'my-classes', 'classroom-actions', 'behaviour-records', 'seating-plans', 'class-lists'], ['classroom-management'], ['teaching-classroom', 'student-actions'], 'shared'],
    ['student-support', 'Student Support', 'users', 'Student Services', ['overview', 'my-caseload', 'observations', 'referrals', 'support-tasks', 'follow-ups', 'resolved-cases'], ['observations', 'referrals', 'tasks', 'followups'], ['learning-observations', 'referrals', 'follow-ups'], 'shared'],
    ['relief-workforce', 'Relief & Workforce', 'users', 'Operations', ['overview', 'staff-availability', 'staff-absences', 'relief-allocations', 'uncovered-lessons', 'supervision-duties', 'allocation-history'], ['workforce', 'availability', 'relief', 'supervision'], ['staff-availability', 'relief-management'], 'shared'],
    ['alerts-notices', 'Staff updates', 'bell', 'Operations', ['all', 'action', 'notices', 'workflows'], ['alerts'], ['operational-alerts', 'alerts'], 'shared'],
    ['reports-analytics', 'Reports & Analytics', 'list-filter', 'Operations', ['overview', 'attendance', 'students', 'workforce', 'student-support', 'department-reports', 'year-level-reports'], ['reports', 'department', 'yearlevel'], ['department-overview', 'year-level-overview'], 'shared'],
    ['account-management', 'Account Management', 'users', 'System', ['accounts', 'pending-activation', 'active-accounts', 'restricted-expired'], ['accounts'], ['accounts'], 'shared'],
    ['roles-permissions', 'Roles & Permissions', 'settings', 'System', ['role-templates', 'permission-matrix', 'delegated-permissions', 'temporary-access', 'access-preview'], ['security'], ['roles', 'permissions'], 'shared'],
    ['leadership-assignments', 'Leadership Assignments', 'users', 'System', ['overview', 'school-leadership', 'departments', 'year-levels', 'assignment-history'], ['leadership'], ['leadership'], 'imported'],
    ['audit-activity', 'Audit & Activity', 'clipboard-check', 'System', ['activity-history', 'account-changes', 'permission-changes', 'attendance-corrections', 'imports-publications', 'operational-changes'], ['audit', 'security'], ['audit', 'activity-history'], 'shared'],
    ['oneschool-import-centre', 'OneSchool Import Centre', 'list-filter', 'System', ['setup-wizard', 'import-reports', 'validation', 'published-data', 'import-history'], ['imports'], ['oneschool', 'import-centre'], 'imported'],
    ['settings', 'Settings', 'settings', 'System', ['school-profile', 'appearance-branding', 'teaching-modules', 'attendance-settings', 'student-actions', 'movement-destinations', 'scheduling', 'data-system'], ['settings'], ['settings'], 'shared']
  ].map(([id, label, icon, group, tabs, permissions, aliases, dataMode]) => ({
    id, label, icon, group, tabs, permissions, routeAliases: aliases,
    supportedDataModes: dataMode === 'shared' ? ['legacy', 'imported'] : [dataMode],
    availability: 'existing-or-incremental'
  }));

  const contextualAliases = {
    timetable: { admin: { moduleId: 'timetable-management' }, teacher: { moduleId: 'daily-schedule' } },
    master: { admin: { moduleId: 'master-timetable' } },
    attendance: { admin: { moduleId: 'attendance' }, teacher: { moduleId: 'attendance' }, staff: { moduleId: 'attendance' } },
    movements: { admin: { moduleId: 'student-movements' }, teacher: { moduleId: 'student-movements' }, staff: { moduleId: 'student-movements' } },
    classes: { admin: { moduleId: 'class-management' }, teacher: { moduleId: 'class-management' }, staff: { moduleId: 'class-management' } },
    students: { admin: { moduleId: 'student-management' }, teacher: { moduleId: 'student-management' }, staff: { moduleId: 'student-management' } },
    staff: { admin: { moduleId: 'staff-management' }, staff: { moduleId: 'staff-management' } },
    alerts: { staff: { moduleId: 'alerts-notices' }, teacher: { moduleId: 'alerts-notices' }, admin: { moduleId: 'alerts-notices' } },
    roles: { admin: { moduleId: 'roles-permissions' } },
    leadership: { admin: { moduleId: 'leadership-assignments' } },
    accounts: { admin: { moduleId: 'account-management' } },
    audit: { admin: { moduleId: 'audit-activity' } },
    oneschool: { admin: { moduleId: 'oneschool-import-centre' } },
    dashboard: { admin: { moduleId: 'dashboard' }, teacher: { moduleId: 'dashboard' }, staff: { moduleId: 'dashboard' } },
    workforce: { admin: { moduleId: 'relief-workforce' } },
    availability: { admin: { moduleId: 'relief-workforce', tab: 'staff-availability' } },
    relief: { admin: { moduleId: 'relief-workforce', tab: 'relief-allocations' } },
    supervision: { admin: { moduleId: 'relief-workforce', tab: 'supervision-duties' }, teacher: { moduleId: 'daily-schedule' } },
    reports: { admin: { moduleId: 'reports-analytics' }, staff: { moduleId: 'reports-analytics' } },
    department: { admin: { moduleId: 'reports-analytics', tab: 'department-reports' }, staff: { moduleId: 'reports-analytics', tab: 'department-reports' } },
    yearlevel: { admin: { moduleId: 'reports-analytics', tab: 'year-level-reports' }, staff: { moduleId: 'reports-analytics', tab: 'year-level-reports' } },
    security: { admin: { moduleId: 'roles-permissions' } },
    finder: { teacher: { moduleId: 'class-management' } },
    search: { teacher: { moduleId: 'student-management' } }
  };

  const explicitAliases = {
    'teaching-schedule': { moduleId: 'daily-schedule' },
    'staff-directory': { moduleId: 'staff-management' },
    'student-search': { moduleId: 'student-management' },
    'class-finder': { moduleId: 'class-management' },
    'attendance-overview': { moduleId: 'attendance', tab: 'overview' },
    'attendance-review': { moduleId: 'attendance', tab: 'daily-attendance' },
    'learning-observations': { moduleId: 'student-support', tab: 'observations' },
    referrals: { moduleId: 'student-support', tab: 'referrals' },
    'follow-ups': { moduleId: 'student-support', tab: 'follow-ups' },
    'staff-availability': { moduleId: 'relief-workforce', tab: 'staff-availability' },
    'relief-management': { moduleId: 'relief-workforce', tab: 'relief-allocations' },
    'department-overview': { moduleId: 'reports-analytics', tab: 'department-reports' },
    'year-level-overview': { moduleId: 'reports-analytics', tab: 'year-level-reports' },
    'operational-alerts': { moduleId: 'alerts-notices' },
    'timetable-admin': { moduleId: 'timetable-management' },
    'teaching-classroom': { moduleId: 'classroom-management' },
    'student-actions': { moduleId: 'classroom-management' },
    'import-centre': { moduleId: 'oneschool-import-centre' },
    'activity-history': { moduleId: 'audit-activity', tab: 'activity-history' },
    permissions: { moduleId: 'roles-permissions', tab: 'permission-matrix' },
    settings: { moduleId: 'settings' }
  };

  function resolveRoute(route, context) {
    const key = String(route || '').trim().toLowerCase();
    const contextual = contextualAliases[key]?.[context];
    const resolved = contextual || explicitAliases[key] || { moduleId: modules.some(m => m.id === key) ? key : '' };
    const module = modules.find(item => item.id === resolved.moduleId);
    return module ? { moduleId: module.id, tab: resolved.tab || '', module } : null;
  }

  // Route bindings are presentation adapters, not grants. Only routes supplied
  // by the current workspace's permission-filtered renderer can be returned.
  const bindings = {
    admin: {
      dashboard: 'dashboard', 'teaching-schedule': 'daily-schedule', master: 'master-timetable',
      staff: 'staff-management', students: 'student-management', classes: 'class-management',
      'teaching-classes': 'class-management', timetable: 'timetable-management', attendance: 'attendance',
      movements: 'student-movements', 'student-actions': 'classroom-management',
      'teaching-classroom': 'classroom-management', alerts: 'alerts-notices', workforce: 'relief-workforce',
      'classroom-management': 'classroom-management', 'student-support': 'student-support', accounts: 'account-management', roles: 'roles-permissions', leadership: 'leadership-assignments',
      reports: 'reports-analytics', security: 'audit-activity', audit: 'audit-activity', oneschool: 'oneschool-import-centre',
      data: 'oneschool-import-centre', 'teacher-modules': 'settings'
    },
    teacher: {
      alerts: 'alerts-notices', home: 'dashboard', timetable: 'daily-schedule', finder: 'class-management',
      search: 'student-management', movements: 'student-movements', 'attendance-overview': 'attendance',
      'classroom-management': 'classroom-management', 'student-support': 'student-support',
      observations: 'student-support', referrals: 'student-support', 'follow-ups': 'student-support'
    },
    staff: {
      'class-creator': 'class-creator', alerts: 'alerts-notices', dashboard: 'dashboard', schedule: 'daily-schedule', master: 'master-timetable',
      classes: 'class-management', students: 'student-management', staff: 'staff-management',
      attendance: 'attendance', approvals: 'attendance', movements: 'student-movements',
      'classroom-management': 'classroom-management', observations: 'student-support',
      tasks: 'student-support', referrals: 'student-support', followups: 'student-support',
      workforce: 'relief-workforce', availability: 'relief-workforce', relief: 'relief-workforce',
      reports: 'reports-analytics', department: 'reports-analytics', yearlevel: 'reports-analytics',
      accounts: 'account-management', security: 'audit-activity', timetable: 'timetable-management',
      imports: 'oneschool-import-centre', settings: 'settings'
    },
    'imported-teacher': {
      dashboard: 'dashboard', workforce: 'relief-workforce',
      schedule: 'daily-schedule', classes: 'class-management', students: 'student-management', attendance: 'attendance', 'classroom-management': 'classroom-management', movements: 'student-movements',
      support: 'student-support', alerts: 'alerts-notices'
    },
    'imported-leader': {
      'class-creator': 'class-creator', reports: 'reports-analytics', overview: 'dashboard', timetable: 'master-timetable', 'classroom-management': 'classroom-management', classes: 'class-management', staff: 'staff-management', students: 'student-management',
      attendance: 'attendance', movements: 'student-movements', support: 'student-support',
      workforce: 'relief-workforce', alerts: 'alerts-notices'
    }
  };

  bindings['imported-admin'] = { ...bindings.admin, 'student-actions': 'student-support' };

  function groupsForRoutes(context, allowedRoutes) {
    const binding = bindings[context];
    if (!binding || !Array.isArray(allowedRoutes)) return [];
    const allowed = new Set(allowedRoutes);
    return modules.flatMap(item => {
      const routes = Object.keys(binding).filter(route => binding[route] === item.id && allowed.has(route));
      return routes.length ? [{ moduleId: item.id, section: item.group.toUpperCase(), label: item.label, icon: item.icon, routes }] : [];
    });
  }

  function routeForTarget(target, context, allowedRoutes) {
    if (!Array.isArray(allowedRoutes)) return null;
    if (allowedRoutes.includes(target)) return target;
    const resolved = resolveRoute(target, context);
    if (!resolved) return null;
    const groups = groupsForRoutes(context, allowedRoutes);
    const group = groups.find(item => item.moduleId === resolved.moduleId);
    if (!group) return null;
    // Preserve an explicit old subroute before choosing the workspace landing.
    const aliases = {
      'attendance-review': ['approvals', 'attendance'],
      'learning-observations': ['observations'], 'follow-ups': ['followups', 'follow-ups'],
      'staff-availability': ['availability'], 'relief-management': ['relief', 'workforce'],
      'department-overview': ['department'], 'year-level-overview': ['yearlevel']
    };
    const preferred = aliases[target];
    return preferred ? preferred.find(route => group.routes.includes(route)) || null : group.routes[0];
  }

  function visibleModules(canAccess, isImplemented) {
    if (typeof canAccess !== 'function' || typeof isImplemented !== 'function') return [];
    return modules.filter(item => isImplemented(item) && canAccess(item));
  }

  const api = Object.freeze({ modules: Object.freeze(modules.map(Object.freeze)), resolveRoute, visibleModules, groupsForRoutes, routeForTarget });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RollFlowWorkspaceNavigation = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
