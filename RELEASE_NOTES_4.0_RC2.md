# RollFlow 4.0.0-rc.2 — review candidate

Fictional browser-local training only. No production deployment is authorised.

## Changes since RC1

- Large snapshots use dictionary-coded timetable rows in one atomic browser-storage value. Lesson identities, attendance keys, staff and operational records are preserved. Smaller snapshots retain the RC1 format.
- RC2 reads both storage formats. JSON backup exports remain in the original full model format. Keep a backup before downgrading: RC1 cannot open the new compact storage representation directly.
- Browser capacity regression requires successful publication and refresh of representative fictional 1,000, 5,000, 20,000 and 50,000-row datasets. Other datasets and available browser storage can vary.
- The review workflow captures connected administrator screens and the recovery wizard at five desktop/tablet/mobile sizes in both themes, with document overflow and keyboard skip-link checks.

See [RC1 release notes](RELEASE_NOTES_4.0_RC1.md) for scope, limitations and previous corrections. RC2 does not provide secure authentication or production school data management. Final review uses current CI, artifacts, targeted accessibility and workflow coverage. The project owner has authorised tested merges and publication of the fictional demonstration; real school or production deployment remains outside this scope.

## Six-phase modernisation completion review

Phases 1–5 added shared scoped workspaces, account tools, directories/timetables, student services, operations/reports and administrator integration across the fictional data modes. Phase 6 adds the final account/context, responsive, targeted accessibility, capacity and release review, plus keyboard route-focus and dashboard date-label corrections.

See [Phase 6 review](PHASE6_RELEASE_REVIEW.md) and [platform checklist](PLATFORM_MODERNISATION.md) for coverage and remaining operating limits. The completion PR records exact CI/publication evidence. The public fictional Pages workflow remains authorised by the project owner; this is not authorisation to deploy real school data or treat browser-local controls as production authentication.
