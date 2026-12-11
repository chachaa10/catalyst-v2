import type { Actor } from "@catalyst-v2/core/identity";
import { z } from "zod";

import {
  checkFolderInput,
  folderFileProblem,
  folderSlotKinds,
  folderSlotMarkers,
} from "#lib/ojt/clearance.js";
import type { FolderSlotKey } from "#lib/ojt/clearance.js";
import type { WarWeekDetail } from "#lib/ojt/views.js";

import {
  getOwnApplication,
  listOwnApplications,
  respondToOwnOffer,
} from "./marketplace.server.js";
import type { OjtFailure, OjtResult, UploadedFile } from "./result.server.js";
import {
  deleteOwnFolderDraft,
  getOwnClearance,
  getOwnFolderDraft,
  getOwnWarWeek,
  listOwnJournal,
  listOwnWarWeeks,
  saveJournalEntry,
  saveOwnFolderDraft,
  submitClearance,
  submitNarrativeReport,
  submitSignedWar,
} from "./student.server.js";
import { readPdfFrom } from "./upload.server.js";
import { draftFormFrom, persistWarDraft } from "./war-draft.server.js";
import type { WarDraftInput } from "./war-draft.server.js";

/**
 * Logic re-extracted from deleted route server files (UI removal audit).
 * Sources:
 *  - (student)/student/placement/+page.server.ts
 *  - (student)/student/war/upload/+page.server.ts
 *  - (student)/student/war/[id]/+page.server.ts
 *  - (student)/student/applications/[id]/+page.server.ts
 *  - (student)/student/journal/+page.server.ts
 *  - (student)/student/records/+page.server.ts
 *  - (student)/student/postings/[id]/+page.server.ts
 * Core/service delegation (submitClearance, submitSignedWar, etc.) already
 * existed in student.server.ts / marketplace.server.ts; the items below are
 * the route-level guards and orchestration that were not in those services.
 */

const failure = (code: OjtFailure["code"], message: string): OjtFailure => ({
  code,
  message,
});

const asFailure = (value: unknown): OjtFailure =>
  typeof value === "object" && value !== null && "failure" in value
    ? (value as { failure: OjtFailure }).failure
    : failure("INTERNAL", "The request failed. Try again.");

export const folderTextSchema = z.object({
  outsideCompanyAddress: z.string().trim().max(200),
  outsideCompanyName: z.string().trim().max(200),
  route: z.enum(["portal", "outside", ""]),
});

export type FolderTextValues = z.infer<typeof folderTextSchema>;

export const applyConsentSchema = z.object({
  search: z.string().trim().max(120),
  consent: z.literal(
    "on",
    "Record the consent to share your resume and endorsement letter with this company."
  ),
});

const textField = (form: FormData, name: string) => {
  const parsed = z.string().safeParse(form.get(name));
  return parsed.success ? parsed.data : "";
};

// --- Initial folder (placement) -------------------------------------------

export type HeldDraft = Partial<Record<FolderSlotKey, string>>;

export const heldDraftOf = async (actor: Actor): Promise<HeldDraft> => {
  const result = await getOwnFolderDraft({ actor });
  if (!result.ok || result.value.draft === null) {
    return {};
  }
  const held: HeldDraft = {};
  for (const file of result.value.draft.files) {
    const slot = folderSlotMarkers.find(
      (row) => folderSlotKinds[row.field] === file.kind
    );
    if (slot) {
      held[slot.field] = file.documentId;
    }
  }
  return held;
};

export const keptSlotsOf = (
  body: FormData,
  held: HeldDraft
): FolderSlotKey[] =>
  folderSlotMarkers
    .filter(
      (row) => body.get(row.marker) === "draft" && held[row.field] !== undefined
    )
    .map((row) => row.field);

export const keptFileOf = (
  key: FolderSlotKey,
  files: Partial<Record<FolderSlotKey, UploadedFile>>,
  kept: readonly FolderSlotKey[],
  held: HeldDraft
) => {
  const file = files[key];
  if (file) {
    return file;
  }
  const documentId = held[key];
  if (
    kept.includes(key) &&
    documentId !== null &&
    documentId !== undefined &&
    documentId !== ""
  ) {
    return { documentId };
  }
  return null;
};

export type PostedFiles =
  | { readonly fieldErrors: Record<string, string>; readonly ok: false }
  | {
      readonly files: Partial<Record<FolderSlotKey, UploadedFile>>;
      readonly ok: true;
    };

export const postedFolderFiles = async (body: FormData): Promise<PostedFiles> => {
  const posted = folderSlotMarkers.flatMap((row) => {
    const value = body.get(row.field);
    if (!(value instanceof File) || value.size === 0) {
      return [];
    }
    return [{ field: row.field, problem: folderFileProblem(value, row.field) }];
  });

  const broken = posted.filter((row) => row.problem !== null);
  if (broken.length > 0) {
    const fieldErrors: Record<string, string> = {};
    for (const row of broken) {
      fieldErrors[row.field] = row.problem ?? "Choose a PDF file.";
    }
    return { fieldErrors, ok: false };
  }

  const reads = await Promise.all(
    posted.map(async (row) => ({
      field: row.field,
      read: await readPdfFrom(body, row.field),
    }))
  );

  const files: Partial<Record<FolderSlotKey, UploadedFile>> = {};
  const fieldErrors: Record<string, string> = {};
  for (const row of reads) {
    if ("file" in row.read) {
      files[row.field] = row.read.file;
    } else {
      fieldErrors[row.field] = row.read.message;
    }
  }
  return Object.keys(fieldErrors).length > 0
    ? { fieldErrors, ok: false }
    : { files, ok: true };
};

export const sendFolderFilesOf = (
  files: Partial<Record<FolderSlotKey, UploadedFile>>,
  kept: readonly FolderSlotKey[],
  held: HeldDraft
) => {
  const companyAcceptance = keptFileOf("companyAcceptance", files, kept, held);
  const memorandum = keptFileOf("memorandum", files, kept, held);
  const statementOfCoResponsibility = keptFileOf(
    "statementOfCoResponsibility",
    files,
    kept,
    held
  );
  if (!companyAcceptance || !memorandum || !statementOfCoResponsibility) {
    return null;
  }
  return { companyAcceptance, memorandum, statementOfCoResponsibility };
};

/**
 * saveDraft action: refuses to save while the adviser holds the folder
 * (draft not open). Core saveFolderDraft does not enforce `open`, so this
 * guard was unique to the route.
 */
export const saveStudentFolderDraft = async (
  actor: Actor,
  body: FormData
): Promise<OjtResult<unknown>> => {
  const held = await getOwnFolderDraft({ actor });
  if (!held.ok) {
    return { failure: asFailure(held), ok: false };
  }
  if (!held.value.open) {
    return {
      failure: failure(
        "CONFLICT",
        "The adviser holds this folder, so the draft stays closed. You can change the folder after the adviser returns it."
      ),
      ok: false,
    };
  }

  const savedDraft = await heldDraftOf(actor);
  const kept = keptSlotsOf(body, savedDraft);
  const uploads = await postedFolderFiles(body);
  if (!uploads.ok) {
    return {
      failure: failure("VALIDATION", "Check the folder files."),
      ok: false,
    };
  }

  const values: FolderTextValues = {
    outsideCompanyAddress: textField(body, "outsideCompanyAddress"),
    outsideCompanyName: textField(body, "outsideCompanyName"),
    route: (textField(body, "route") as FolderTextValues["route"]) ?? "",
  };
  const parsed = folderTextSchema.safeParse(values);
  if (!parsed.success) {
    return {
      failure: failure(
        "VALIDATION",
        parsed.error.issues[0]?.message ?? "Check the folder fields."
      ),
      ok: false,
    };
  }

  const saved = await saveOwnFolderDraft({
    actor,
    companyAcceptance: keptFileOf(
      "companyAcceptance",
      uploads.files,
      kept,
      savedDraft
    ),
    memorandum: keptFileOf("memorandum", uploads.files, kept, savedDraft),
    outsideCompanyAddress: parsed.data.outsideCompanyAddress,
    outsideCompanyName: parsed.data.outsideCompanyName,
    route: parsed.data.route,
    statementOfCoResponsibility: keptFileOf(
      "statementOfCoResponsibility",
      uploads.files,
      kept,
      savedDraft
    ),
  });
  return saved.ok
    ? { ok: true, value: saved.value }
    : { failure: asFailure(saved), ok: false };
};

const acceptedOfferFor = async (actor: Actor) => {
  const applications = await listOwnApplications({
    actor,
    search: "",
    status: "accepted",
  });
  return applications.ok ? applications.value[0] : undefined;
};

/**
 * submit action: idempotent short-circuit when the latest clearance is
 * already in_review, portal/outside branching, and draft deletion after a
 * successful submit. None of this is in submitClearance (student.server.ts).
 */
export const submitStudentFolder = async (
  actor: Actor,
  body: FormData
): Promise<OjtResult<{ unchanged: boolean }>> => {
  const current = await getOwnClearance({ actor });
  if (current.ok && current.value?.state === "needs_review") {
    const latest = current.value.submissions.at(-1);
    if (latest?.decision === "in_review") {
      return { ok: true, value: { unchanged: true } };
    }
  }

  const held = await heldDraftOf(actor);
  const kept = keptSlotsOf(body, held);
  const acceptedOffer = await acceptedOfferFor(actor);

  const check = checkFolderInput(
    {
      companyAcceptance: body.get("companyAcceptance"),
      memorandum: body.get("memorandum"),
      outsideCompanyAddress: body.get("outsideCompanyAddress"),
      outsideCompanyName: body.get("outsideCompanyName"),
      route: body.get("route"),
      statementOfCoResponsibility: body.get("statementOfCoResponsibility"),
    },
    { hasAcceptedOffer: acceptedOffer !== undefined, kept }
  );

  if (!check.ok) {
    return {
      failure: failure("VALIDATION", "Check the marked fields. Your other entries stay."),
      ok: false,
    };
  }

  const uploads = await postedFolderFiles(body);
  if (!uploads.ok) {
    return {
      failure: failure("VALIDATION", "Check the marked fields. Your other entries stay."),
      ok: false,
    };
  }

  const files = sendFolderFilesOf(uploads.files, kept, held);
  if (files === null) {
    return {
      failure: failure("VALIDATION", "Choose the three folder files and send them again."),
      ok: false,
    };
  }

  const portal = check.values.route === "portal";
  const result = await submitClearance({
    actor,
    applicationId: portal ? (acceptedOffer?.applicationId ?? null) : null,
    companyAcceptance: files.companyAcceptance,
    memorandum: files.memorandum,
    outsideCompanyAddress: portal ? null : check.values.outsideCompanyAddress,
    outsideCompanyName: portal ? null : check.values.outsideCompanyName,
    statementOfCoResponsibility: files.statementOfCoResponsibility,
  });

  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }

  await deleteOwnFolderDraft({ actor });
  return { ok: true, value: { unchanged: false } };
};

// --- WAR -------------------------------------------------------------------

const warStatusSchema = z.enum([
  "draft",
  "hours_recorded",
  "in_review",
  "none",
  "returned",
]);

/** weekDetail/adviserWeek wrapper: unknown WAR status is an INTERNAL failure. */
export const getStudentWarWeek = async (
  actor: Actor,
  reportId: string
): Promise<OjtResult<WarWeekDetail>> => {
  const result = await getOwnWarWeek({ actor, reportId });
  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }
  const status = warStatusSchema.safeParse(result.value.status);
  if (!status.success) {
    return {
      failure: failure("INTERNAL", "The weekly report holds an unknown status."),
      ok: false,
    };
  }
  return { ok: true, value: { ...result.value, status: status.data } };
};

/**
 * war/upload submit: if the same week is already in_review, return the
 * existing report instead of submitting a second signed WAR.
 */
export const findInReviewWarWeek = async (
  actor: Actor,
  weekStart: string
): Promise<string | null> => {
  const weeks = await listOwnWarWeeks({ actor });
  if (!weeks.ok) {
    return null;
  }
  const existing = weeks.value.find(
    (week) => week.weekStart === weekStart && week.status === "in_review"
  );
  return existing?.id ?? null;
};

export const submitSignedWarUpload = async (
  actor: Actor,
  input: {
    file: UploadedFile;
    weekEnd: string;
    weekNumber: number;
    weekStart: string;
  }
): Promise<OjtResult<{ existingReportId: string | null; reportId: string }>> => {
  const existingReportId = await findInReviewWarWeek(actor, input.weekStart);
  if (existingReportId !== null) {
    return { ok: true, value: { existingReportId, reportId: existingReportId } };
  }
  const result = await submitSignedWar({
    actor,
    file: input.file,
    reportId: null,
    weekEnd: input.weekEnd,
    weekNumber: input.weekNumber,
    weekStart: input.weekStart,
  });
  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }
  const reportId =
    typeof result.value === "object" &&
    result.value !== null &&
    "reportId" in result.value
      ? String((result.value as { reportId: unknown }).reportId)
      : "";
  return {
    ok: true,
    value: { existingReportId: null, reportId },
  };
};

const normalizeDraft = (value: WarDraftInput) => ({
  ...value,
  days: value.days.map((day) => ({
    ...day,
    hours: day.hours || 0,
    minutes: day.minutes || 0,
    timeRanges: day.timeRanges.filter(
      (range) => range.start.trim() !== "" || range.end.trim() !== ""
    ),
  })),
});

export const sameWarDraft = (saved: WarDraftInput, next: WarDraftInput) =>
  JSON.stringify(normalizeDraft(saved)) === JSON.stringify(normalizeDraft(next));

/** war/[id] saveDraft: unchanged draft is a no-op (sameDraft short-circuit). */
export const saveStudentWarDraftIfChanged = async (
  actor: Actor,
  reportId: string,
  values: WarDraftInput
): Promise<OjtResult<{ changed: boolean; reportId: string }>> => {
  const current = await getStudentWarWeek(actor, reportId);
  if (current.ok && sameWarDraft(draftFormFrom(current.value), values)) {
    return { ok: true, value: { changed: false, reportId } };
  }
  const result = await persistWarDraft(actor, values);
  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }
  return { ok: true, value: { changed: true, reportId } };
};

// --- Applications ----------------------------------------------------------

export const respondFormSchema = z.object({
  offerId: z.string().trim().min(1, "This page holds no open offer to answer."),
  response: z.enum(["accept", "decline"]),
});

export const withdrawReasonSchema = z.object({
  reason: z.string().trim().min(5, "State the reason in 5 characters or more."),
});

/**
 * applications/[id] respond: offer-changed 409 guard and same-response
 * unchanged short-circuit. Core respondToOffer does not do either.
 */
export const respondToStudentOffer = async (
  actor: Actor,
  input: {
    applicationId: string;
    offerId: string;
    response: "accept" | "decline";
  }
): Promise<OjtResult<{ changed: boolean }>> => {
  const current = await getOwnApplication({
    actor,
    applicationId: input.applicationId,
  });
  if (!current.ok) {
    return { failure: asFailure(current), ok: false };
  }
  if (current.value.offerId !== input.offerId) {
    return {
      failure: failure(
        "CONFLICT",
        "The offer changed since this page opened. Reload the page to read the current state."
      ),
      ok: false,
    };
  }
  const same =
    (input.response === "accept" && current.value.offerStatus === "accepted") ||
    (input.response === "decline" && current.value.offerStatus === "declined");
  if (same) {
    return { ok: true, value: { changed: false } };
  }
  const result = await respondToOwnOffer({
    actor,
    offerId: input.offerId,
    response: input.response,
  });
  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }
  return { ok: true, value: { changed: true } };
};

// --- Journal ---------------------------------------------------------------

/** journal save: re-saving identical body/date is a no-op. */
export const saveStudentJournalEntryIfChanged = async (
  actor: Actor,
  input: { body: string; entryDate: string; entryId: string | null }
): Promise<OjtResult<{ changed: boolean; id: string }>> => {
  if (input.entryId !== null && input.entryId.length > 0) {
    const current = await listOwnJournal({ actor });
    const stored = current.ok
      ? current.value.find((row) => row.id === input.entryId)
      : undefined;
    if (
      stored &&
      stored.body === input.body &&
      stored.entryDate === input.entryDate
    ) {
      return { ok: true, value: { changed: false, id: input.entryId } };
    }
  }
  const result = await saveJournalEntry({ actor, ...input });
  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }
  const savedId =
    typeof result.value === "object" && result.value !== null && "id" in result.value
      ? String((result.value as { id: unknown }).id)
      : (input.entryId ?? "");
  return { ok: true, value: { changed: true, id: savedId } };
};

// --- Records / narrative ---------------------------------------------------

/**
 * records upload: the acknowledgement checkbox ("on") is required before a
 * narrative report is accepted. submitNarrativeReport does not check it.
 */
export const submitStudentNarrative = async (
  actor: Actor,
  input: { acknowledged: boolean; file: UploadedFile }
): Promise<OjtResult<null>> => {
  if (!input.acknowledged) {
    return {
      failure: failure(
        "VALIDATION",
        "Confirm that the report holds the initial documents, Ledger, signed WARs, and signed PEF."
      ),
      ok: false,
    };
  }
  const result = await submitNarrativeReport({ actor, file: input.file });
  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }
  return { ok: true, value: null };
};
