import { createHash, randomUUID } from "node:crypto";

import {
  checkUpload,
  detectFileType,
  maxFileBytes,
  uploadStoredFile,
} from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  readStudentWarOverview,
  readStudentWarWeek,
  saveStudentWarDraft,
  submitStudentWarReport,
  warDraftFormSchema,
  warSubmitFormSchema,
} from "@catalyst-v2/core/ojt-records";
import type {
  StudentWarOverviewView,
  StudentWarSaveResult,
  StudentWarSubmitResult,
  StudentWarWeekView,
} from "@catalyst-v2/core/ojt-records";
import { Schema } from "effect";

import { formatStudentDate } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { deleteStoredFile } from "#lib/server/storage-cleanup.server.ts";
import { uploadProblemMessageOf } from "#lib/server/upload-copy.server.ts";

import { failureOf, trimmedTextOf } from "./form.server.ts";

export type WarIndexRead =
  | { readonly kind: "error"; readonly message: string }
  | StudentWarOverviewView;

export type WarDetailRead =
  | { readonly kind: "error"; readonly message: string }
  | StudentWarWeekView;

export interface WarSaveConsequence {
  readonly changedDates: readonly string[];
  readonly changes: readonly string[];
  readonly created: boolean;
  readonly filledDayCount: number;
  readonly status: string;
  readonly text: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly weekEnd: string;
  readonly weekStart: string;
  readonly workedDayCount: number;
}

export interface WarSubmitConsequence {
  readonly adviserName: string | null;
  readonly changes: readonly string[];
  readonly contentHash: string;
  readonly documentId: string;
  readonly fileName: string;
  readonly previousFileName: string | null;
  readonly revision: number;
  readonly sizeBytes: number;
  readonly status: "submitted";
  readonly submittedAt: string | null;
  readonly text: string;
  readonly title: string;
  readonly weekEnd: string;
  readonly weekStart: string;
}

interface FailurePayload {
  error: string;
  fieldErrors?: Record<string, string>;
  intent: string;
}

interface FailureOutcome {
  readonly failure: FailurePayload;
  readonly ok: false;
  readonly status: number;
}

type Outcome<T> = { readonly ok: true; readonly value: T } | FailureOutcome;

const saveLabels = {
  days: "day accomplishments",
  weekStart: "week",
};

const submitLabels = {
  acknowledgment: "accuracy acknowledgment",
  contentHash: "version hash",
  weekStart: "week",
};

const rangeLabel = (weekStart: string, weekEnd: string) =>
  `${formatStudentDate(weekStart)} to ${formatStudentDate(weekEnd)}`;

const formatBytes = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const fileKey = () => {
  const prefix = new Date().toISOString().slice(0, 7).replace("-", "/");

  return `files/${prefix}/${randomUUID()}`;
};

export const readWarIndex = async (input: { actor: Actor }) => {
  const result = await runServerEffect(
    readStudentWarOverview({ actor: input.actor })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies WarIndexRead;
  }

  return result.value satisfies WarIndexRead;
};

export const readWarDetail = async (input: {
  actor: Actor;
  copyJournal: string | null;
  week: string;
}) => {
  const result = await runServerEffect(
    readStudentWarWeek({
      actor: input.actor,
      copyJournalSlug: input.copyJournal,
      week: input.week,
    })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies WarDetailRead;
  }

  return result.value satisfies WarDetailRead;
};

const daysFromForm = (formData: FormData) => {
  type DraftStatus = "worked" | "absent" | "no_duty" | "day_off";

  interface DraftDay {
    accomplishments: string;
    status?: DraftStatus;
    workDate: string;
  }

  const statuses: readonly DraftStatus[] = [
    "worked",
    "absent",
    "no_duty",
    "day_off",
  ];

  const rows = new Map<string, DraftDay>();

  const entryFor = (workDate: string) => {
    const existing = rows.get(workDate);

    if (existing !== undefined) {
      return existing;
    }

    const created: DraftDay = {
      accomplishments: "",
      workDate,
    };

    rows.set(workDate, created);

    return created;
  };

  for (const [key, value] of formData.entries()) {
    if (value instanceof File) {
      continue;
    }

    if (key.startsWith("accomplishment_")) {
      entryFor(key.slice("accomplishment_".length)).accomplishments = value;
    }

    if (key.startsWith("status_")) {
      const status = value.trim();

      const parsedStatus = statuses.find((candidate) => candidate === status);

      if (parsedStatus !== undefined) {
        entryFor(key.slice("status_".length)).status = parsedStatus;
      }
    }
  }

  return [...rows.values()];
};

const saveConsequenceTitle = (result: StudentWarSaveResult) => {
  if (result.created) {
    return "Draft started";
  }

  if (result.changedDates.length > 0) {
    return "Draft saved";
  }

  return "No changes";
};

const saveConsequenceText = (result: StudentWarSaveResult, range: string) => {
  if (result.created) {
    return `Draft started for ${range}. ${result.filledDayCount} of ${result.workedDayCount} worked days have accomplishments.`;
  }

  if (result.changedDates.length > 0) {
    return `Saved ${result.changedDates.length} changed day${result.changedDates.length === 1 ? "" : "s"} in the report for ${range}. ${result.filledDayCount} of ${result.workedDayCount} worked days have accomplishments.`;
  }

  return `No report text changed for ${range}. ${result.filledDayCount} of ${result.workedDayCount} worked days have accomplishments.`;
};

const consequenceOfSave = (result: StudentWarSaveResult) => {
  const range = rangeLabel(result.weekStart, result.weekEnd);

  const changedLabels = result.changedDates.map((date) =>
    formatStudentDate(date)
  );

  const changes = changedLabels.map(
    (dateLabel) => `Accomplishments updated for ${dateLabel}`
  );

  const title = saveConsequenceTitle(result);

  const text = saveConsequenceText(result, range);

  return {
    changedDates: result.changedDates,
    changes,
    created: result.created,
    filledDayCount: result.filledDayCount,
    status: result.status,
    text,
    title,
    updatedAt: result.updatedAt,
    weekEnd: result.weekEnd,
    weekStart: result.weekStart,
    workedDayCount: result.workedDayCount,
  } satisfies WarSaveConsequence;
};

export const saveWarDraftFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = {
    days: daysFromForm(input.formData),
    weekStart: trimmedTextOf(input.formData, "weekStart"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(warDraftFormSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return {
      ...failureOf(decoded.error, "save", saveLabels),
      ok: false,
    } satisfies Outcome<WarSaveConsequence>;
  }

  const result = await runServerEffect(
    saveStudentWarDraft({
      actor: input.actor,
      days: decoded.value.days,
      weekStart: decoded.value.weekStart,
    })
  );

  if (!result.ok) {
    return {
      ...failureOf(result.error, "save"),
      ok: false,
    } satisfies Outcome<WarSaveConsequence>;
  }

  return {
    ok: true,
    value: consequenceOfSave(result.value),
  } satisfies Outcome<WarSaveConsequence>;
};

const consequenceOfSubmit = (result: StudentWarSubmitResult) => {
  const range = rangeLabel(result.weekStart, result.weekEnd);
  const reviewer = result.adviserName ?? "your adviser";
  const resubmitted = result.revision > 1;

  const title = resubmitted
    ? "Signed report resubmitted"
    : "Signed report submitted";

  const changes = [
    `Signed PDF: ${result.fileName} (${formatBytes(result.sizeBytes)})`,
    `Version hash: ${result.contentHash}`,
    ...(resubmitted && result.previousFileName !== null
      ? [
          `Revision ${result.revision} replaces the earlier signed copy ${result.previousFileName}.`,
        ]
      : []),
  ];

  const text = `${resubmitted ? "Resubmitted" : "Submitted"} the report for ${range} to ${reviewer} with the signed PDF ${result.fileName}. The week is locked until your adviser reviews the package.`;

  return {
    adviserName: result.adviserName,
    changes,
    contentHash: result.contentHash,
    documentId: result.documentId,
    fileName: result.fileName,
    previousFileName: result.previousFileName,
    revision: result.revision,
    sizeBytes: result.sizeBytes,
    status: "submitted",
    submittedAt: result.submittedAt,
    text,
    title,
    weekEnd: result.weekEnd,
    weekStart: result.weekStart,
  } satisfies WarSubmitConsequence;
};

const fileFailure = (message: string) =>
  ({
    failure: {
      error: message,
      fieldErrors: { signedFile: message },
      intent: "submit",
    },
    ok: false,
    status: 400,
  }) satisfies FailureOutcome;

export const submitWarFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const acknowledgmentRaw = trimmedTextOf(
    input.formData,
    "acknowledgment"
  ).toLowerCase();

  const raw = {
    acknowledgment:
      acknowledgmentRaw === "on" ||
      acknowledgmentRaw === "true" ||
      acknowledgmentRaw === "1",
    contentHash: trimmedTextOf(input.formData, "contentHash"),
    weekStart: trimmedTextOf(input.formData, "weekStart"),
  };

  const decoded = await runServerEffect(
    Schema.decodeEffect(warSubmitFormSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return {
      ...failureOf(decoded.error, "submit", submitLabels),
      ok: false,
    } satisfies Outcome<WarSubmitConsequence>;
  }

  const fileValue = input.formData.get("signedFile");

  if (!(fileValue instanceof File) || fileValue.size === 0) {
    return fileFailure("Attach the signed weekly report PDF.");
  }

  const bytes = new Uint8Array(await fileValue.arrayBuffer());
  const declaredType = "application/pdf";

  const [uploadProblem] = checkUpload({
    declaredType,
    sizeBytes: bytes.byteLength,
    type: "weekly_report",
  }).codes;

  if (uploadProblem !== undefined) {
    return fileFailure(uploadProblemMessageOf(uploadProblem));
  }

  if (bytes.byteLength > maxFileBytes || bytes.byteLength === 0) {
    return fileFailure("Upload a PDF file up to 10 MB.");
  }

  if (detectFileType(bytes) !== declaredType) {
    return fileFailure(
      "Upload the signed report as a PDF. The file must start with a PDF header."
    );
  }

  const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
  const storageKey = fileKey();

  const uploaded = await runServerEffect(
    uploadStoredFile({ bytes, contentType: declaredType, key: storageKey })
  );

  if (!uploaded.ok) {
    const failure = failureOf(uploaded.error, "submit");

    return {
      failure: {
        ...failure.failure,
        fieldErrors: {
          ...failure.failure.fieldErrors,
          signedFile: failure.failure.error,
        },
      },
      ok: false,
      status: failure.status,
    } satisfies Outcome<WarSubmitConsequence>;
  }

  const result = await runServerEffect(
    submitStudentWarReport({
      acknowledgment: decoded.value.acknowledgment,
      actor: input.actor,
      contentHash: decoded.value.contentHash,
      file: {
        checksumSha256,
        fileName: fileValue.name,
        mimeType: declaredType,
        sizeBytes: bytes.byteLength,
        storageKey,
      },
      weekStart: decoded.value.weekStart,
    })
  );

  if (!result.ok) {
    await runServerEffect(deleteStoredFile(storageKey));

    return {
      ...failureOf(result.error, "submit"),
      ok: false,
    } satisfies Outcome<WarSubmitConsequence>;
  }

  return {
    ok: true,
    value: consequenceOfSubmit(result.value),
  } satisfies Outcome<WarSubmitConsequence>;
};

export {
  formatStudentDate as warDisplayDate,
  formatStudentDateTime as warDisplayDateTime,
  formatStudentMinutes as warDisplayMinutes,
} from "#lib/features/student/format.ts";
