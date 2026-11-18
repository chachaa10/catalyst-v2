# Reports lane

## Scope

Reports hub, five reports, CSV export, audit console, archive stub, data requests stub.

## Routes

- `/admin/reports` lists six reports with live row counts.
- `/admin/reports/[slug]` shows one report with search plus status filter. Slugs: sections, placements, companies, moas, verification.
- `/admin/reports/[slug]/export` returns CSV for the current filters.
- `/admin/audit` shows the audit trail for one record. It needs a target type plus a record ID.
- `/admin/archive` and `/admin/data-requests` are stubs. No core module backs them yet.

## Helper

`apps/web/src/lib/admin/reports.ts` defines `ReportDefinition` plus `findReport` plus `toCsv`. Rows stay `object[]` in servers. Cells cast per cell in pages.

## Notes

- The lane produced no files. The slice was built during integration.
- Status filters come from each report definition, not from a shared set. Sections has no status filter.
- Archive and data requests stay stubs on purpose. The retention pass and the privacy pass will fill them.
