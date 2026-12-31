import {
  formatStudentDate,
  formatStudentDateTime,
  formatStudentMinutes,
} from "#lib/features/student/format.ts";
import { formatManilaTime } from "#lib/features/student/records/display.ts";
import type { OjtRecordsDetailView } from "#lib/features/student/records/types.ts";

const csvCell = (value: string | number | null | undefined) => {
  if (value === null || value === undefined) {
    return "";
  }

  let text = String(value);

  if (/^[=+@\t\r-]/u.test(text)) {
    text = `'${text}`;
  }

  return /[",\r\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const csvRow = (cells: readonly (string | number | null | undefined)[]) =>
  cells.map(csvCell).join(",");

const sanitizeExportText = (value: string | null | undefined) =>
  (value ?? "").replaceAll(/\s+/gu, " ").trim();

const csvDateTimeOrEmpty = (value: string | null) =>
  value === null ? "" : formatStudentDateTime(value);

const csvNumberOrNotSet = (value: number | null) => value ?? "Not set";

const cssHex = (value: string) => `#${value}`;

const hasExportText = (value: string | null) =>
  value !== null && value.length > 0;

const studentCsvRows = (view: OjtRecordsDetailView) => {
  const { placement } = view;

  return [
    csvRow(["Catalyst OJT summary"]),
    csvRow(["School record summary. Not the company-issued certificate."]),
    csvRow(["Student", view.studentName]),
    csvRow(["Program", `${placement.programName} (${placement.programCode})`]),
    csvRow(["Section", placement.sectionName ?? "Not set"]),
    csvRow(["Company", placement.companyName]),
    csvRow(["Position", placement.positionTitle]),
    csvRow(["Placement source", placement.sourceLabel]),
  ];
};

const placementCsvRows = (view: OjtRecordsDetailView) => {
  const { placement } = view;

  return [
    csvRow(["Placement status", placement.statusLabel]),
    csvRow(["Adviser", placement.adviserName || "Not set"]),
    csvRow(["Supervisor", view.supervisorName ?? "Not set"]),
    csvRow(["Supervisor contact", view.supervisorContact ?? "Not set"]),
    csvRow([
      "Official start date",
      formatStudentDate(placement.officialStartDate),
    ]),
    csvRow([
      "Official completion date",
      formatStudentDate(placement.officialCompletionDate),
    ]),
    csvRow(["Completion recorded", formatStudentDateTime(view.completedAt)]),
    csvRow(["Deployed", formatStudentDateTime(view.deployedAt)]),
  ];
};

const placementEndCsvRows = (view: OjtRecordsDetailView) => [
  csvRow(["Ended", formatStudentDateTime(view.endedAt)]),
  csvRow(["End reason", view.endReason ?? "Not set"]),
  csvRow(["Schedule", view.schedule ?? "Not set"]),
  csvRow(["Work location", view.workLocation ?? "Not set"]),
  csvRow(["Work arrangement", view.workArrangement ?? "Not set"]),
  csvRow(["Approved time records (minutes)", view.hours.approvedMinutes]),
  csvRow([
    "Approved time records",
    formatStudentMinutes(view.hours.approvedMinutes),
  ]),
  csvRow(["Authorized carry-over (minutes)", view.hours.carryOverMinutes]),
];

const hoursCsvRows = (view: OjtRecordsDetailView) => [
  csvRow(["Official minutes", view.hours.officialMinutes]),
  csvRow(["Official hours", formatStudentMinutes(view.hours.officialMinutes)]),
  csvRow([
    "Required target minutes",
    csvNumberOrNotSet(view.hours.targetMinutes),
  ]),
  csvRow(["Remaining minutes", csvNumberOrNotSet(view.hours.remainingMinutes)]),
  csvRow(["Approved excess minutes", view.hours.excessMinutes]),
  csvRow(["Pending approval minutes (not counted)", view.hours.pendingMinutes]),
  csvRow(["Progress percent", csvNumberOrNotSet(view.hours.progressPercent)]),
  csvRow(["Completion state", view.completion.label]),
];

const summaryCsvRows = (view: OjtRecordsDetailView) => [
  csvRow(["Completion detail", view.completion.detail]),
  csvRow(["Record note", view.completion.note]),
  "",
  csvRow(["Company-issued Certificate of Completion"]),
  csvRow([
    "Note",
    "Company-issued certificate. Separate from the school record summary.",
  ]),
];

const certificateCsvRows = (view: OjtRecordsDetailView) => {
  const { certificate, certificateReceipt } = view;

  const receiptRows = certificateReceipt
    ? [
        csvRow([
          "Physical receipt",
          csvDateTimeOrEmpty(certificateReceipt.receivedAt),
        ]),
        csvRow(["Certified hours", String(certificateReceipt.certifiedHours)]),
        csvRow([
          "Status",
          certificateReceipt.satisfied
            ? "Requirement satisfied"
            : "Below required hours",
        ]),
      ]
    : [csvRow(["Physical receipt", "Not recorded"])];

  if (certificate === null) {
    return receiptRows;
  }

  const rows = [
    ...receiptRows,
    csvRow(["Scan review", certificate.statusLabel]),
    csvRow(["File", certificate.fileName]),
    csvRow(["Reviewed", csvDateTimeOrEmpty(certificate.reviewedAt)]),
  ];

  const feedback = sanitizeExportText(certificate.feedback);

  if (feedback.length > 0) {
    rows.push(csvRow(["Feedback", feedback]));
  }

  return rows;
};

const finalEvidenceCsvRows = (view: OjtRecordsDetailView) => [
  "",
  csvRow(["Final evidence and requirement statuses"]),
  csvRow([
    "Requirement",
    "Stage",
    "Requirement type",
    "Status",
    "Submitted",
    "Reviewed",
    "Feedback",
    "File",
  ]),
  ...view.finalEvidence.map((row) =>
    csvRow([
      row.requirementName,
      row.stageLabel,
      row.isRequired ? "Required" : "Optional",
      row.statusLabel,
      csvDateTimeOrEmpty(row.submittedAt),
      csvDateTimeOrEmpty(row.reviewedAt),
      sanitizeExportText(row.feedback),
      row.file?.fileName ?? "",
    ])
  ),
];

const weeksCsvRows = (view: OjtRecordsDetailView) => [
  "",
  csvRow(["Weekly breakdown"]),
  csvRow([
    "Week",
    "Week start",
    "Week end",
    "Approved minutes",
    "Pending minutes",
    "Excluded minutes",
    "Approved records",
    "Weekly report",
  ]),
  ...view.weeks.map((week) =>
    csvRow([
      `Week ${week.weekNumber}`,
      week.weekStartDate,
      week.weekEndDate,
      week.approvedMinutes,
      week.pendingMinutes,
      week.excludedMinutes,
      week.approvedCount,
      week.reportStatusLabel,
    ])
  ),
];

const dailyCsvRows = (view: OjtRecordsDetailView) => [
  "",
  csvRow(["Daily time records"]),
  csvRow([
    "Work date",
    "Time in",
    "Time out",
    "Break minutes",
    "Rendered minutes",
    "Status",
    "Counted toward official hours",
    "Review note",
  ]),
  ...view.dailyRecords.map((record) =>
    csvRow([
      record.workDate,
      record.timeIn,
      record.timeOut,
      record.breakMinutes,
      record.renderedMinutes ?? "",
      record.statusLabel,
      record.counted ? "Yes" : "No",
      record.reviewReason ?? "",
    ])
  ),
];

const correctionsCsvRows = (view: OjtRecordsDetailView) => [
  "",
  csvRow(["Time record corrections"]),
  csvRow([
    "Work date",
    "Original slug",
    "Original status",
    "Original minutes",
    "Replacement slug",
    "Replacement status",
    "Replacement minutes",
    "Review note",
  ]),
  ...view.corrections.map((correction) =>
    csvRow([
      correction.replacement.workDate,
      correction.original.slug,
      correction.original.statusLabel,
      correction.original.renderedMinutes ?? "",
      correction.replacement.slug,
      correction.replacement.statusLabel,
      correction.replacement.renderedMinutes ?? "",
      correction.replacement.reviewReason ?? "",
    ])
  ),
];

const carryOverCsvRows = (view: OjtRecordsDetailView) => [
  "",
  csvRow(["Carry-over"]),
  csvRow([
    "Direction",
    "Minutes",
    "Related placement",
    "Related placement slug",
    "Status",
    "Decided at",
    "Reason",
    "Request type",
    "Reviewer",
  ]),
  ...view.carryOvers.map((carryOver) =>
    csvRow([
      carryOver.direction === "in"
        ? "Into this placement"
        : "Out of this placement",
      carryOver.minutes,
      carryOver.relatedPlacement?.companyName ?? "",
      carryOver.relatedPlacement?.slug ?? "",
      carryOver.statusLabel,
      csvDateTimeOrEmpty(carryOver.decidedAt),
      carryOver.reason ?? "",
      carryOver.requestLabel ?? "",
      carryOver.reviewerName ?? "Not recorded",
    ])
  ),
];

const changesCsvRows = (view: OjtRecordsDetailView) => [
  "",
  csvRow(["Placement changes"]),
  csvRow([
    "Type",
    "Status",
    "Placement",
    "Resulting placement",
    "Carry-over minutes",
    "Decided at",
    "Reason",
    "Requested by",
    "Reviewer",
  ]),
  ...view.changes.map((change) =>
    csvRow([
      change.typeLabel,
      change.statusLabel,
      change.placement.companyName,
      change.resultingPlacement?.companyName ?? "",
      change.carryOverMinutesApproved ?? "",
      csvDateTimeOrEmpty(change.decidedAt),
      change.reason,
      change.requestedByName ?? "",
      change.reviewerName ?? "Not recorded",
    ])
  ),
];

export const renderOjtRecordsCsv = (view: OjtRecordsDetailView) => {
  const lines = [
    ...studentCsvRows(view),
    ...placementCsvRows(view),
    ...placementEndCsvRows(view),
    ...hoursCsvRows(view),
    ...summaryCsvRows(view),
    ...certificateCsvRows(view),
    ...finalEvidenceCsvRows(view),
    ...weeksCsvRows(view),
    ...dailyCsvRows(view),
    ...correctionsCsvRows(view),
    ...carryOverCsvRows(view),
    ...changesCsvRows(view),
  ];

  return `${lines.join("\r\n")}\r\n`;
};

const escapeHtml = (value: string | number | null | undefined) => {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

const rowHtml = (label: string, value: string | number | null | undefined) =>
  `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`;

const minutesValue = (minutes: number | null) =>
  minutes === null ? "Not set" : formatStudentMinutes(minutes);

export const renderOjtRecordsHtml = (view: OjtRecordsDetailView) => {
  const { placement } = view;
  const { certificate, certificateReceipt } = view;

  const physicalHtml = certificateReceipt
    ? `<div class="table-wrap"><table><tbody>${rowHtml("Physical receipt", formatStudentDateTime(certificateReceipt.receivedAt))}${rowHtml("Certified hours", String(certificateReceipt.certifiedHours))}${rowHtml("Status", certificateReceipt.satisfied ? "Requirement satisfied" : "Below required hours")}</tbody></table></div>`
    : '<p class="empty">No physical receipt recorded.</p>';

  const certificateHtml =
    certificate === null
      ? ""
      : `<div class="table-wrap"><table><tbody>${rowHtml("Scan review", certificate.statusLabel)}${rowHtml("File", certificate.fileName)}${rowHtml("Reviewed", certificate.reviewedAt === null ? "Not recorded" : formatStudentDateTime(certificate.reviewedAt))}${hasExportText(certificate.feedback) ? rowHtml("Feedback", sanitizeExportText(certificate.feedback)) : ""}</tbody></table></div>`;

  const finalEvidenceRows = view.finalEvidence
    .map(
      (row) =>
        `<tr><td class="text">${escapeHtml(row.requirementName)}</td><td class="nowrap">${escapeHtml(row.stageLabel)}</td><td class="nowrap">${escapeHtml(row.isRequired ? "Required" : "Optional")}</td><td class="nowrap">${escapeHtml(row.statusLabel)}</td><td class="nowrap">${escapeHtml(row.submittedAt === null ? "Not recorded" : formatStudentDateTime(row.submittedAt))}</td><td class="nowrap">${escapeHtml(row.reviewedAt === null ? "Not recorded" : formatStudentDateTime(row.reviewedAt))}</td><td class="text">${escapeHtml(sanitizeExportText(row.feedback))}</td><td class="text">${escapeHtml(row.file?.fileName ?? "")}</td></tr>`
    )
    .join("");

  const weekRows = view.weeks
    .map(
      (week) =>
        `<tr><td>Week ${escapeHtml(week.weekNumber)}</td><td>${escapeHtml(formatStudentDate(week.weekStartDate))} to ${escapeHtml(formatStudentDate(week.weekEndDate))}</td><td class="num">${escapeHtml(minutesValue(week.approvedMinutes))}</td><td class="num">${escapeHtml(minutesValue(week.pendingMinutes))}</td><td class="num">${escapeHtml(minutesValue(week.excludedMinutes))}</td><td>${escapeHtml(week.reportStatusLabel)}</td></tr>`
    )
    .join("");

  const dailyRows = view.dailyRecords
    .map(
      (record) =>
        `<tr><td>${escapeHtml(formatStudentDate(record.workDate))}</td><td>${escapeHtml(formatManilaTime(record.timeIn))}</td><td>${escapeHtml(formatManilaTime(record.timeOut))}</td><td class="num">${escapeHtml(record.breakMinutes)} min</td><td class="num">${escapeHtml(minutesValue(record.renderedMinutes))}</td><td>${escapeHtml(record.statusLabel)}</td><td>${record.counted ? "Counted" : "Not counted"}</td><td>${escapeHtml(record.reviewReason ?? "")}</td></tr>`
    )
    .join("");

  const correctionRows = view.corrections
    .map(
      (correction) =>
        `<tr><td>${escapeHtml(formatStudentDate(correction.replacement.workDate))}</td><td>${escapeHtml(correction.original.slug)} (${escapeHtml(correction.original.statusLabel)}, ${escapeHtml(minutesValue(correction.original.renderedMinutes))})</td><td>${escapeHtml(correction.replacement.slug)} (${escapeHtml(correction.replacement.statusLabel)}, ${escapeHtml(minutesValue(correction.replacement.renderedMinutes))})</td><td>${escapeHtml(correction.replacement.reviewReason ?? "")}</td></tr>`
    )
    .join("");

  const carryOverRows = view.carryOvers
    .map(
      (carryOver) =>
        `<tr><td class="nowrap">${carryOver.direction === "in" ? "Into this placement" : "Out of this placement"}</td><td class="num">${escapeHtml(formatStudentMinutes(carryOver.minutes))}</td><td class="text">${escapeHtml(carryOver.relatedPlacement === null ? "Not linked" : `${carryOver.relatedPlacement.companyName} · ${carryOver.relatedPlacement.positionTitle}`)}</td><td class="nowrap">${escapeHtml(carryOver.statusLabel)}</td><td class="nowrap">${escapeHtml(carryOver.decidedAt === null ? "Not recorded" : formatStudentDateTime(carryOver.decidedAt))}</td><td class="text">${escapeHtml(sanitizeExportText(carryOver.reason))}</td><td class="text">${escapeHtml(sanitizeExportText(carryOver.reviewerName ?? "Not recorded"))}</td></tr>`
    )
    .join("");

  const changeRows = view.changes
    .map(
      (change) =>
        `<tr><td class="nowrap">${escapeHtml(change.typeLabel)}</td><td class="nowrap">${escapeHtml(change.statusLabel)}</td><td class="text">${escapeHtml(change.placement.companyName)}</td><td class="text">${escapeHtml(change.resultingPlacement === null ? "Not linked" : change.resultingPlacement.companyName)}</td><td class="num">${escapeHtml(change.carryOverMinutesApproved === null ? "" : formatStudentMinutes(change.carryOverMinutesApproved))}</td><td class="nowrap">${escapeHtml(change.decidedAt === null ? "Not recorded" : formatStudentDateTime(change.decidedAt))}</td><td class="text">${escapeHtml(sanitizeExportText(change.reason))}</td><td class="text">${escapeHtml(sanitizeExportText(change.reviewerName ?? "Not recorded"))}</td></tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(placement.companyName)} · OJT summary</title>
<style>
@font-face{font-family:"IBM Plex Sans";src:url("/fonts/ibm-plex-sans-400.woff2") format("woff2");font-weight:400;font-style:normal}
@font-face{font-family:"IBM Plex Sans";src:url("/fonts/ibm-plex-sans-600.woff2") format("woff2");font-weight:600;font-style:normal}
@font-face{font-family:"IBM Plex Mono";src:url("/fonts/ibm-plex-mono-400.ttf") format("truetype");font-weight:400;font-style:normal}
@page{margin:16mm}
*{box-sizing:border-box}
body{margin:0;padding:32px;background:white;color:black;font-family:"IBM Plex Sans",Arial,sans-serif;font-size:14px;line-height:1.5;overflow-wrap:break-word}
main{max-width:960px;margin:0 auto}
header{border-bottom:2px solid black;padding-bottom:16px;margin-bottom:24px}
h1{font-size:24px;line-height:1.25;margin:0}
h2{font-size:17px;line-height:1.3;margin:28px 0 10px}
p{margin:6px 0}
.meta{color:${cssHex("333")}}
.label{font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
.table-wrap{width:100%;max-width:100%;overflow-x:auto}
table{width:100%;border-collapse:collapse;margin-top:8px}
th,td{border:1px solid ${cssHex("bbb")};padding:6px 8px;text-align:left;vertical-align:top;overflow-wrap:normal}
thead th{background:${cssHex("f2f2f2")};font-size:12px;white-space:nowrap}
tbody th{font-weight:400;width:32%;background:${cssHex("fafafa")}}
.nowrap{white-space:nowrap}
.text{overflow-wrap:break-word}
.num{font-family:"IBM Plex Mono",monospace;font-variant-numeric:tabular-nums;white-space:nowrap}
.note{border:1px solid ${cssHex("bbb")};padding:10px 12px;margin-top:12px}
.empty{color:${cssHex("333")};font-style:italic}
@media print{body{padding:0}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}.table-wrap{overflow:visible}}
</style>
</head>
<body>
<main>
<header>
<p class="label">Catalyst OJT summary</p>
<h1>${escapeHtml(placement.companyName)}</h1>
<p>${escapeHtml(placement.positionTitle)} · ${escapeHtml(placement.statusLabel)} · ${escapeHtml(placement.sourceLabel)}</p>
<p class="meta">${escapeHtml(view.studentName)} · ${escapeHtml(placement.programName)} (${escapeHtml(placement.programCode)})${placement.sectionName === null ? "" : ` · ${escapeHtml(placement.sectionName)}`}</p>
<p class="meta">School record summary. Not the company-issued certificate.</p>
</header>
<section>
<h2>Placement details</h2>
<div class="table-wrap"><table><tbody>
${rowHtml("Adviser", placement.adviserName || "Not set")}
${rowHtml("Supervisor", view.supervisorName ?? "Not set")}
${rowHtml("Supervisor contact", view.supervisorContact ?? "Not set")}
${rowHtml("Official start date", formatStudentDate(placement.officialStartDate))}
${rowHtml("Official completion date", formatStudentDate(placement.officialCompletionDate))}
${rowHtml("Completion recorded", formatStudentDateTime(view.completedAt))}
${rowHtml("Deployed", formatStudentDateTime(view.deployedAt))}
${rowHtml("Ended", formatStudentDateTime(view.endedAt))}
${rowHtml("End reason", view.endReason ?? "Not set")}
${rowHtml("Schedule", view.schedule ?? "Not set")}
${rowHtml("Work location", view.workLocation ?? "Not set")}
${rowHtml("Work arrangement", view.workArrangement ?? "Not set")}
</tbody></table></div>
</section>
<section>
<h2>Official hours and completion</h2>
<div class="table-wrap"><table><tbody>
${rowHtml("Approved time records", formatStudentMinutes(view.hours.approvedMinutes))}
${rowHtml("Authorized carry-over", formatStudentMinutes(view.hours.carryOverMinutes))}
${rowHtml("Official total", formatStudentMinutes(view.hours.officialMinutes))}
${rowHtml("Target snapshot", minutesValue(view.hours.targetMinutes))}
${rowHtml("Remaining", minutesValue(view.hours.remainingMinutes))}
${rowHtml("Approved excess", formatStudentMinutes(view.hours.excessMinutes))}
${rowHtml("Pending approval (not counted)", formatStudentMinutes(view.hours.pendingMinutes))}
${rowHtml("Progress", view.hours.progressPercent === null ? "Not set" : `${view.hours.progressPercent}%`)}
${rowHtml("Completion state", view.completion.label)}
${rowHtml("Completion detail", view.completion.detail)}
</tbody></table></div>
<p class="note">${escapeHtml(view.completion.note)}</p>
</section>
<section>
<h2>Company-issued Certificate of Completion</h2>
<p class="meta">This company-issued certificate is separate from the school record summary.</p>
${physicalHtml}
${certificateHtml}
</section>
<section>
<h2>Final evidence and requirement statuses</h2>
${finalEvidenceRows.length > 0 ? `<div class="table-wrap"><table><thead><tr><th>Requirement</th><th>Stage</th><th>Type</th><th>Status</th><th>Submitted</th><th>Reviewed</th><th>Feedback</th><th>File</th></tr></thead><tbody>${finalEvidenceRows}</tbody></table></div>` : `<p class="empty">No requirement submissions are on file for this placement yet.</p>`}
</section>
<section>
<h2>Weekly breakdown</h2>
<div class="table-wrap"><table><thead><tr><th>Week</th><th>Dates</th><th>Approved</th><th>Pending</th><th>Excluded</th><th>Weekly report</th></tr></thead><tbody>${weekRows}</tbody></table></div>
</section>
<section>
<h2>Daily time records</h2>
<div class="table-wrap"><table><thead><tr><th>Work date</th><th>Time in</th><th>Time out</th><th>Break</th><th>Rendered</th><th>Status</th><th>Counted</th><th>Review note</th></tr></thead><tbody>${dailyRows}</tbody></table></div>
</section>
<section>
<h2>Time record corrections</h2>
${correctionRows.length > 0 ? `<div class="table-wrap"><table><thead><tr><th>Work date</th><th>Original record</th><th>Replacement record</th><th>Review note</th></tr></thead><tbody>${correctionRows}</tbody></table></div>` : `<p class="empty">No time record corrections for this placement.</p>`}
</section>
<section>
<h2>Carry-over</h2>
${carryOverRows.length > 0 ? `<div class="table-wrap"><table><thead><tr><th>Direction</th><th>Minutes</th><th>Related placement</th><th>Status</th><th>Decided</th><th>Reason</th><th>Reviewer</th></tr></thead><tbody>${carryOverRows}</tbody></table></div>` : `<p class="empty">No carry-over is counted for this placement.</p>`}
</section>
<section>
<h2>Placement changes</h2>
${changeRows.length > 0 ? `<div class="table-wrap"><table><thead><tr><th>Type</th><th>Status</th><th>Placement</th><th>Resulting placement</th><th>Carry-over</th><th>Decided</th><th>Reason</th><th>Reviewer</th></tr></thead><tbody>${changeRows}</tbody></table></div>` : `<p class="empty">No placement changes recorded for this placement.</p>`}
</section>
</main>
</body>
</html>
`;
};
