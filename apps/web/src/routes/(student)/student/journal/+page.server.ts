import { fail } from "@sveltejs/kit";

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
    today: todayIso(),
  };
}) satisfies PageServerLoad;

export const actions = {
  delete: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const result = await deleteJournalEntry({
      actor,
      entryId: String(body.get("entryId") ?? ""),
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        errors: {} as Record<string, string[]>,
        message: result.failure.message,
      });
    }

    return {
      errors: {} as Record<string, string[]>,
      notice: "The note was deleted.",
    };
  },
  save: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();
    const entryId = String(body.get("entryId") ?? "");
    const parsed = journalEntrySchema.safeParse({
      body: body.get("body") ?? "",
      entryDate: body.get("entryDate") ?? "",
    });

    if (!parsed.success) {
      return fail(400, {
        errors: parsed.error.flatten().fieldErrors,
        message: "The note was not saved.",
        values: {
          body: String(body.get("body") ?? ""),
          entryDate: String(body.get("entryDate") ?? ""),
          entryId,
        },
      });
    }

    const result = await saveJournalEntry({
      actor,
      body: parsed.data.body,
      entryDate: parsed.data.entryDate,
      entryId: entryId.length > 0 ? entryId : null,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        errors: {} as Record<string, string[]>,
        message: result.failure.message,
      });
    }

    return {
      errors: {} as Record<string, string[]>,
      notice: "The note was saved. Only you can read it.",
    };
  },
} satisfies Actions;
