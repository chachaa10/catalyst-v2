# Pilot readiness

Do not record a pilot pass from a prototype, an old run, or the presence of a screen. Use synthetic records until the school signs off on the [privacy release gate](privacy-and-terms.md).

## School decisions

- Confirm the [official forms and paper steps](lcc-ojt-template-review.md), non-BSIS hours targets, and acceptable proof for [organization and representative reviews](recruitment.md).
- Name the production Admin accounts and agree on a one-time bootstrap procedure. Do not seed sample accounts, Terms, or unconfirmed program targets in production.
- Confirm the owner and schedule for the [daily sweep](../data-path-policies.md#jobs-and-integrations). Test delivery with the school-owned sender and check quota, failures, and retry handling.
- Name a restore owner. Verify daily backups, a seven-day database point-in-time recovery window, and a quarterly test that restores both the database and a stored file. These are targets, not provider guarantees.

## Walk through both routes

- Start one student from a portal offer and another from an outside company with no Employer account. Send both through adviser clearance, signed WARs, and acceptance of the Narrative Report. An offer alone never clears a student.
- Exercise a returned folder, a duplicate signed WAR, a corrected WAR, an hours target increase, and a live adviser handover. Check the current result and the earlier decision history.
- Use each role on phone and desktop. Check private file access, verified uploads and audited downloads against the deployed object store, server errors and log redaction, and the Terms gate with public privacy and help links still open.
- Run the current tests. Use the [browser specs](../../apps/web/test/e2e) for automated journeys and the [benchmark harness](../../performance-benchmarks/README.md) for measured performance. Treat physical signatures, official templates, and school process approval as separate evidence.
