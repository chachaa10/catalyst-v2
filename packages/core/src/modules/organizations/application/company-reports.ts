import { recordSensitiveRead } from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { authorizeOrganizations } from "./authorize";
import { organizationsForbiddenError } from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const companyReportViews = {
  registry: "Company registry",
  verification: "Verification performance",
  participation: "Company participation",
  postings: "Internship postings",
  recruitment: "Recruitment",
  compliance: "Document compliance",
  moa: "MOA monitoring",
};

const isView = Schema.is(
  Schema.Literals([
    "registry",
    "verification",
    "participation",
    "postings",
    "recruitment",
    "compliance",
    "moa",
  ])
);

const headings = {
  registry: ["Industry", "Location", "Source"],
  verification: ["Reviews", "Approvals"],
  participation: ["Representatives", "Participation"],
  postings: ["Postings", "Published"],
  recruitment: ["Applications", "Offers accepted"],
  compliance: ["Current documents", "Accepted"],
  moa: ["Shared agreements", "Currently covered"],
};

interface Input {
  actor: Actor;
  view: string;
  page?: number;
  search?: string;
  industry?: string;
  location?: string;
  status?: string;
  presence?: string;
  columns?: string;
}

const readReport = Effect.fn("organizations.readCompanyReport")(
  function* readReport(input: Input, action: "read" | "export") {
    const { actor, view } = input;

    if (
      actor.role !== "auditor" ||
      actor.scopeType !== "institution" ||
      actor.scopeId === null ||
      !isView(view) ||
      input.columns !== undefined
    ) {
      return yield* organizationsForbiddenError("action_not_allowed");
    }

    yield* authorizeOrganizations({
      actor,
      action: "read",
      resource: "report",
      targetType: "company_report",
    });

    if (action === "export") {
      yield* authorizeOrganizations({
        actor,
        action,
        resource: "report",
        targetType: "company_report",
      });
    }

    const repo = yield* OrganizationsRepository;
    const today = yield* DateTime.nowAsDate;

    const facts = yield* repo.companyReportFacts({
      actorId: actor.userId,
      institution: actor.scopeId,
      today,
      search: input.search?.trim() ?? "",
      industry: input.industry?.trim() ?? "",
      location: input.location?.trim() ?? "",
    });

    if (!facts) {
      return yield* organizationsForbiddenError("action_not_allowed");
    }

    const rows = facts
      .filter(
        (row) =>
          ((input.status ?? "") === "" || input.status === row.status) &&
          ((input.presence ?? "") === "" ||
            input.presence === (row.representatives ? "with" : "without"))
      )
      .map((row) => {
        const values = {
          registry: [
            row.industry,
            row.location,
            row.source.replaceAll("_", " "),
          ],
          verification: [row.reviews, row.approved],
          participation: [
            row.representatives,
            row.representatives
              ? "With representative"
              : "Without representative",
          ],
          postings: [row.postings, row.published],
          recruitment: [row.applications, row.accepted],
          compliance: [row.documents, row.compliant],
          moa: [row.agreements, row.current],
        };

        return [
          row.name,
          row.status.replaceAll("_", " "),
          ...values[view].map(String),
        ];
      });

    return {
      columns: ["Company", "Verification status", ...headings[view]],
      rows,
      title: companyReportViews[view],
    };
  }
);

export const previewCompanyReport = Effect.fn(
  "organizations.previewCompanyReport"
)(function* previewCompanyReport(input: Input) {
  const report = yield* readReport(input, "read");
  const total = report.rows.length;
  const pageCount = Math.max(1, Math.ceil(total / 10));
  const page = Math.max(1, Math.min(input.page ?? 1, pageCount));

  return {
    ...report,
    page,
    pageCount,
    total,
    rows: report.rows.slice((page - 1) * 10, page * 10),
  };
});

const quote = (value: string) => {
  const safe = /^\s*[=+@-]/u.test(value) ? `'${value}` : value;

  return `"${safe.replaceAll('"', '""')}"`;
};

export const exportCompanyReport = Effect.fn(
  "organizations.exportCompanyReport"
)(function* exportCompanyReport(input: Input) {
  const report = yield* readReport(input, "export");

  const bytes = new TextEncoder().encode(
    [report.columns, ...report.rows]
      .map((row) => row.map(quote).join(","))
      .join("\r\n")
  );

  yield* recordSensitiveRead({
    actor: input.actor,
    read: "report_export",
    targetId: input.view,
    targetType: "company_report",
  });

  return { bytes, filename: `${input.view}.csv` };
});
