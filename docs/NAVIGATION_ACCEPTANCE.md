# Keyboard and navigation acceptance increment

Arrow keys, Home and End now select service-review tabs through the same transition as pointer clicks. Every tab change resets progressive rendering to 100 records and clears the status filter. Entering Destinations clears a stale search; entering Seating plans applies the selected class filter. Original workflow DOM nodes and unsaved fields remain intact, with focus restored to the selected tab.

The training shell adds a keyboard-visible Skip to workspace shortcut outside the rerendered app. It focuses the current visible main content. Imported pages reuse their existing shortcut. Neither shortcut changes permissions, school records or selected filters.

`tests/navigation-acceptance-browser.cjs` verifies tab transition parity, actual progressive row limits, draft retention, roving focus, skip shortcuts after route replacement, desktop/tablet/mobile captures, mobile menu containment and Escape focus restoration. Imported navigation must leave the stored snapshot unchanged. This joins the previous 28 required suites; all 29 are required before publication.

This is a targeted keyboard/navigation increment. It is not full accessibility certification or blanket acceptance of the original specification. Broader role, theme, layout and permission coverage remains in the existing required suites. All unreviewed Verify and source-model Partial requirements remain open.
