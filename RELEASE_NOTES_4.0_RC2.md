# RollFlow 4.0.0-rc.2 — review candidate

Fictional browser-local training only. No production deployment is authorised.

## Changes since RC1

- Large snapshots use dictionary-coded timetable rows in one atomic browser-storage value. Lesson identities, attendance keys, staff and operational records are preserved. Smaller snapshots retain the RC1 format.
- RC2 reads both storage formats. JSON backup exports remain in the original full model format. Keep a backup before downgrading: RC1 cannot open the new compact storage representation directly.
- Browser capacity regression requires successful publication and refresh of representative fictional 1,000, 5,000, 20,000 and 50,000-row datasets. Other datasets and available browser storage can vary.
- The review workflow captures connected administrator screens and the recovery wizard at five desktop/tablet/mobile sizes in both themes, with document overflow and keyboard skip-link checks.

See [RC1 release notes](RELEASE_NOTES_4.0_RC1.md) for scope, limitations and previous corrections. RC2 does not provide secure authentication or production school data management. Final approval requires review of current CI, artifacts, manual accessibility and workflow coverage; never merge or deploy without separate approval.
