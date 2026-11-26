import { openPrivateFile } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  clearanceEvidenceKinds,
  deleteFolderDraft as deleteFolderDraftCore,
  deleteJournalEntry as deleteJournalEntryCore,
  deleteWarDraft as deleteWarDraftCore,
  listClearances,
  listJournal,
  listNarrativeHistory,
  listOjtTemplates,
  listSectionAnnouncements as listSectionAnnouncementsCore,
  listWarSubmissions,
  listWarWeeks,
  openOjtTemplate,
  readFolderDraft as readFolderDraftCore,
  readStudentPlacement,
  readWarWeek,
  requestClearance,
  saveFolderDraft as saveFolderDraftCore,
  saveJournalEntry as saveJournalEntryCore,
  saveWarDraft as saveWarDraftCore,
  submitNarrativeReport as submitNarrativeReportCore,
  submitSignedWar as submitSignedWarCore,
} from "@catalyst-v2/core/placements";
import type {
  FileRef as CoreFileRef,
  PlacementHours,
  StudentPlacementView,
  WarWeekView,
} from "@catalyst-v2/core/placements";

import { manilaDateToIso, toManilaDateInput } from "#lib/ojt/manila.js";
import type {
  AnnouncementView,
  ClearanceDocKind,
  ClearanceState,
  ClearanceSubmissionRow,
  ClearanceView,
  FileRef,
  FolderDraftFileView,
  FolderDraftRead,
  FolderDraftView,
  HoursProgress,
  JournalEntry,
  NarrativeRow,
  NarrativeStatus,
  PlacementSummary,
  RecordsView,
  TemplateView,
  WarDay,
  WarStatus,
  WarHistoryRow,
  WarWeekDetail,
  WarWeekRow,
} from "#lib/ojt/views.js";
import { weekDays } from "#lib/ojt/week.js";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

/* ------------------------------------------------------------------ *
 * Mapping helpers
 * ------------------------------------------------------------------ */

/** The private file download route. The core grants the read by document. */
export const studentFileHref = (documentId: string) =>
  `/student/files/${documentId}`;

const toFileRef = (file: CoreFileRef | null | undefined): FileRef | null =>
  file
    ? {
        fileName: file.fileName,
        href: studentFileHref(file.documentId),
        sizeBytes: file.sizeBytes,
      }
    : null;

/** The screen holds a Manila day, so the week and the day read as dates. */
const toManilaDay = (value: string) => toManilaDateInput(value);

const toWarStatus = (status: WarWeekView["status"]): WarStatus => {
  if (status === "recorded") {
    return "hours_recorded";
  }
  return status;
};

const toWarWeekRow = (week: WarWeekView): WarWeekRow => ({
  decidedAt: week.decidedAt,
  id: week.id,
  returnReason: week.returnReason,
  revision: week.revision,
  signedFile: toFileRef(week.signedFile),
  status: toWarStatus(week.status),
  studentName: week.studentName,
  submittedAt: week.submittedAt,
  totalMinutes: week.totalMinutes,
  weekEnd: toManilaDay(week.weekEnd),
  weekNumber: week.weekNumber,
  weekStart: toManilaDay(week.weekStart),
});

interface CoreWarDay {
  accomplishments: string;
  netMinutes: number;
  timeRanges: { endMinute: number; startMinute: number }[];
  workDate: string;
}

const emptyWarDay = (workDate: string): WarDay => ({
  accomplishments: "",
  netMinutes: 0,
  timeRanges: [],
  workDate,
});

/**
 * The draft holds one row for each day that the student described.
 * The editor shows seven dated rows, so place each saved day on its own date.
 * A saved day never slides into another weekday.
 */
const alignDraftDays = (
  days: readonly CoreWarDay[],
  weekStart: string
): WarDay[] =>
  weekDays(toManilaDay(weekStart)).map((row) => {
    const saved = days.find((day) => toManilaDay(day.workDate) === row.date);
    if (!saved) {
      return emptyWarDay(row.date);
    }
    return {
      accomplishments: saved.accomplishments,
      netMinutes: saved.netMinutes,
      timeRanges: saved.timeRanges,
      workDate: row.date,
    };
  });

const toAnnouncementView = (row: {
  adviserName: string;
  body: string;
  endsAt: string | null;
  id: string;
  postedAt: string;
  removedAt: string | null;
  sectionCourseCode: string;
  sectionCourseId: string;
  status: "posted" | "removed" | "expired";
  title: string;
}): AnnouncementView => ({
  adviserName: row.adviserName,
  body: row.body,
  endsAt: row.endsAt,
  id: row.id,
  postedAt: row.postedAt,
  removedAt: row.removedAt,
  sectionCourseCode: row.sectionCourseCode,
  sectionCourseId: row.sectionCourseId,
  status: row.status,
  title: row.title,
});

const toHours = (hours: PlacementHours): HoursProgress => ({
  recordedMinutes: hours.recordedMinutes,
  targetMinutes: hours.targetMinutes,
});

const toPlacementSummary = (
  placement: StudentPlacementView
): PlacementSummary => ({
  adviserName: placement.adviserName,
  companyName: placement.companyName,
  department: null,
  id: placement.id,
  programCode: placement.programCode,
  route: placement.route,
  sectionCourseCode: placement.sectionCourseCode,
  startedAt: placement.startedAt,
  status: placement.status,
  supervisorName: placement.supervisorName,
});

const toNarrativeRow = (row: {
  decidedAt: string | null;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  signedFile: CoreFileRef;
  status: NarrativeStatus;
  submittedAt: string;
  targetMinutes: number | null;
}): NarrativeRow => ({
  decidedAt: row.decidedAt,
  file: {
    fileName: row.signedFile.fileName,
    href: studentFileHref(row.signedFile.documentId),
    sizeBytes: row.signedFile.sizeBytes,
  },
  id: row.id,
  recordedMinutes: row.recordedMinutes,
  returnReason: row.returnReason,
  revision: row.revision,
  status: row.status,
  submittedAt: row.submittedAt,
  targetMinutes: row.targetMinutes,
});

const toHistoryRow = (row: {
  decidedAt: string | null;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  signedFile: CoreFileRef | null;
  status: "in_review" | "recorded" | "returned";
  submittedAt: string;
}): WarHistoryRow => ({
  decidedAt: row.decidedAt,
  decision: row.status,
  id: row.id,
  recordedMinutes: row.recordedMinutes,
  returnReason: row.returnReason,
  revision: row.revision,
  signedFile: toFileRef(row.signedFile),
  submittedAt: row.submittedAt,
});

/**
 * core: placements.listWarSubmissions({ actor, reportId })
 * One signed revision per row, newest first. The rows hold no draft text.
 */
const warHistory = async (
  actor: Actor,
  reportId: string
): Promise<WarHistoryRow[]> => {
  const result = await runOjt(listWarSubmissions({ actor, reportId }));

  if (!result.ok) {
    return [];
  }

  return result.value
    .map(toHistoryRow)
    .toSorted((left, right) => right.revision - left.revision);
};

/** The own placement, or `null` when the student holds none yet. */
const readOwnPlacement = async (
  actor: Actor
): Promise<OjtResult<StudentPlacementView | null>> => {
  const result = await runOjt(readStudentPlacement({ actor }));

  if (!result.ok && result.failure.code === "NOT_FOUND") {
    return { ok: true, value: null };
  }

  return result;
};

/** The decision of the latest folder submission. */
const toSubmissionDecision = (
  decision: string | null
): ClearanceSubmissionRow["decision"] => {
  if (decision === "cleared") {
    return "cleared";
  }
  if (decision === "returned") {
    return "returned";
  }
  return "in_review";
};

const toClearanceState = (row: {
  latestDecision: string | null;
  status: string;
  submittedAt: string | null;
}): ClearanceState => {
  if (row.status === "cleared") {
    return "cleared";
  }
  if (row.latestDecision === "returned") {
    return "returned";
  }
  if (row.latestDecision === "in_review" || row.submittedAt !== null) {
    return "needs_review";
  }
  return "none";
};

/* ------------------------------------------------------------------ *
 * Placement and hours
 * ------------------------------------------------------------------ */

/** core: placements.readStudentPlacement({ actor }) */
export const getOwnPlacement = (
  input: ActorInput
): Promise<OjtResult<PlacementSummary | null>> =>
  readOwnPlacement(input.actor).then((result) =>
    result.ok
      ? {
          ok: true,
          value:
            result.value === null ? null : toPlacementSummary(result.value),
        }
      : result
  );

/** core: placements.readStudentPlacement({ actor }).hours */
export const getOwnHours = (
  input: ActorInput
): Promise<OjtResult<HoursProgress>> =>
  readOwnPlacement(input.actor).then((result) => {
    if (!result.ok) {
      return result;
    }
    if (result.value === null) {
      return {
        failure: {
          code: "NOT_FOUND" as const,
          message: "The adviser has not cleared a placement yet.",
        },
        ok: false as const,
      };
    }
    return { ok: true as const, value: toHours(result.value.hours) };
  });

/* ------------------------------------------------------------------ *
 * Journal
 * ------------------------------------------------------------------ */

/** core: placements.listJournal({ actor }) */
export const listOwnJournal = (
  input: ActorInput
): Promise<OjtResult<JournalEntry[]>> =>
  runOjt(listJournal({ actor: input.actor })).then((result) =>
    result.ok
      ? {
          ok: true,
          value: result.value.map((row) => ({
            body: row.body,
            entryDate: toManilaDay(row.entryDate),
            id: row.id,
            updatedAt: row.updatedAt,
          })),
        }
      : result
  );

/** core: placements.saveJournalEntry({ actor, ... }) */
export const saveJournalEntry = (input: {
  actor: Actor;
  body: string;
  entryDate: string;
  entryId: string | null;
}): Promise<OjtResult<JournalEntry>> =>
  runOjt(
    saveJournalEntryCore({
      actor: input.actor,
      body: input.body,
      entryDate: manilaDateToIso(input.entryDate) ?? input.entryDate,
      entryId: input.entryId,
    })
  ).then((result) =>
    result.ok
      ? {
          ok: true,
          value: {
            body: result.value.body,
            entryDate: toManilaDay(result.value.entryDate),
            id: result.value.id,
            updatedAt: result.value.updatedAt,
          },
        }
      : result
  );

/** core: placements.deleteJournalEntry({ actor, entryId }) */
export const deleteJournalEntry = (input: {
  actor: Actor;
  entryId: string;
}): Promise<OjtResult<null>> =>
  runOjt(
    deleteJournalEntryCore({ actor: input.actor, entryId: input.entryId })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

/* ------------------------------------------------------------------ *
 * Weekly reports
 * ------------------------------------------------------------------ */

const warWeeksFor = async (actor: Actor): Promise<OjtResult<WarWeekView[]>> => {
  const placement = await readOwnPlacement(actor);

  if (!placement.ok) {
    return placement;
  }

  if (placement.value === null) {
    return { ok: true, value: [] };
  }

  return runOjt(listWarWeeks({ actor, placementId: placement.value.id }));
};

/** core: placements.listWarWeeks({ actor, placementId }) */
export const listOwnWarWeeks = (
  input: ActorInput
): Promise<OjtResult<WarWeekRow[]>> =>
  warWeeksFor(input.actor).then((result) =>
    result.ok ? { ok: true, value: result.value.map(toWarWeekRow) } : result
  );

/** core: placements.readWarWeek({ actor, reportId }) */
export const getOwnWarWeek = (input: {
  actor: Actor;
  reportId: string;
}): Promise<OjtResult<WarWeekDetail>> => {
  const week = runOjt(
    readWarWeek({ actor: input.actor, reportId: input.reportId })
  );
  const placement = readOwnPlacement(input.actor);
  const history = warHistory(input.actor, input.reportId);

  return Promise.all([week, placement, history]).then(
    ([weekResult, placementResult, historyRows]) => {
      if (!weekResult.ok) {
        return weekResult;
      }
      const { value } = weekResult;
      const row = toWarWeekRow(value);

      return {
        ok: true as const,
        value: {
          ...row,
          canEditDraft: value.canEditDraft,
          days:
            value.draftDays === null
              ? []
              : alignDraftDays(value.draftDays, value.weekStart),
          department: null,
          draftTotalMinutes: value.draft?.weeklyMinutes ?? 0,
          history: historyRows,
          hostName:
            placementResult.ok && placementResult.value !== null
              ? placementResult.value.companyName
              : null,
          supervisorContact: null,
          supervisorName: null,
        },
      };
    }
  );
};

/** core: placements.saveWarDraft({ actor, days, weekStart }) */
export const saveWarDraft = (input: {
  actor: Actor;
  days: {
    accomplishments: string;
    netMinutes: number;
    timeRanges: { endMinute: number; startMinute: number }[];
    workDate: string;
  }[];
  department: string;
  reportId: string | null;
  supervisorContact: string;
  supervisorName: string;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}): Promise<OjtResult<{ reportId: string }>> =>
  runOjt(
    saveWarDraftCore({
      actor: input.actor,
      days: input.days.map((day) => ({
        accomplishments: day.accomplishments,
        netMinutes: day.netMinutes,
        ranges: day.timeRanges,
        workDate: day.workDate,
      })),
      department: input.department,
      supervisorContact: input.supervisorContact,
      supervisorName: input.supervisorName,
      weekStart: input.weekStart,
    })
  ).then((saved) => {
    if (!saved.ok) {
      return saved;
    }
    return reportIdForWeek(input.actor, input.weekStart);
  });

/** The report id of one saved week. The week read returns it. */
const reportIdForWeek = async (
  actor: Actor,
  weekStart: string
): Promise<OjtResult<{ reportId: string }>> => {
  const weeks = await warWeeksFor(actor);

  if (!weeks.ok) {
    return weeks;
  }

  const week = weeks.value.find(
    (row) => toManilaDay(row.weekStart) === toManilaDay(weekStart)
  );

  if (!week) {
    return {
      failure: {
        code: "CONFLICT",
        message:
          "The week was saved, but the week list did not return it. Open Weekly reports to check.",
      },
      ok: false,
    };
  }

  return { ok: true, value: { reportId: week.id } };
};

/** core: placements.deleteWarDraft({ actor, weekStart }) */
export const deleteWarDraft = async (input: {
  actor: Actor;
  reportId: string;
}): Promise<OjtResult<null>> => {
  const week = await runOjt(
    readWarWeek({ actor: input.actor, reportId: input.reportId })
  );

  if (!week.ok) {
    return week;
  }

  const removed = await runOjt(
    deleteWarDraftCore({
      actor: input.actor,
      weekStart: week.value.weekStart,
    })
  );

  return removed.ok ? { ok: true, value: null } : removed;
};

/**
 * core: documents.authorizePrivateUpload, then placements.submitSignedWar
 * The store checks the bytes and records the document. The core counts the
 * content hash once, so a repeated upload never counts twice.
 */
export const submitSignedWar = async (input: {
  actor: Actor;
  file: UploadedFile;
  reportId: string | null;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}): Promise<OjtResult<{ reportId: string }>> => {
  const stored = await runOjt(
    storePrivateUpload({
      actor: input.actor,
      file: input.file,
      ownerType: "placement",
      type: "weekly_report",
    })
  );

  if (!stored.ok) {
    return stored;
  }

  const submitted = await runOjt(
    submitSignedWarCore({
      actor: input.actor,
      contentSha256: stored.value.sha256,
      documentId: stored.value.documentId,
      weekStart: input.weekStart,
    })
  );

  if (!submitted.ok) {
    return submitted;
  }

  return reportIdForWeek(input.actor, input.weekStart);
};

/* ------------------------------------------------------------------ *
 * Initial folder
 * ------------------------------------------------------------------ */

/** core: placements.listClearances({ actor }) */
export const getOwnClearance = async (
  input: ActorInput
): Promise<OjtResult<ClearanceView | null>> => {
  const placement = await readOwnPlacement(input.actor);
  if (!placement.ok && placement.failure.code !== "NOT_FOUND") {
    return placement;
  }

  const rows = await runOjt(listClearances({ actor: input.actor }));
  if (!rows.ok) {
    return rows;
  }

  const [row] = rows.value;
  if (!row) {
    return { ok: true, value: null };
  }

  const state = toClearanceState(row);
  // Every copy of the folder stays readable, oldest first. A returned copy
  // holds the adviser reason, so the student can compare the corrected set.
  const submissions: ClearanceSubmissionRow[] = row.revisions.map(
    (revision) => ({
      decidedAt: revision.decidedAt,
      decision: toSubmissionDecision(revision.decision),
      evidence: revision.evidence.map((item) => ({
        file: {
          fileName: item.fileName,
          href: studentFileHref(item.documentId),
          sizeBytes: item.sizeBytes,
        },
        kind: item.kind as ClearanceDocKind,
      })),
      id: revision.id,
      returnReason: revision.returnReason,
      revision: revision.revision,
      submittedAt: revision.submittedAt,
    })
  );

  return {
    ok: true,
    value: {
      adviserName: row.adviserName,
      hostName: row.companyName,
      requiredKinds: [...clearanceEvidenceKinds] as ClearanceDocKind[],
      route: row.companyId === null ? "outside" : "portal",
      state,
      submissions,
    },
  };
};

/**
 * core: documents.authorizePrivateUpload for each item, then
 * placements.requestClearance with the document ids.
 * A slot holds either a new upload or the id of a file that the own draft
 * already keeps. The id never comes from the browser.
 */
export type FolderSlot =
  | "companyAcceptance"
  | "memorandum"
  | "statementOfCoResponsibility";

export interface FolderSavedSlot {
  documentId: string;
}

export type FolderSlotInput = FolderSavedSlot | UploadedFile;

const folderDocumentTypes = {
  companyAcceptance: "company_acceptance",
  memorandum: "moa",
  statementOfCoResponsibility: "statement_of_co_responsibility",
} as const;

/** Store a new file, or keep the file that the own draft holds. */
const folderDocumentFor = async (
  actor: Actor,
  slot: FolderSlot,
  input: FolderSlotInput
): Promise<OjtResult<FolderSavedSlot>> => {
  if ("documentId" in input) {
    return { ok: true, value: { documentId: input.documentId } };
  }
  const stored = await runOjt(
    storePrivateUpload({
      actor,
      file: input,
      ownerType: "student_profile",
      type: folderDocumentTypes[slot],
    })
  );
  return stored.ok
    ? { ok: true, value: { documentId: stored.value.documentId } }
    : stored;
};

export const submitClearance = async (input: {
  actor: Actor;
  applicationId: string | null;
  companyAcceptance: FolderSlotInput;
  memorandum: FolderSlotInput;
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  statementOfCoResponsibility: FolderSlotInput;
}): Promise<OjtResult<null>> => {
  const acceptance = await folderDocumentFor(
    input.actor,
    "companyAcceptance",
    input.companyAcceptance
  );
  if (!acceptance.ok) {
    return acceptance;
  }

  const memorandum = await folderDocumentFor(
    input.actor,
    "memorandum",
    input.memorandum
  );
  if (!memorandum.ok) {
    return memorandum;
  }

  const statement = await folderDocumentFor(
    input.actor,
    "statementOfCoResponsibility",
    input.statementOfCoResponsibility
  );
  if (!statement.ok) {
    return statement;
  }

  const outsideName = input.outsideCompanyName?.trim() ?? "";
  const outsideAddress = input.outsideCompanyAddress?.trim() ?? "";
  const outsideHost =
    outsideName.length > 0 && outsideAddress.length > 0
      ? { address: outsideAddress, name: outsideName }
      : null;

  // A portal placement links the accepted offer. An outside host needs no offer.
  const result = await runOjt(
    requestClearance({
      actor: input.actor,
      applicationId: outsideHost ? null : (input.applicationId?.trim() ?? null),
      evidence: [
        { documentId: acceptance.value.documentId, kind: "company_acceptance" },
        {
          documentId: memorandum.value.documentId,
          kind: "memorandum_of_agreement",
        },
        {
          documentId: statement.value.documentId,
          kind: "statement_of_co_responsibility",
        },
      ],
      outsideHost,
    })
  );

  return result.ok ? { ok: true, value: null } : result;
};

const toFolderDraftView = (row: {
  files: readonly {
    documentId: string;
    fileName: string;
    kind: string;
    sizeBytes: number;
  }[];
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  route: "outside" | "portal" | null;
  savedAt: string;
}): FolderDraftView => ({
  files: row.files.map((file): FolderDraftFileView => ({
    documentId: file.documentId,
    fileName: file.fileName,
    kind: file.kind as ClearanceDocKind,
    sizeBytes: file.sizeBytes,
  })),
  outsideCompanyAddress: row.outsideCompanyAddress ?? "",
  outsideCompanyName: row.outsideCompanyName ?? "",
  route: row.route,
  savedAt: row.savedAt,
});

/** core: placements.readFolderDraft({ actor }) */
export const getOwnFolderDraft = (
  input: ActorInput
): Promise<OjtResult<FolderDraftRead>> =>
  runOjt(readFolderDraftCore({ actor: input.actor })).then((result) =>
    result.ok
      ? {
          ok: true,
          value: {
            draft:
              result.value.draft === null
                ? null
                : toFolderDraftView(result.value.draft),
            heldReason: result.value.heldReason,
            open: result.value.open,
            restore: result.value.restore,
          },
        }
      : result
  );

/**
 * core: documents.authorizePrivateUpload for each new file, then
 * placements.saveFolderDraft with the document ids.
 * A slot holds a new upload, the kept draft file, or nothing.
 */
export const saveOwnFolderDraft = async (input: {
  actor: Actor;
  companyAcceptance: FolderSlotInput | null;
  memorandum: FolderSlotInput | null;
  outsideCompanyAddress: string;
  outsideCompanyName: string;
  route: string;
  statementOfCoResponsibility: FolderSlotInput | null;
}): Promise<OjtResult<FolderDraftView>> => {
  const saved: Record<FolderSlot, string | null> = {
    companyAcceptance: null,
    memorandum: null,
    statementOfCoResponsibility: null,
  };
  const slots: { slot: FolderSlot; input: FolderSlotInput }[] = [];
  if (input.companyAcceptance !== null) {
    slots.push({ input: input.companyAcceptance, slot: "companyAcceptance" });
  }
  if (input.memorandum !== null) {
    slots.push({ input: input.memorandum, slot: "memorandum" });
  }
  if (input.statementOfCoResponsibility !== null) {
    slots.push({
      input: input.statementOfCoResponsibility,
      slot: "statementOfCoResponsibility",
    });
  }
  const resolved = await Promise.all(
    slots.map(async (row) => ({
      document: await folderDocumentFor(input.actor, row.slot, row.input),
      slot: row.slot,
    }))
  );
  const failed = resolved.find((row) => !row.document.ok);
  if (failed && !failed.document.ok) {
    return failed.document;
  }
  for (const row of resolved) {
    if (row.document.ok) {
      saved[row.slot] = row.document.value.documentId;
    }
  }

  const result = await runOjt(
    saveFolderDraftCore({
      actor: input.actor,
      files: {
        companyAcceptance: saved.companyAcceptance,
        memorandum: saved.memorandum,
        statementOfCoResponsibility: saved.statementOfCoResponsibility,
      },
      outsideCompanyAddress: input.outsideCompanyAddress,
      outsideCompanyName: input.outsideCompanyName,
      route: input.route,
    })
  );

  return result.ok
    ? { ok: true, value: toFolderDraftView(result.value) }
    : result;
};

/** core: placements.deleteFolderDraft({ actor }) */
export const deleteOwnFolderDraft = (
  input: ActorInput
): Promise<OjtResult<null>> =>
  runOjt(deleteFolderDraftCore({ actor: input.actor })).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

/* ------------------------------------------------------------------ *
 * Templates and records
 * ------------------------------------------------------------------ */

const templateHref = (kind: string) => `/student/templates/file/${kind}`;

/** core: placements.listOjtTemplates({ actor }) */
export const listSectionTemplates = async (
  input: ActorInput
): Promise<OjtResult<TemplateView[]>> => {
  const result = await runOjt(listOjtTemplates({ actor: input.actor }));

  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    value: result.value.map((row) => ({
      file: {
        fileName: row.document.fileName,
        href: templateHref(row.kind),
        sizeBytes: row.document.sizeBytes,
      },
      instructions: row.instructions,
      kind: row.kind,
      label: row.label,
      publishedAt: row.publishedAt,
      version: row.version,
    })),
  };
};

/**
 * core: placements.listSectionAnnouncements({ actor })
 *
 * The core returns the posted notices that have not ended. The screen still
 * checks `announcementIsVisible` for each row, so a row whose end time passed
 * after the query reads "Ended" instead of staying live.
 */
export const listSectionAnnouncements = (
  input: ActorInput
): Promise<OjtResult<AnnouncementView[]>> =>
  runOjt(listSectionAnnouncementsCore({ actor: input.actor })).then((result) =>
    result.ok
      ? { ok: true, value: result.value.map(toAnnouncementView) }
      : result
  );

/** core: placements.readStudentPlacement and placements.listNarrativeHistory */
export const getOwnRecords = async (
  input: ActorInput
): Promise<OjtResult<RecordsView>> => {
  const placement = await readOwnPlacement(input.actor);

  if (!placement.ok) {
    return placement;
  }

  if (placement.value === null) {
    return {
      failure: {
        code: "NOT_FOUND",
        message: "The adviser has not cleared a placement yet.",
      },
      ok: false,
    };
  }

  const own = placement.value;
  const [history, templates] = await Promise.all([
    runOjt(listNarrativeHistory({ actor: input.actor, placementId: own.id })),
    runOjt(listOjtTemplates({ actor: input.actor })),
  ]);

  if (!history.ok) {
    return history;
  }

  const pef = templates.ok
    ? templates.value.find((row) => row.kind === "performance_evaluation_form")
    : undefined;

  return {
    ok: true,
    value: {
      hours: toHours(own.hours),
      narrative: history.value.map(toNarrativeRow),
      ojtComplete: own.ojtComplete,
      pefBlockedReason: own.pefBlockedReason,
      pefOpen: own.pefOpen,
      pefTemplate: pef
        ? {
            file: {
              fileName: pef.document.fileName,
              href: templateHref(pef.kind),
              sizeBytes: pef.document.sizeBytes,
            },
            instructions: pef.instructions,
            kind: pef.kind,
            label: pef.label,
            publishedAt: pef.publishedAt,
            version: pef.version,
          }
        : null,
    },
  };
};

/**
 * core: documents.authorizePrivateUpload, then
 * placements.submitNarrativeReport({ actor, documentId, placementId })
 */
export const submitNarrativeReport = async (input: {
  actor: Actor;
  file: UploadedFile;
}): Promise<OjtResult<NarrativeRow>> => {
  const placement = await readOwnPlacement(input.actor);

  if (!placement.ok) {
    return placement;
  }

  if (placement.value === null) {
    return {
      failure: {
        code: "NOT_FOUND",
        message: "The adviser has not cleared a placement yet.",
      },
      ok: false,
    };
  }

  const stored = await runOjt(
    storePrivateUpload({
      actor: input.actor,
      file: input.file,
      ownerType: "placement",
      type: "narrative_report",
    })
  );

  if (!stored.ok) {
    return stored;
  }

  const submitted = await runOjt(
    submitNarrativeReportCore({
      actor: input.actor,
      documentId: stored.value.documentId,
      placementId: placement.value.id,
    })
  );

  if (!submitted.ok) {
    return submitted;
  }

  const row = submitted.value;

  return {
    ok: true,
    value: {
      decidedAt: row.decidedAt,
      file: {
        fileName: input.file.fileName,
        href: studentFileHref(stored.value.documentId),
        sizeBytes: input.file.sizeBytes,
      },
      id: row.id,
      recordedMinutes: row.recordedMinutes,
      returnReason: row.returnReason,
      revision: row.revision,
      status: row.status,
      submittedAt: row.submittedAt,
      targetMinutes: row.targetMinutes,
    },
  };
};

/* ------------------------------------------------------------------ *
 * Private files
 * ------------------------------------------------------------------ */

export interface PrivateFileGrantView {
  fileName: string;
  storageKey: string;
}

/**
 * core: documents.openPrivateFile({ actor, documentId })
 * The core checks the record scope and writes the read audit row. The route
 * signs the short link. No screen builds a storage URL.
 */
export const readOwnFile = (input: {
  actor: Actor;
  documentId: string;
}): Promise<OjtResult<PrivateFileGrantView>> =>
  runOjt(
    openPrivateFile({ actor: input.actor, documentId: input.documentId })
  ).then((result) =>
    result.ok
      ? {
          ok: true,
          value: {
            fileName: result.value.fileName,
            storageKey: result.value.storageKey,
          },
        }
      : result
  );

/**
 * core: placements.openOjtTemplate({ actor, kind })
 * The core holds the PEF gate. Below the program target the PEF download
 * closes with the recorded minutes in the message.
 */
export const readTemplateFile = (input: {
  actor: Actor;
  kind: string;
}): Promise<OjtResult<PrivateFileGrantView>> =>
  runOjt(
    openOjtTemplate({
      actor: input.actor,
      kind: input.kind as Parameters<typeof openOjtTemplate>[0]["kind"],
    })
  ).then((result) =>
    result.ok
      ? {
          ok: true,
          value: {
            fileName: result.value.fileName,
            storageKey: result.value.storageKey,
          },
        }
      : result
  );
