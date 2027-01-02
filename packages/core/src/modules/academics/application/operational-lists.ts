import type { Actor } from "@core/shared/actor";
import { buildWorkbook } from "@core/shared/workbook";
import { Effect } from "effect";

import {
  academicsForbiddenError,
  academicsNotFoundError,
} from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { getTerm } from "./terms";

interface ListInput {
  actor: Actor;
  term: string;
  kind: "enrollments" | "assignments";
  search: string;
}

const columnsFor = (kind: ListInput["kind"]) =>
  kind === "enrollments"
    ? ["Student ID", "Student", "Program", "Year level", "Section"]
    : ["Program code", "Program", "Adviser"];

export const readOperationalList = Effect.fn("academics.readOperationalList")(
  function* readOperationalList(input: ListInput) {
    const { actor, kind, search } = input;

    if (actor.role !== "admin") {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const term = yield* getTerm({ actor, id: input.term });

    if (!term || term.archivedAt !== null) {
      return yield* academicsNotFoundError("term");
    }

    yield* authorizeAcademics({
      actor,
      action: "read",
      resource: kind === "enrollments" ? "enrollment" : "section_course",
      targetType: "term",
      targetId: term.id,
    });
    const repo = yield* AcademicsRepository;
    const records = yield* repo.operationalRows(term.id, kind);
    const query = search.trim().toLowerCase();

    const columns = columnsFor(kind);

    return {
      term: term.name,
      columns,
      rows: records.filter((row) =>
        row.some((value) => value.toLowerCase().includes(query))
      ),
    };
  }
);

export const readOperationalListPage = Effect.fn(
  "academics.readOperationalListPage"
)(function* readOperationalListPage(
  input: ListInput & { page: number; size: number }
) {
  const { actor, kind, search } = input;

  if (actor.role !== "admin") {
    return yield* academicsForbiddenError("action_not_allowed");
  }

  const term = yield* getTerm({ actor, id: input.term });

  if (!term || term.archivedAt !== null) {
    return yield* academicsNotFoundError("term");
  }

  yield* authorizeAcademics({
    actor,
    action: "read",
    resource: kind === "enrollments" ? "enrollment" : "section_course",
    targetType: "term",
    targetId: term.id,
  });
  const repo = yield* AcademicsRepository;
  const page = yield* repo.operationalRowsPage(term.id, kind, search.trim(), {
    page: input.page,
    size: input.size,
  });

  return {
    term: term.name,
    columns: columnsFor(kind),
    ...page,
  };
});

const csvCell = (value: string) => {
  const safe = /^\s*[=+@-]/u.test(value) ? `'${value}` : value;

  return `"${safe.replaceAll('"', '""')}"`;
};

export const exportOperationalList = Effect.fn(
  "academics.exportOperationalList"
)(function* exportOperationalList(
  input: ListInput & { format: "csv" | "xlsx" }
) {
  yield* authorizeAcademics({
    actor: input.actor,
    action: "export",
    resource: "report",
    targetType: "term",
    targetId: input.term,
  });
  const list = yield* readOperationalList(input);

  const cells = [
    ["Term", ...list.columns],
    ...list.rows.map((row) => [list.term, ...row]),
  ];

  return input.format === "xlsx"
    ? buildWorkbook(cells)
    : new TextEncoder().encode(
        cells.map((row) => row.map(csvCell).join(",")).join("\r\n")
      );
});
