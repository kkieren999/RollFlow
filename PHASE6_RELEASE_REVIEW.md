# Phase 6 final review — fictional RollFlow workspace

Current successor: [docs/FINAL_SUPPORTED_ACCEPTANCE.md](docs/FINAL_SUPPORTED_ACCEPTANCE.md) and PR #119 record the final supported acceptance, 30-suite gate and post-deployment live workflow verification. The earlier phase evidence below remains historical; 32 original source/model requirements stay explicitly Partial.

This review records completion of the sixth implementation milestone for the public browser-local fictional demonstration. It did not verify every original requirement. The subsequent requirement audit and remaining work are tracked in REMAINING_IMPLEMENTATION.md. It does not certify accessibility conformance, server-side authentication, production RBAC or readiness for real school records. The release keeps the existing `4.0.0-rc.2` version and exact Git build stamps.

## Review coverage

| Area | Required evidence |
|---|---|
| Training accounts | All 13 identities; every currently authorised canonical destination; no duplicate master-menu modules. Existing suites verify role/module restrictions, inactive/expired accounts and teaching authority independently. |
| Imported contexts | Administrator, allocated teacher, all six primary leadership roles, independent HOD/YLC delegated responsibilities. Existing tests cover mixed cohorts, case-owner privacy, revocation, inactive identities and snapshot boundaries. |
| Keyboard and semantics | Keyboard route activation moves focus into the destination; labelled controls, unique HTML IDs, valid ARIA references, one selected tab/tab stop, column-header scope, image alternatives and named/focusable review scroll regions. Existing suites cover tab arrows/Home/End, Escape, dialogs and mobile menus. |
| Responsive presentation | 1440px desktop, 820px tablet and 390px phone in light/dark themes. No document overflow; intentionally wide data/timetable regions remain scrollable. Review includes personal preferences, service summaries and administrator workspaces. |
| Text contrast | Computed colour samples from shared service headings, context labels, metric labels and selected tabs. Minimum ratio is 4.5 for ordinary text or 3 for large text. This targeted sample does not assess every graphic, gradient or third-party browser control. |
| Performance | Representative 50,000-lesson school with 2,000 students, 100 staff, 200 classes and 2,000 submitted rolls. Record model timings, compact snapshot size, browser page/filter latency and row pagination. Existing capacity tests also exercise 1,000/5,000/20,000/50,000-row import, publication and refresh. |
| Data preservation | Read-only projections and account/context/theme navigation leave school data unchanged. Full snapshot recovery preserves source/operational records and records one restore event. |
| Release | Every prior regression suite plus Phase 6 must pass on the merged commit. Verify the stamped allowlisted bundle under the `/RollFlow/` subpath, byte-identical JS/CSS and live build stamps. |

## Corrections from this review

- Keyboard navigation no longer loses focus when a route replaces its trigger. It focuses the current page/service/finder heading after pending render updates finish.
- Older attendance and finder table headers now explicitly identify their column scope.
- Teacher Dashboard no longer displays a historical-date input that did not control its current summary. Daily Schedule retains its date navigation.
- Imported dashboard metric labels explicitly refer to the selected day.
- Publication uses the same full parallel verification workflow as PR review and cannot deploy unless all suites pass. A separate stamped-bundle/subpath smoke check runs immediately before deployment. This retains the previous checks and adds browser capacity to publication gating.

## Evidence and acceptance

`tests/phase6.cjs` writes `performance.json`. `tests/phase6-browser.cjs` writes `accessibility.json`, `coverage.json` and selected screenshots. `tests/phase6-release.cjs` verifies the exact prepared public bundle. CI collects these in `rollflow-phase6-review`; other matrix artifacts retain their existing account, module, capacity and responsive evidence.

The local representative model run built in about 1.46 seconds; measured read projections ranged from about 21–421 ms. Its compact snapshot used about 4.32 MB in UTF-16 storage terms. These are measurements of one fictional workload, not universal guarantees. The full 19-suite candidate review passed in [run 47189524229](https://github.com/kkieren999/RollFlow/actions/runs/47189524229): 380 targeted page checks, 1,953 contrast samples, zero findings and zero browser errors. All 13 training accounts and imported primary/delegated contexts completed. The CI model built in 459 ms; its 14 read projections took 17.7–226.6 ms. Large-school browser views took 186–618 ms. Desktop/tablet/phone screenshots were also reviewed. These timings describe this run, not universal guarantees. The final merged-build gates and live publication evidence are recorded in [PR #105](https://github.com/kkieren999/RollFlow/pull/105); publication requires those gates to pass.

## Known operating limits

- Public demo credentials, local snapshot data and direct administrator routes remain simulation facilities. There is no backend authentication boundary, shared school database, external notification delivery or tamper-resistant audit log.
- Browser storage quotas and device speed vary. Export before replacing data. Compact snapshots require an RC2-compatible reader; older full-format snapshots remain readable.
- Imported timetable changes use validated source reimport; external bookings and imported supervision rosters are not inferred. Unsupported source/report types remain explicitly excluded.
- System activity starts at Phase 5, with the latest 5,000 events and 200 publications retained. Earlier events are not invented.
- Automated checks and targeted visual/keyboard review do not replace a full assistive-technology or production-security assessment.
