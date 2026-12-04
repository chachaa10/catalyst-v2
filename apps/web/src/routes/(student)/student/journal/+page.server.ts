import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { journalEntrySchema } from "#lib/ojt/journal-schema.js";
import { todayIso } from "#lib/ojt/week.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  deleteJournalEntry,
  getOwnPlacement,
  listOwnJournal,
  ojtFailureStatus,
  saveJournalEntry,
} from "#lib/server/ojt/gateway.server.js";

import type { Actions, PageServerLoad } from "./$types";
import type { JournalFailure, JournalOutcome } from "./journal-data.js";

const field = (form: FormData, name: string) => {
  const parsed = z.string().safeParse(form.get(name));

  return parsed.success ? parsed.data : "";
};

const fieldErrorsOf = (failure: z.ZodError) => {
  const tree: {
    errors: string[];
    properties?: Record<string, { errors: string[] }>;
  } = z.treeifyError(failure);

  const errors: Record<string, string[]> = {};

  for (const [name, branch] of Object.entries(tree.properties ?? {})) {
    errors[name] = branch.errors;
  }

  return errors;
};

const failureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const internalFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} as const;

const unchanged = (id: string) =>
  ({
    id,
    kind: "saved",
    status: "unchanged",
  }) satisfies JournalOutcome;

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [journal, placement] = await Promise.all([
    listOwnJournal({ actor }),
    getOwnPlacement({ actor }),
  ]);

  return {
    journal,
    placement: "failure" in placement ? null : placement.value,
    placementFailure: "failure" in placement ? placement.failure : null,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    today: todayIso(),
  };
}) satisfies PageServerLoad;

const readActor = async (locals: App.Locals, request: Request) => {
  const actor = await actorForRequest(locals.session, "student");
  const form = await request.formData();

  if (form.get("assignment") !== actor.assignmentId) {
    error(403, "The active role changed. Reopen the journal.");
  }

  return { actor, form };
};

export const actions = {
  delete: async ({ locals, request }) => {
    const { actor, form } = await readActor(locals, request);
    const entryId = field(form, "entryId");
    const result = await deleteJournalEntry({ actor, entryId });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : internalFailure;

      return fail(ojtFailureStatus(failure), {
        error: failure.message,
      } satisfies JournalFailure);
    }

    return {
      outcome: {
        entry: null,
        id: entryId,
        kind: "deleted",
        status: "changed",
      } satisfies JournalOutcome,
    };
  },
  save: async ({ locals, request }) => {
    const { actor, form } = await readActor(locals, request);
    const entryId = field(form, "entryId");

    const values = {
      body: field(form, "body"),
      entryDate: field(form, "entryDate"),
      entryId,
    };

    const parsed = journalEntrySchema.safeParse({
      body: values.body,
      entryDate: values.entryDate,
    });

    if (!parsed.success) {
      return fail(400, {
        error: "The note was not saved.",
        errors: fieldErrorsOf(parsed.error),
        values,
      } satisfies JournalFailure);
    }

    if (entryId.length > 0) {
      const current = await listOwnJournal({ actor });

      const stored = current.ok
        ? current.value.find((row) => row.id === entryId)
        : undefined;

      if (
        stored &&
        stored.body === parsed.data.body &&
        stored.entryDate === parsed.data.entryDate
      ) {
        return { outcome: unchanged(entryId) };
      }
    }

    const result = await saveJournalEntry({
      actor,
      body: parsed.data.body,
      entryDate: parsed.data.entryDate,
      entryId: entryId.length > 0 ? entryId : null,
    });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : internalFailure;

      return fail(ojtFailureStatus(failure), {
        error: failure.message,
        values,
      } satisfies JournalFailure);
    }

    const savedId = z.string().safeParse(result.value.id);

    return {
      outcome: {
        entry: result.value,
        id: savedId.success ? savedId.data : "",
        kind: "saved",
        status: "changed",
      } satisfies JournalOutcome,
    };
  },
} satisfies Actions;
