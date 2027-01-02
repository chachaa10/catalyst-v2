import {
  createTerm,
  createTermSchema,
  listTermRanges,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { formatDate, formatStatus } from "#lib/features/admin/format.ts";
import { failWith, formRecord } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import {
  humanizeError,
  humanizeFieldErrors,
} from "#lib/server/error-message.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const termFieldLabels = {
  endsAt: "Enter an end date.",
  semester: "Choose a semester: First Semester, Second Semester, or Mid Year.",
  startsAt: "Enter a start date.",
  state: "Choose a state: Planned.",
} satisfies Record<string, string>;

const termFieldOrder = ["startsAt", "endsAt", "semester", "state"] as const;

const failWithTermFieldErrors = (cause: unknown) => {
  const fieldErrors = humanizeFieldErrors(cause, termFieldLabels);

  const ordered = termFieldOrder.flatMap((field) => {
    const sentence = fieldErrors[field];

    return sentence === undefined || sentence === "" ? [] : [sentence];
  });

  const known = new Set<string>(termFieldOrder);

  const extra = Object.entries(fieldErrors)
    .filter(([field]) => !known.has(field))
    .map(([, sentence]) => sentence);

  const sentences = [...ordered, ...extra];

  return fail(400, {
    error: sentences.join(" ") || humanizeError(cause),
    fieldErrors,
  });
};

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const deferred = (async () => {
    const result = await runServerEffect(listTermRanges({ actor }));

    return { termRanges: result.ok ? result.value : [] };
  })();

  return { deferred };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(createTermSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failWithTermFieldErrors(decoded.error);
    }

    const result = await runServerEffect(
      createTerm({
        actor,
        endsAt: decoded.value.endsAt,
        semester: decoded.value.semester,
        startsAt: decoded.value.startsAt,
        state: decoded.value.state,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `Term ${result.value.name} (${result.value.code}) created.`,
      {
        changes: [
          `Semester: ${formatStatus(result.value.semester)}`,
          `Start date: ${formatDate(result.value.startsAt)}`,
          `End date: ${formatDate(result.value.endsAt)}`,
          `State: ${formatStatus(result.value.state)}`,
        ],
        link: { href: `/admin/terms/${result.value.id}`, label: "View term" },
        title: "Term created",
      }
    );

    return redirect(307, "/admin/terms");
  },
} satisfies Actions;
