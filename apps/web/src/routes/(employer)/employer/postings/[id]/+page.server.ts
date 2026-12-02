import { postingFormSchema } from "@catalyst-v2/core/internships/contract";
import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { manilaDateToIso, toManilaDateInput } from "#lib/ojt/manila.js";
import { postingFormValuesOf } from "#lib/ojt/posting-form.js";
import {
  closeOwnPosting,
  getOwnPosting,
  publishOwnPosting,
  reopenOwnPosting,
  saveOwnPosting,
} from "#lib/server/ojt/marketplace.server.js";

import {
  employerActor,
  guardCompany,
  invalid,
  outcome,
} from "../../employer-action.server.js";
import { readPosting } from "../../employer-reads.server.js";
import { employerScopeOf } from "../../employer-scope.js";
import { closePostingDraftSchema } from "../schemas.js";
import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();
  return {
    ...(await readPosting(actor, params.id)),
    scope: employerScopeOf(actor),
  };
}) satisfies PageServerLoad;

const failed = (message: string, values?: Record<string, string>) =>
  fail(400, { error: message, kept: true, values });

const postingFromForm = (body: FormData) => {
  const startsAt = manilaDateToIso(String(body.get("startsAt") ?? ""));
  const endsAt = manilaDateToIso(String(body.get("endsAt") ?? ""));
  const applicationDeadline = manilaDateToIso(
    String(body.get("applicationDeadline") ?? "")
  );
  if (!startsAt || !endsAt || !applicationDeadline) {
    return {
      message: "Enter the start date, the end date, and the deadline.",
      ok: false as const,
    };
  }
  const conditions = String(body.get("conditions") ?? "").trim();
  return {
    ok: true as const,
    value: {
      applicationDeadline,
      conditions: conditions.length > 0 ? conditions : null,
      description: String(body.get("description") ?? ""),
      endsAt,
      location: String(body.get("location") ?? ""),
      programId: String(body.get("programId") ?? ""),
      slots: Number(body.get("slots") ?? "1"),
      startsAt,
      title: String(body.get("title") ?? ""),
      workMode: String(body.get("workMode") ?? "onsite"),
    },
  };
};

export const actions = {
  close: async ({ locals, params, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    const values = {
      postingId: params.id,
      reason: String(body.get("reason") ?? ""),
    };
    const parsed = closePostingDraftSchema.safeParse(values);
    if (!parsed.success) {
      return invalid(
        "State the reason in 5 characters or more.",
        values,
        z.flattenError(parsed.error).fieldErrors as Record<string, string[]>
      );
    }
    const current = await getOwnPosting({ actor, postingId: params.id });
    if (
      current.ok &&
      current.value.status === "closed" &&
      current.value.closeReason === parsed.data.reason
    ) {
      return outcome(false, { message: "The posting is already closed." });
    }
    const result = await closeOwnPosting({
      actor,
      postingId: params.id,
      reason: parsed.data.reason,
    });
    if (!result.ok) {
      return failed(result.failure.message);
    }
    return outcome(true, {
      data: result.value,
      message: "The posting is closed. The reason stays on record.",
    });
  },
  publish: async ({ locals, params, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    const current = await getOwnPosting({ actor, postingId: params.id });
    if (current.ok && current.value.status === "published") {
      return outcome(false, { message: "The posting is already published." });
    }
    const result = await publishOwnPosting({ actor, postingId: params.id });
    if (!result.ok) {
      // The core names the exact block. The draft stays a draft.
      return failed(result.failure.message);
    }
    return outcome(true, {
      data: result.value,
      message: "The posting is published. Students see it in their program.",
    });
  },
  reopen: async ({ locals, params, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    const current = await getOwnPosting({ actor, postingId: params.id });
    if (current.ok && current.value.status === "published") {
      return outcome(false, { message: "The posting is already open." });
    }
    const result = await reopenOwnPosting({ actor, postingId: params.id });
    if (!result.ok) {
      return failed(result.failure.message);
    }
    return outcome(true, {
      data: result.value,
      message: "The posting is open again.",
    });
  },
  update: async ({ locals, params, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);
    // A failed save keeps the fields that the employer typed.
    const values: Record<string, string> = { ...postingFormValuesOf(body) };
    const posted = postingFromForm(body);
    if (!posted.ok) {
      return invalid(posted.message, values);
    }
    const parsed = postingFormSchema.safeParse(posted.value);
    if (!parsed.success) {
      return invalid(
        parsed.error.issues[0]?.message ?? "Check the posting fields.",
        values,
        z.flattenError(parsed.error).fieldErrors as Record<string, string[]>
      );
    }
    const current = await getOwnPosting({ actor, postingId: params.id });
    if (
      current.ok &&
      current.value.title === parsed.data.title &&
      current.value.location === parsed.data.location &&
      current.value.description === parsed.data.description &&
      (current.value.conditions ?? "") === (parsed.data.conditions ?? "") &&
      current.value.workMode === parsed.data.workMode &&
      current.value.slots === parsed.data.slots &&
      toManilaDateInput(current.value.startsAt) ===
        toManilaDateInput(parsed.data.startsAt) &&
      toManilaDateInput(current.value.endsAt) ===
        toManilaDateInput(parsed.data.endsAt) &&
      toManilaDateInput(current.value.applicationDeadline) ===
        toManilaDateInput(parsed.data.applicationDeadline)
    ) {
      return outcome(false, {
        message: "The posting is already saved. No changes made.",
      });
    }

    const result = await saveOwnPosting({
      actor,
      fields: parsed.data,
      postingId: params.id,
    });
    if (!result.ok) {
      return failed(result.failure.message, values);
    }
    return outcome(true, {
      data: result.value,
      message: "The posting is saved.",
    });
  },
} satisfies Actions;
