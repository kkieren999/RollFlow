# RollFlow paired staging build — December 2026

Public training source: 4.0.0-rc.2, exact main commit fd9b5bd95c876267b1bbb2c6ecd1885f2edff351 (PR #86).
Protected Windows source: 5.0.0-rc.6.1, based on 9987f0b1a2a7f1d89f993277d0b15380ea640054 (bulk onboarding).

The Windows Open Training Demo launcher now targets the exact RC2 source inventory. Its isolated loopback server exposes only allowlisted public assets; same-origin embedding is permitted for the connected school wizard. Protected Django/SQL routes, data, authentication, migration and release policy are unchanged. Installer BUILD-INFO records both the protected version and website version/source pin. The protected app is not represented as feature-identical to the browser sandbox.

Required gates: exact public blob parity and current main pin; RC2 model, browser and capacity tests; loopback browser and isolation tests; existing protected Django, PostgreSQL, production-hold and installer tests. Candidate only until CI completes. No real data, signing or production promotion.

## Remaining functional parity

Compare actual protected behavior against RC2 for period-specific attendance and correction receipts, independent temporary delegated roles, operational alerts/acknowledgement, scoped support case lifecycle, relief handover, six leadership roles, reimport and recovery. Implement missing behavior using authenticated server-side permissions and transactions, not localStorage simulation. Keep each edition's version and shared release provenance explicit until feature equivalence is demonstrated. Test common scenarios with fictional inputs and document intentional differences. Do not merge the divergent full branches wholesale.
