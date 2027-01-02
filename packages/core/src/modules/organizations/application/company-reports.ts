import { recordSensitiveRead } from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { authorizeOrganizations } from "./authorize";
import { organizationsForbiddenError } from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";
import type { CompanyReportFact } from "./ports/organizations-repository";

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

type ReportView = keyof typeof headings;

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

const columnsOf = (view: ReportView) => [
  "Company",
  "Verification status",
  ...headings[view],
];

const rowsOf = (view: ReportView, facts: readonly CompanyReportFact[]) =>
  facts.map((row) => {
    const values = {
      registry: [row.industry, row.location, row.source.replaceAll("_", " ")],
      verification: [row.reviews, row.approved],
      participation: [
        row.representatives,
        row.representatives ? "With representative" : "Without representative",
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

const prepareReport = Effect.fn("organizations.prepareCompanyReport")(
  function* prepareReport(input: Input, action: "read" | "export") {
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

    return {
      query: {
        actorId: actor.userId,
        institution: actor.scopeId,
        today,
        search: input.search?.trim() ?? "",
        industry: input.industry?.trim() ?? "",
        location: input.location?.trim() ?? "",
        status: input.status ?? "",
        presence: input.presence ?? "",
      },
      repo,
      view,
    };
  }
);

const readReport = Effect.fn("organizations.readCompanyReport")(
  function* readReport(input: Input, action: "read" | "export") {
    const { query, repo, view } = yield* prepareReport(input, action);
    const facts = yield* repo.companyReportFacts(query);

    if (!facts) {
      return yield* organizationsForbiddenError("action_not_allowed");
    }

    return {
      columns: columnsOf(view),
      rows: rowsOf(view, facts),
      title: companyReportViews[view],
    };
  }
);

export const previewCompanyReport = Effect.fn(
  "organizations.previewCompanyReport"
)(function* previewCompanyReport(input: Input) {
  const { query, repo, view } = yield* prepareReport(input, "read");

  const page = yield* repo.companyReportFactsPage({
    ...query,
    page: input.page ?? 1,
    size: 10,
  });

  if (!page) {
    return yield* organizationsForbiddenError("action_not_allowed");
  }

  return {
    columns: columnsOf(view),
    page: page.page,
    pageCount: page.pageCount,
    rows: rowsOf(view, page.rows),
    title: companyReportViews[view],
    total: page.total,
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
