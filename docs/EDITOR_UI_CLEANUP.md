# Mixed editor UI cleanup

This increment modernises the retained editor presentation in Timetable Management, OneSchool Import Centre and Settings, plus the same shared account, permission and leadership editor surfaces. It does not replace their data models, parsing, permissions, validation or save handlers.

## Changes

- Shared editor cards, compact headings, consistent native fields, grouped choices, full-width uploads/textareas and action rows.
- Responsive two-column desktop forms and single-column mobile forms, using the active workspace theme.
- Keyboard-operable “Jump to” task navigation for multi-section editors. Jumping scrolls/focuses the original section without rerendering or losing unsaved input.
- The import wizard retains its single existing stage navigator, with updated step styling. Enhancement also works before a school has been published and after wizard step rerenders.
- Imported settings explicitly group attendance/alert thresholds, movement destinations and snapshot recovery. The existing replacement acknowledgement remains required.
- Editor controls remain the original DOM nodes, so native form association, IDs, FormData, selected files and existing handlers are preserved. Enhancement is idempotent.

## Verification and limits

`tests/editor-cleanup-browser.cjs` covers an unpublished wizard preview without publication, repeated enhancement/native form association, task-jump draft retention, settings persistence and historic destination preservation, and both data modes at 1440/820/390 pixels in light/dark themes. It captures editor screenshots and semantic/contrast diagnostics. The existing lifecycle, import, access, role and acceptance suites remain required, for 28 suites total.

The release PR records final screenshots, CI, merge, Pages deployment and exact live verification. This is a presentation and navigation cleanup, not full original-specification sign-off. The remaining Verify/Partial rows in `MODERNISATION_REQUIREMENTS.json` remain open. Source-managed imported timetables, unavailable action/response dictionaries, fictional authentication and browser-local storage retain their documented limits.
