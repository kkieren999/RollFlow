# Navigation performance verification

The earlier class-list fix did not address the general menu lag. This change targets repeated scope calculations and directory/summary preparation without retaining permissions or operational data between events.

- Role-scoped student filtering resolves each required teaching/assigned/referred cohort once, rather than once per student. School-wide grants avoid unrelated cohort calculations.
- A synchronous render can reuse read-only configurations, scopes and projections. The cache is discarded in a finally block after every render, including failures. Identity/context keys are separate; nested renders and writes invalidate active entries. Action handlers outside a render always perform fresh reads.
- Staff directories and navigation validation do not calculate attendance summaries. Class attention counts reuse the same submitted source data as the existing correctly intersected attendance aggregate; they do not construct another complete attendance workspace.
- Workforce/report views do not construct unrelated dashboard alert conditions. Imported renders reuse indexes and presentation projections within the same render only.

`tests/navigation-performance-browser.cjs` serves the verified pre-fix build (39f8c9e4a54787a7c324f695eb8dcb196420229a) and current source on the same CI machine, with identical clocks and fictional data. The baseline includes the complete original public assets, so shared-component changes cannot contaminate the comparison. It measures two passes over Daily Schedule, Master Timetable and representative authorised training teacher/HOD/relief/admin menus and imported teacher/principal menus. Test-only probes record synchronous render work; interaction wall time is recorded separately. The probes are inserted by the test server and are absent from the shipped app.

Required limits: each measured current menu render below 750 ms, and at least 20% reduction in the sum of per-menu median render times against the baseline. These are CI workload limits, not guarantees for every school size, Windows device or network. The artifact `rollflow-navigation-performance` preserves individual samples, before/after summaries and screenshots. The PR records actual measurements and publication evidence.

`tests/render-read-cache.cjs` verifies that caching cannot survive render completion, exceptions, identity/context changes, nested renders or explicit write invalidation. All previous role, direct-route, mutation, cross-tab invalidation, snapshot, privacy and capacity suites remain required. A slow check must be fixed rather than given a larger timeout.
