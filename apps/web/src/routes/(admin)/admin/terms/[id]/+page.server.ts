import {
  archiveRecordSchema,
  archiveTerm,
  getTerm,
  listTermRanges,
  restoreRecordSchema,
  restoreTerm,
  setTermState,
  setTermStateSchema,
  updateTerm,
  updateTermSchema,
} from "@catalyst-v2/core/academics";
import type { TermDetail, TermSemester } from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import { formatDate, formatStatus } from "#lib/features/admin/format.ts";
import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  humanizeError,
  humanizeFieldErrors,
} from "#lib/server/error-message.server.ts";
import { decide, field, setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface TermFact {
  archived: boolean;
  code: string;
  courseCount: number;
  createdAt: string;
  endsAt: string;
  endsDate: string;
  id: string;
  name: string;
  sectionCount: number;
  semester: TermSemester;
  startsAt: string;
  startsDate: string;
  state: string;
  studentCount: number;
  updatedAt: string;
}

const termFactOf = (term: TermDetail) => {
  const fact: TermFact = {
    archived: term.archivedAt !== null,
    code: term.code,
    courseCount: term.courseCount,
    createdAt: term.createdAt.toISOString(),
    endsAt: term.endsAt.toISOString(),
    endsDate: term.endsAt.toISOString().slice(0, 10),
    id: term.id,
    name: term.name,
    sectionCount: term.sectionCount,
    semester: term.semester,
    startsAt: term.startsAt.toISOString(),
    startsDate: term.startsAt.toISOString().slice(0, 10),
    state: term.state,
    studentCount: term.studentCount,
    updatedAt: term.updatedAt.toISOString(),
  };

  return fact;
};

const updateTermFieldLabels = {
  endsAt: "Enter an end date.",
  semester: "Choose a semester: First Semester, Second Semester, or Mid Year.",
  startsAt: "Enter a start date.",
} satisfies Record<string, string>;

const termStateFieldLabels = {
  state: "Choose a state: Planned, Active, or Closed.",
} satisfies Record<string, string>;

const failWithFieldErrors = (
  cause: unknown,
  labels: Record<string, string>,
  order: readonly string[]
) => {
  const fieldErrors = humanizeFieldErrors(cause, labels);

  const ordered = order.flatMap((name) => {
    const sentence = fieldErrors[name];

    return sentence === undefined || sentence === "" ? [] : [sentence];
  });

  const known = new Set(order);

  const extra = Object.entries(fieldErrors)
    .filter(([name]) => !known.has(name))
    .map(([, sentence]) => sentence);

  const sentences = [...ordered, ...extra];

  return fail(400, {
    error: sentences.join(" ") || humanizeError(cause),
    fieldErrors,
  });
};

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const result = await runServerEffect(getTerm({ actor, id: params.id }));

  let term: ReadResult<TermFact>;

  if (!result.ok) {
    term = readOf(result);
  } else if (result.value === null) {
    term = { message: "Term not found.", ok: false };
  } else {
    term = { ok: true, value: termFactOf(result.value) };
  }

  const ranges = await runServerEffect(listTermRanges({ actor }));

  return {
    term,
    termRanges: ranges.ok ? ranges.value : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  update: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(updateTermSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failWithFieldErrors(decoded.error, updateTermFieldLabels, [
        "startsAt",
        "endsAt",
        "semester",
      ]);
    }

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getTerm({ actor, id: params.id })),
        changes: (before, after) =>
          before === null
            ? []
            : [
                field("Name", before.name, after.name),
                field("Code", before.code, after.code),
                field(
                  "Semester",
                  formatStatus(before.semester),
                  formatStatus(after.semester)
                ),
                field(
                  "Start date",
                  formatDate(before.startsAt),
                  formatDate(after.startsAt)
                ),
                field(
                  "End date",
                  formatDate(before.endsAt),
                  formatDate(after.endsAt)
                ),
              ],
        cookies,
        noChangesText: (after) =>
          `Term ${after.name} (${after.code}) saved with no changes.`,
        text: (after) => `Term ${after.name} (${after.code}) updated.`,
        title: "Term updated",
        write: updateTerm({
          actor,
          endsAt: decoded.value.endsAt,
          id: params.id,
          semester: decoded.value.semester,
          startsAt: decoded.value.startsAt,
        }),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

    return redirect(307, `/admin/terms/${outcome.value.id}`);
  },
  state: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(setTermStateSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWithFieldErrors(decoded.error, termStateFieldLabels, [
        "state",
      ]);
    }

    const result = await runServerEffect(
      setTermState({
        actor,
        id: params.id,
        note: decoded.value.note ?? "",
        state: decoded.value.state,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `Term ${result.value.name} (${result.value.code}) is now ${formatStatus(result.value.state)}.`,
      {
        changes: [`State: ${formatStatus(decoded.value.state)}`],
        title: "Term state updated",
      }
    );

    return redirect(307, `/admin/terms/${params.id}`);
  },
  archive: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(archiveRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      archiveTerm({ actor, id: params.id, reason: decoded.value.reason })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `Term ${result.value.name} (${result.value.code}) archived. It no longer appears in active terms.`,
      { title: "Term archived" }
    );

    return redirect(307, `/admin/terms/${params.id}`);
  },
  restore: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeEffect(restoreRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      restoreTerm({
        actor,
        id: params.id,
        reason: decoded.value.reason ?? "Restored by an admin.",
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `Term ${result.value.name} (${result.value.code}) restored. It appears in terms again.`,
      { title: "Term restored" }
    );

    return redirect(307, `/admin/terms/${params.id}`);
  },
} satisfies Actions;
