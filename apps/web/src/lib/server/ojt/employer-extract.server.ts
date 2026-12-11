import type { Actor } from "@catalyst-v2/core/identity";

import { manilaDateTimeToIso, toManilaDateInput } from "#lib/ojt/manila.js";

import { getOwnCompany, saveOwnCompany } from "./employer.server.js";
import {
  closeOwnPosting,
  getCompanyApplication,
  getOwnPosting,
  publishOwnPosting,
  reopenOwnPosting,
  reviewCompanyApplication,
  saveOwnPosting,
  scheduleInterview,
  sendOffer,
} from "./marketplace.server.js";
import type { PostingFields } from "./marketplace.server.js";
import type { OjtFailure, OjtResult } from "./result.server.js";

/**
 * Logic re-extracted from deleted route server files (UI removal audit).
 * Sources:
 *  - (employer)/employer/company/+page.server.ts
 *  - (employer)/employer/applications/[id]/+page.server.ts
 *  - (employer)/employer/postings/+page.server.ts
 *  - (employer)/employer/postings/[id]/+page.server.ts
 * The marketplace/employer services delegate straight to core; the
 * "already in this state / already saved" no-op guards below were unique
 * to the route actions and are not in those services or in core.
 */

const failure = (code: OjtFailure["code"], message: string): OjtFailure => ({
  code,
  message,
});

export type ChangedResult<T = null> =
  | { changed: true; ok: true; value: T }
  | { changed: false; ok: true; value: T }
  | { failure: OjtFailure; ok: false };

// --- Company ---------------------------------------------------------------

/** company save: identical name/address/contactEmail is a no-op. */
export const saveEmployerCompanyIfChanged = async (
  actor: Actor,
  values: { address: string; contactEmail: string; name: string }
): Promise<ChangedResult<null>> => {
  const current = await getOwnCompany({ actor });
  if (
    current.ok &&
    current.value.name === values.name &&
    current.value.address === values.address &&
    (current.value.contactEmail ?? "") === values.contactEmail
  ) {
    return { changed: false, ok: true, value: null };
  }

  const saved = await saveOwnCompany({ actor, ...values });
  if (!saved.result.ok) {
    // Preserve the duplicate-company mapping from the route: the service
    // already builds the CONFLICT failure; surface its message as-is.
    return {
      failure: saved.result.failure as OjtFailure,
      ok: false,
    };
  }
  return { changed: true, ok: true, value: null };
};

// --- Applications ----------------------------------------------------------

export const scheduleEmployerInterviewIfChanged = async (
  actor: Actor,
  input: {
    applicationId: string;
    mode: string;
    notes: string;
    scheduledAtLocal: string;
  }
): Promise<ChangedResult<unknown>> => {
  const scheduledAt = manilaDateTimeToIso(input.scheduledAtLocal);
  if (scheduledAt === null) {
    return {
      failure: failure("VALIDATION", "Pick the interview date and time."),
      ok: false,
    };
  }
  const notes = input.notes.trim();
  const current = await getCompanyApplication({
    actor,
    applicationId: input.applicationId,
  });
  if (
    current.ok &&
    current.value.interview?.scheduledAt === scheduledAt &&
    current.value.interview.mode === input.mode &&
    (current.value.interview.notes ?? "") === notes
  ) {
    return { changed: false, ok: true, value: null };
  }
  const result = await scheduleInterview({
    actor,
    applicationId: input.applicationId,
    mode: input.mode as Parameters<typeof scheduleInterview>[0]["mode"],
    notes: notes.length > 0 ? notes : null,
    scheduledAt,
  });
  if (!result.ok) {
    return { failure: result.failure, ok: false };
  }
  return { changed: true, ok: true, value: result.value };
};

export const sendEmployerOfferIfOpen = async (
  actor: Actor,
  input: { applicationId: string; responseDeadline: string }
): Promise<ChangedResult<{ offerId: string }>> => {
  const current = await getCompanyApplication({
    actor,
    applicationId: input.applicationId,
  });
  if (current.ok && current.value.offerStatus === "open") {
    return { changed: false, ok: true, value: { offerId: "" } };
  }
  const result = await sendOffer({ actor, ...input });
  if (!result.ok) {
    return {
      failure: ("failure" in result ? result.failure : undefined) as OjtFailure,
      ok: false,
    };
  }
  return { changed: true, ok: true, value: { offerId: result.value.offerId } };
};

export const reviewEmployerApplicationIfChanged = async (
  actor: Actor,
  input: { applicationId: string; note: string; status: string }
): Promise<ChangedResult<unknown>> => {
  const note = input.note.trim();
  const current = await getCompanyApplication({
    actor,
    applicationId: input.applicationId,
  });
  if (
    current.ok &&
    current.value.status === input.status &&
    (current.value.nextStepNote ?? "") === note
  ) {
    return { changed: false, ok: true, value: null };
  }
  const result = await reviewCompanyApplication({
    actor,
    applicationId: input.applicationId,
    note: note.length > 0 ? note : null,
    status: input.status as Parameters<typeof reviewCompanyApplication>[0]["status"],
  });
  if (!result.ok) {
    return { failure: result.failure, ok: false };
  }
  return { changed: true, ok: true, value: result.value };
};

// --- Postings --------------------------------------------------------------

export const samePostingFields = (
  current: {
    conditions: string | null;
    description: string;
    endsAt: string;
    location: string;
    slots: number;
    startsAt: string;
    title: string;
    workMode: string;
    applicationDeadline: string;
  },
  fields: PostingFields
) =>
  current.title === fields.title &&
  current.location === fields.location &&
  current.description === fields.description &&
  (current.conditions ?? "") === (fields.conditions ?? "") &&
  current.workMode === fields.workMode &&
  current.slots === fields.slots &&
  toManilaDateInput(current.startsAt) === toManilaDateInput(fields.startsAt) &&
  toManilaDateInput(current.endsAt) === toManilaDateInput(fields.endsAt) &&
  toManilaDateInput(current.applicationDeadline) ===
    toManilaDateInput(fields.applicationDeadline);

/** postings/[id] update: identical posting is a no-op. */
export const updateEmployerPostingIfChanged = async (
  actor: Actor,
  postingId: string,
  fields: PostingFields
): Promise<ChangedResult<{ postingId: string }>> => {
  const current = await getOwnPosting({ actor, postingId });
  if (current.ok && samePostingFields(current.value, fields)) {
    return { changed: false, ok: true, value: { postingId } };
  }
  const result = await saveOwnPosting({ actor, fields, postingId });
  if (!result.ok) {
    return {
      failure: ("failure" in result ? result.failure : undefined) as OjtFailure,
      ok: false,
    };
  }
  return { changed: true, ok: true, value: result.value };
};

export const closeEmployerPostingIfChanged = async (
  actor: Actor,
  postingId: string,
  reason: string
): Promise<ChangedResult<unknown>> => {
  const current = await getOwnPosting({ actor, postingId });
  if (
    current.ok &&
    current.value.status === "closed" &&
    current.value.closeReason === reason
  ) {
    return { changed: false, ok: true, value: null };
  }
  const result = await closeOwnPosting({ actor, postingId, reason });
  if (!result.ok) {
    return { failure: result.failure, ok: false };
  }
  return { changed: true, ok: true, value: result.value };
};

export const publishEmployerPostingIfNotPublished = async (
  actor: Actor,
  postingId: string
): Promise<ChangedResult<unknown>> => {
  const current = await getOwnPosting({ actor, postingId });
  if (current.ok && current.value.status === "published") {
    return { changed: false, ok: true, value: null };
  }
  const result = await publishOwnPosting({ actor, postingId });
  if (!result.ok) {
    return { failure: result.failure, ok: false };
  }
  return { changed: true, ok: true, value: result.value };
};

export const reopenEmployerPostingIfNotPublished = async (
  actor: Actor,
  postingId: string
): Promise<ChangedResult<unknown>> => {
  const current = await getOwnPosting({ actor, postingId });
  if (current.ok && current.value.status === "published") {
    return { changed: false, ok: true, value: null };
  }
  const result = await reopenOwnPosting({ actor, postingId });
  if (!result.ok) {
    return { failure: result.failure, ok: false };
  }
  return { changed: true, ok: true, value: result.value };
};

export type { OjtResult };
