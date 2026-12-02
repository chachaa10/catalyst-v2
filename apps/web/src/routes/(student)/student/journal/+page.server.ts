import { error, fail } from "@sveltejs/kit";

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

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

const unchanged = (id: string): JournalOutcome => ({
  id,
  kind: "saved",
  status: "unchanged",
});

/** STU-WF-002 step 1. A private note. The journal is not evidence of hours. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [journal, placement] = await Promise.all([
    listOwnJournal({ actor }),
    getOwnPlacement({ actor }),
  ]);

  return {
    journal,
    placement: placement.ok ? placement.value : null,
    placementFailure: placement.ok ? null : placement.failure,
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

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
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
        errors: parsed.error.flatten().fieldErrors,
        values,
      } satisfies JournalFailure);
    }

    // A save that repeats the stored text is a no-op. It writes no row and
    // leaves the cached list alone.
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

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        error: result.failure.message,
        values,
      } satisfies JournalFailure);
    }

    return {
      outcome: {
        entry: result.value,
        id: result.value.id,
        kind: "saved",
        status: "changed",
      } satisfies JournalOutcome,
    };
  },
} satisfies Actions;
