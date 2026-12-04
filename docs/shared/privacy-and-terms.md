# Privacy release gate

Catalyst must comply with the Philippine [Data Privacy Act of 2012 (Republic Act No. 10173)](https://lawphil.net/statutes/repacts/ra2012/ra_10173_2012.html), its implementing rules, and applicable National Privacy Commission issuances. This document records release gates, not legal advice or certification.

Before a pilot with real records, the school must name the data controller and Data Protection Officer (DPO). The school and DPO must approve the privacy controls, the published Privacy Notice, the Terms, and the rights and incident paths. Use blank school templates and synthetic records until then.

## Privacy requirements

- Give each field, upload, export, audit record, and backup a purpose, access scope, and retention rule. Record the school's legal basis for each use.
- Review education records, SCRs, signed documents, and any sensitive personal information with the school and DPO before collection. The SCR records permission to take part in OJT; it is not consent to process personal data.
- Check role and record scope on the server for every view, download, and export. Do not send sensitive files as email attachments or write them into logs. Private journals stay with the student. Auditors may read unclaimed company evidence only with an audited read.
- Get the school's approval for retention and disposal periods, including exports and backups. Automated archiving exists in the code; the schedule and approved rules remain a school decision.
- Support applicable rights and publish a contact route that works without a Catalyst session. The old target of a ten-school-day response is a policy to confirm, not a measured result.
- Review providers, recipients, transfers outside the Philippines, vendor safeguards, and incident notice. Verify the school-owned sender and provider limits under real pilot volume.

## Notice, Terms, and consent

The Privacy Notice and Terms are separate and both must work without blocking help or rights requests. Show the current Terms at registration or first sign-in. Record the account, version, and time. Ask for acceptance again before normal use resumes after a material change. If consent is the legal basis, collect it separately for each purpose and allow withdrawal. Terms acceptance is not consent to every use of data.

## Source and published copy

- [Privacy Notice content](../../apps/web/src/lib/documents/privacy-notice.ts) and [public page](../../apps/web/src/routes/privacy/+page.svelte)
- [Terms content](../../apps/web/src/lib/documents/terms.ts) and [public page](../../apps/web/src/routes/terms-and-conditions/+page.svelte)
- [Terms policy](../../packages/core/src/modules/identity/domain/terms-policy.ts) and [acceptance use case](../../packages/core/src/modules/identity/application/terms.ts)
- [National Privacy Commission guidance](https://privacy.gov.ph/the-right-to-be-informed/) and [implementing rules](https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/)
