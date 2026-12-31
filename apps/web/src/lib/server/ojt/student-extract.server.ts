import type { Actor } from "@catalyst-v2/core/identity";
import { Result, Schema } from "effect";

import {
  checkFolderInput,
  folderFileProblem,
  folderSlotKinds,
  folderSlotMarkers,
} from "#lib/features/ojt/clearance.js";
import type { FolderSlotKey } from "#lib/features/ojt/clearance.js";
import type { WarWeekDetail } from "#lib/features/ojt/views.js";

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

interface FailureCarrier {
  readonly failure?:
    | { readonly code: string; readonly message: string }
    | undefined;
  readonly ok: boolean;
}

const asFailure = (value: FailureCarrier) => {
  const carried = value.failure;

  if (carried === undefined) {
    return failure("INTERNAL", "The request failed. Try again.");
  }

  return isOjtFailureCode(carried.code)
    ? ({ code: carried.code, message: carried.message } satisfies OjtFailure)
    : ({ code: "INTERNAL", message: carried.message } satisfies OjtFailure);
};

export const folderTextSchema = Schema.Struct({
  outsideCompanyAddress: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(200))
  ),
  outsideCompanyName: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(200))
  ),
  route: Schema.Literals(["portal", "outside", ""]),
});

export type FolderTextValues = Schema.Schema.Type<typeof folderTextSchema>;

export const applyConsentSchema = Schema.Struct({
  search: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(120))
  ),
  consent: Schema.Literals(["on"]),
});

const textField = (form: FormData, name: string) => {
  const parsed = Schema.decodeUnknownResult(Schema.String)(form.get(name));

  return Result.isSuccess(parsed) ? parsed.success : "";
};

export type HeldDraft = Partial<Record<FolderSlotKey, string>>;

export const heldDraftOf: (actor: Actor) => Promise<HeldDraft> = async (
  actor
) => {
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

export const keptSlotsOf: (
  body: FormData,
  held: HeldDraft
) => FolderSlotKey[] = (body, held) =>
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

export const postedFolderFiles: (
  body: FormData
) => Promise<PostedFiles> = async (body) => {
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

export const saveStudentFolderDraft: (
  actor: Actor,
  body: FormData
) => Promise<OjtResult<unknown>> = async (actor, body) => {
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

  const values = {
    outsideCompanyAddress: textField(body, "outsideCompanyAddress"),
    outsideCompanyName: textField(body, "outsideCompanyName"),
    route: textField(body, "route"),
  };

  const parsed = Schema.decodeUnknownResult(folderTextSchema)(values);

  if (Result.isFailure(parsed)) {
    return {
      failure: failure("VALIDATION", "Check the folder fields."),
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
    outsideCompanyAddress: parsed.success.outsideCompanyAddress,
    outsideCompanyName: parsed.success.outsideCompanyName,
    route: parsed.success.route,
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

export const submitStudentFolder: (
  actor: Actor,
  body: FormData
) => Promise<OjtResult<{ unchanged: boolean }>> = async (actor, body) => {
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
      failure: failure(
        "VALIDATION",
        "Check the marked fields. Your other entries stay."
      ),
      ok: false,
    };
  }

  const uploads = await postedFolderFiles(body);

  if (!uploads.ok) {
    return {
      failure: failure(
        "VALIDATION",
        "Check the marked fields. Your other entries stay."
      ),
      ok: false,
    };
  }

  const files = sendFolderFilesOf(uploads.files, kept, held);

  if (files === null) {
    return {
      failure: failure(
        "VALIDATION",
        "Choose the three folder files and send them again."
      ),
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

const warStatusSchema = Schema.Literals([
  "draft",
  "hours_recorded",
  "in_review",
  "none",
  "returned",
]);

export const getStudentWarWeek: (
  actor: Actor,
  reportId: string
) => Promise<OjtResult<WarWeekDetail>> = async (actor, reportId) => {
  const result = await getOwnWarWeek({ actor, reportId });

  if (!result.ok) {
    return { failure: asFailure(result), ok: false };
  }

  const status = Schema.decodeUnknownResult(warStatusSchema)(
    result.value.status
  );

  if (Result.isFailure(status)) {
    return {
      failure: failure(
        "INTERNAL",
        "The weekly report holds an unknown status."
      ),
      ok: false,
    };
  }

  return { ok: true, value: { ...result.value, status: status.success } };
};

export const findInReviewWarWeek = async (actor: Actor, weekStart: string) => {
  const weeks = await listOwnWarWeeks({ actor });

  if (!weeks.ok) {
    return null;
  }

  const existing = weeks.value.find(
    (week) => week.weekStart === weekStart && week.status === "in_review"
  );

  return existing?.id ?? null;
};

export const submitSignedWarUpload: (
  actor: Actor,
  input: {
    file: UploadedFile;
    weekEnd: string;
    weekNumber: number;
    weekStart: string;
  }
) => Promise<
  OjtResult<{ existingReportId: string | null; reportId: string }>
> = async (actor, input) => {
  const existingReportId = await findInReviewWarWeek(actor, input.weekStart);

  if (existingReportId !== null) {
    return {
      ok: true,
      value: { existingReportId, reportId: existingReportId },
    };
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

  const reportIdOf = Schema.decodeUnknownResult(
    Schema.Struct({ reportId: Schema.optional(Schema.String) })
  )(result.value);

  const reportId = Result.isSuccess(reportIdOf)
    ? (reportIdOf.success.reportId ?? "")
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
  JSON.stringify(normalizeDraft(saved)) ===
  JSON.stringify(normalizeDraft(next));

export const saveStudentWarDraftIfChanged: (
  actor: Actor,
  reportId: string,
  values: WarDraftInput
) => Promise<OjtResult<{ changed: boolean; reportId: string }>> = async (
  actor,
  reportId,
  values
) => {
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

export const respondFormSchema = Schema.Struct({
  offerId: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(1))
  ),
  response: Schema.Literals(["accept", "decline"]),
});

export const withdrawReasonSchema = Schema.Struct({
  reason: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMinLength(5))
  ),
});

export const respondToStudentOffer: (
  actor: Actor,
  input: {
    applicationId: string;
    offerId: string;
    response: "accept" | "decline";
  }
) => Promise<OjtResult<{ changed: boolean }>> = async (actor, input) => {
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

export const saveStudentJournalEntryIfChanged: (
  actor: Actor,
  input: { body: string; entryDate: string; entryId: string | null }
) => Promise<OjtResult<{ changed: boolean; id: string }>> = async (
  actor,
  input
) => {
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

  const idOf = Schema.decodeResult(
    Schema.Struct({ id: Schema.optional(Schema.String) })
  )(result.value);

  const savedId =
    Result.isSuccess(idOf) && idOf.success.id !== undefined
      ? idOf.success.id
      : (input.entryId ?? "");

  return { ok: true, value: { changed: true, id: savedId } };
};

export const submitStudentNarrative: (
  actor: Actor,
  input: { acknowledged: boolean; file: UploadedFile }
) => Promise<OjtResult<null>> = async (actor, input) => {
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
