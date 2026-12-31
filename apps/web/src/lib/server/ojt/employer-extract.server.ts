import type {
  ApplicationStatus,
  InterviewMode,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";

import {
  manilaDateTimeToIso,
  toManilaDateInput,
} from "#lib/features/ojt/manila.js";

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
import type { OjtFailure } from "./result.server.js";

export { type OjtResult } from "./result.server.js";

const failure = (code: OjtFailure["code"], message: string) => ({
  code,
  message,
});

const ojtFailureCodes = [
  "CONFLICT",
  "DATABASE",
  "FORBIDDEN",
  "INTERNAL",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "UNAVAILABLE",
  "VALIDATION",
] as const;

const isOjtFailureCode = (code: string): code is OjtFailure["code"] =>
  ojtFailureCodes.some((candidate) => candidate === code);

const failureFrom = (result: {
  readonly failure?:
    | { readonly code: string; readonly message: string }
    | undefined;
  readonly ok: boolean;
}) => {
  const carried = result.failure;

  if (carried === undefined) {
    return failure("INTERNAL", "The request failed. Try again.");
  }

  return isOjtFailureCode(carried.code)
    ? ({ code: carried.code, message: carried.message } satisfies OjtFailure)
    : failure("INTERNAL", carried.message);
};

export type ChangedResult<T = null> =
  | { changed: true; ok: true; value: T }
  | { changed: false; ok: true; value: T }
  | { failure: OjtFailure; ok: false };

export const saveEmployerCompanyIfChanged = async (
  actor: Actor,
  values: { address: string; contactEmail: string; name: string }
) => {
  const current = await getOwnCompany({ actor });

  if (
    current.ok &&
    current.value.name === values.name &&
    current.value.address === values.address &&
    (current.value.contactEmail ?? "") === values.contactEmail
  ) {
    return { changed: false, ok: true, value: null } satisfies ChangedResult;
  }

  const saved = await saveOwnCompany({ actor, ...values });

  if (!saved.result.ok) {
    return {
      failure: failureFrom(saved.result),
      ok: false,
    } satisfies ChangedResult;
  }

  return { changed: true, ok: true, value: null } satisfies ChangedResult;
};

export const scheduleEmployerInterviewIfChanged = async (
  actor: Actor,
  input: {
    applicationId: string;
    mode: InterviewMode;
    notes: string;
    scheduledAtLocal: string;
  }
) => {
  const scheduledAt = manilaDateTimeToIso(input.scheduledAtLocal);

  if (scheduledAt === null) {
    return {
      failure: failure("VALIDATION", "Pick the interview date and time."),
      ok: false,
    } satisfies ChangedResult<unknown>;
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
    return {
      changed: false,
      ok: true,
      value: null,
    } satisfies ChangedResult<unknown>;
  }

  const result = await scheduleInterview({
    actor,
    applicationId: input.applicationId,
    mode: input.mode,
    notes: notes.length > 0 ? notes : null,
    scheduledAt,
  });

  if (!result.ok) {
    return {
      failure: result.failure,
      ok: false,
    } satisfies ChangedResult<unknown>;
  }

  return {
    changed: true,
    ok: true,
    value: result.value,
  } satisfies ChangedResult<unknown>;
};

export const sendEmployerOfferIfOpen = async (
  actor: Actor,
  input: { applicationId: string; responseDeadline: string }
) => {
  const current = await getCompanyApplication({
    actor,
    applicationId: input.applicationId,
  });

  if (current.ok && current.value.offerStatus === "open") {
    return {
      changed: false,
      ok: true,
      value: { offerId: "" },
    } satisfies ChangedResult<{ offerId: string }>;
  }

  const result = await sendOffer({ actor, ...input });

  if (!result.ok) {
    return {
      failure: failureFrom(result),
      ok: false,
    } satisfies ChangedResult<{ offerId: string }>;
  }

  return {
    changed: true,
    ok: true,
    value: { offerId: result.value.offerId },
  } satisfies ChangedResult<{ offerId: string }>;
};

export const reviewEmployerApplicationIfChanged = async (
  actor: Actor,
  input: { applicationId: string; note: string; status: ApplicationStatus }
) => {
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
    return {
      changed: false,
      ok: true,
      value: null,
    } satisfies ChangedResult<unknown>;
  }

  const result = await reviewCompanyApplication({
    actor,
    applicationId: input.applicationId,
    note: note.length > 0 ? note : null,
    status: input.status,
  });

  if (!result.ok) {
    return {
      failure: result.failure,
      ok: false,
    } satisfies ChangedResult<unknown>;
  }

  return {
    changed: true,
    ok: true,
    value: result.value,
  } satisfies ChangedResult<unknown>;
};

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

export const updateEmployerPostingIfChanged = async (
  actor: Actor,
  postingId: string,
  fields: PostingFields
) => {
  const current = await getOwnPosting({ actor, postingId });

  if (current.ok && samePostingFields(current.value, fields)) {
    return {
      changed: false,
      ok: true,
      value: { postingId },
    } satisfies ChangedResult<{ postingId: string }>;
  }

  const result = await saveOwnPosting({ actor, fields, postingId });

  if (!result.ok) {
    return {
      failure: failureFrom(result),
      ok: false,
    } satisfies ChangedResult<{ postingId: string }>;
  }

  return {
    changed: true,
    ok: true,
    value: result.value,
  } satisfies ChangedResult<{ postingId: string }>;
};

export const closeEmployerPostingIfChanged = async (
  actor: Actor,
  postingId: string,
  reason: string
) => {
  const current = await getOwnPosting({ actor, postingId });

  if (
    current.ok &&
    current.value.status === "closed" &&
    current.value.closeReason === reason
  ) {
    return {
      changed: false,
      ok: true,
      value: null,
    } satisfies ChangedResult<unknown>;
  }

  const result = await closeOwnPosting({ actor, postingId, reason });

  if (!result.ok) {
    return {
      failure: result.failure,
      ok: false,
    } satisfies ChangedResult<unknown>;
  }

  return {
    changed: true,
    ok: true,
    value: result.value,
  } satisfies ChangedResult<unknown>;
};

export const publishEmployerPostingIfNotPublished = async (
  actor: Actor,
  postingId: string
) => {
  const current = await getOwnPosting({ actor, postingId });

  if (current.ok && current.value.status === "published") {
    return {
      changed: false,
      ok: true,
      value: null,
    } satisfies ChangedResult<unknown>;
  }

  const result = await publishOwnPosting({ actor, postingId });

  if (!result.ok) {
    return {
      failure: result.failure,
      ok: false,
    } satisfies ChangedResult<unknown>;
  }

  return {
    changed: true,
    ok: true,
    value: result.value,
  } satisfies ChangedResult<unknown>;
};

export const reopenEmployerPostingIfNotPublished = async (
  actor: Actor,
  postingId: string
) => {
  const current = await getOwnPosting({ actor, postingId });

  if (current.ok && current.value.status === "published") {
    return {
      changed: false,
      ok: true,
      value: null,
    } satisfies ChangedResult<unknown>;
  }

  const result = await reopenOwnPosting({ actor, postingId });

  if (!result.ok) {
    return {
      failure: result.failure,
      ok: false,
    } satisfies ChangedResult<unknown>;
  }

  return {
    changed: true,
    ok: true,
    value: result.value,
  } satisfies ChangedResult<unknown>;
};
