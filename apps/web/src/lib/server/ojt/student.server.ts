import { openPrivateFile } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  deleteJournalEntry as deleteJournalEntryCore,
  deleteWarDraft as deleteWarDraftCore,
  listJournal,
  saveJournalEntry as saveJournalEntryCore,
  saveWarDraft as saveWarDraftCore,
  submitNarrativeReport as submitNarrativeReportCore,
  submitSignedWar as submitSignedWarCore,
} from "@catalyst-v2/core/ojt-records";
import type { JournalRow } from "@catalyst-v2/core/ojt-records";
import {
  clearanceEvidenceKinds,
  isOjtTemplateKind,
  listClearances,
  listNarrativeHistory,
  listOjtTemplates,
  listSectionAnnouncements as listSectionAnnouncementsCore,
  listWarSubmissions,
  listWarWeeks,
  openOjtTemplate,
  readStudentPlacement,
  readWarWeek,
  requestClearance,
} from "@catalyst-v2/core/placements";
import type {
  FileRef as CoreFileRef,
  PlacementHours,
  StudentPlacementView,
  WarSubmissionHistoryRow,
  WarWeekView,
} from "@catalyst-v2/core/placements";
import {
  deleteFolderDraft as deleteFolderDraftCore,
  readFolderDraft as readFolderDraftCore,
  saveFolderDraft as saveFolderDraftCore,
} from "@catalyst-v2/core/requirements";

import {
  manilaDateToIso,
  toManilaDateInput,
} from "#lib/features/ojt/manila.js";
import type {
  ClearanceDocKind,
  ClearanceSubmissionRow,
  NarrativeStatus,
} from "#lib/features/ojt/views.js";
import { weekDays } from "#lib/features/ojt/week.js";
import { storeNarrativePdf } from "#lib/server/student/work/narrative.server.ts";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

const studentFileHref = (documentId: string) => `/student/files/${documentId}`;

const toFileRef = (file: CoreFileRef | null | undefined) =>
  file
    ? {
        fileName: file.fileName,
        href: studentFileHref(file.documentId),
        sizeBytes: file.sizeBytes,
      }
    : null;

const toManilaDay = (value: string) => toManilaDateInput(value);

const toWarStatus = (status: WarWeekView["status"]) => {
  if (status === "recorded") {
    return "hours_recorded";
  }

  return status;
};

const toWarWeekRow = (week: WarWeekView) => ({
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

const emptyWarDay = (workDate: string) => ({
  accomplishments: "",
  netMinutes: 0,
  timeRanges: [],
  workDate,
});

const alignDraftDays = (days: readonly CoreWarDay[], weekStart: string) =>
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
}) => ({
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

const toHours = (hours: PlacementHours) => ({
  recordedMinutes: hours.recordedMinutes,
  targetMinutes: hours.targetMinutes,
});

const toPlacementSummary = (placement: StudentPlacementView) => ({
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
}) => ({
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
}) => ({
  decidedAt: row.decidedAt,
  decision: row.status,
  id: row.id,
  recordedMinutes: row.recordedMinutes,
  returnReason: row.returnReason,
  revision: row.revision,
  signedFile: toFileRef(row.signedFile),
  submittedAt: row.submittedAt,
});

const warHistory = async (actor: Actor, reportId: string) => {
  const result: OjtResult<WarSubmissionHistoryRow[]> = await runOjt(
    listWarSubmissions({ actor, reportId })
  );

  if (!result.ok) {
    return [];
  }

  return result.value
    .map(toHistoryRow)
    .toSorted((left, right) => right.revision - left.revision);
};

const readOwnPlacement = async (actor: Actor) => {
  const result: OjtResult<StudentPlacementView | null> = await runOjt(
    readStudentPlacement({ actor })
  );

  if (!result.ok && result.failure.code === "NOT_FOUND") {
    return {
      ok: true,
      value: null,
    } satisfies OjtResult<StudentPlacementView | null>;
  }

  return result;
};

const toSubmissionDecision = (decision: string | null) => {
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
}) => {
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

export const getOwnPlacement = async (input: ActorInput) =>
  await readOwnPlacement(input.actor).then((result) =>
    result.ok
      ? {
          ok: true,
          value:
            result.value === null ? null : toPlacementSummary(result.value),
        }
      : result
  );

export const getOwnHours = async (input: ActorInput) =>
  await readOwnPlacement(input.actor).then((result) => {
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

export const listOwnJournal = async (input: ActorInput) =>
  await runOjt(listJournal({ actor: input.actor })).then(
    (result: OjtResult<JournalRow[]>) =>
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

export const saveJournalEntry = async (input: {
  actor: Actor;
  body: string;
  entryDate: string;
  entryId: string | null;
}) => {
  const effect = saveJournalEntryCore({
    actor: input.actor,
    body: input.body,
    entryDate: manilaDateToIso(input.entryDate) ?? input.entryDate,
    entryId: input.entryId,
  });

  const result = await runOjt(effect);

  return result.ok
    ? {
        ok: true,
        value: {
          body: result.value.body,
          entryDate: toManilaDay(result.value.entryDate),
          id: result.value.id,
          updatedAt: result.value.updatedAt,
        },
      }
    : result;
};

export const deleteJournalEntry = async (input: {
  actor: Actor;
  entryId: string;
}) =>
  await runOjt(
    deleteJournalEntryCore({ actor: input.actor, entryId: input.entryId })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

const warWeeksFor = async (actor: Actor) => {
  const placement = await readOwnPlacement(actor);

  if (!placement.ok) {
    return placement;
  }

  if (placement.value === null) {
    return { ok: true, value: [] };
  }

  return await runOjt(listWarWeeks({ actor, placementId: placement.value.id }));
};

export const listOwnWarWeeks = async (input: ActorInput) =>
  await warWeeksFor(input.actor).then((result) =>
    result.ok ? { ok: true, value: result.value.map(toWarWeekRow) } : result
  );

export const getOwnWarWeek = async (input: {
  actor: Actor;
  reportId: string;
}) => {
  const week = runOjt(
    readWarWeek({ actor: input.actor, reportId: input.reportId })
  );

  const placement = readOwnPlacement(input.actor);
  const history = warHistory(input.actor, input.reportId);

  return await Promise.all([week, placement, history]).then(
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

export const saveWarDraft = async (input: {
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
}) =>
  await runOjt(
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
  ).then(async (saved) => {
    if (!saved.ok) {
      return saved;
    }

    return await reportIdForWeek(input.actor, input.weekStart);
  });

const reportIdForWeek = async (actor: Actor, weekStart: string) => {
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

export const deleteWarDraft = async (input: {
  actor: Actor;
  reportId: string;
}) => {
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

export const submitSignedWar = async (input: {
  actor: Actor;
  file: UploadedFile;
  reportId: string | null;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}) => {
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

  return await reportIdForWeek(input.actor, input.weekStart);
};

export const getOwnClearance = async (input: ActorInput) => {
  const placement = await readOwnPlacement(input.actor);

  if (!placement.ok && placement.failure.code !== "NOT_FOUND") {
    return placement;
  }

  const rows = await runOjt(listClearances({ actor: input.actor }));

  if (!rows.ok) {
    return rows;
  }

  if (rows.value.length === 0) {
    return { ok: true, value: null };
  }

  const [row] = rows.value;

  if (row === undefined) {
    return { ok: true, value: null };
  }

  const state = toClearanceState(row);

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
        kind: item.kind,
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
      requiredKinds: [...clearanceEvidenceKinds],
      route: row.companyId === null ? "outside" : "portal",
      state,
      submissions,
    },
  };
};

export type FolderSlot =
  | "companyAcceptance"
  | "memorandum"
  | "statementOfCoResponsibility";

interface FolderSavedSlot {
  documentId: string;
}

export type FolderSlotInput = FolderSavedSlot | UploadedFile;

const folderDocumentTypes = {
  companyAcceptance: "company_acceptance",
  memorandum: "moa",
  statementOfCoResponsibility: "statement_of_co_responsibility",
} as const;

const folderDocumentFor = async (
  actor: Actor,
  slot: FolderSlot,
  input: FolderSlotInput
) => {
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
}) => {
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

const isClearanceDocKind = (value: string): value is ClearanceDocKind =>
  clearanceEvidenceKinds.some((kind) => kind === value);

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
}) => {
  const files = row.files.map((file) => {
    if (!isClearanceDocKind(file.kind)) {
      throw new Error("The folder draft holds an unknown document kind.");
    }

    return {
      documentId: file.documentId,
      fileName: file.fileName,
      kind: file.kind,
      sizeBytes: file.sizeBytes,
    };
  });

  return {
    files,
    outsideCompanyAddress: row.outsideCompanyAddress ?? "",
    outsideCompanyName: row.outsideCompanyName ?? "",
    route: row.route,
    savedAt: row.savedAt,
  };
};

export const getOwnFolderDraft = async (input: ActorInput) =>
  await runOjt(readFolderDraftCore({ actor: input.actor })).then((result) =>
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

export const saveOwnFolderDraft = async (input: {
  actor: Actor;
  companyAcceptance: FolderSlotInput | null;
  memorandum: FolderSlotInput | null;
  outsideCompanyAddress: string;
  outsideCompanyName: string;
  route: string;
  statementOfCoResponsibility: FolderSlotInput | null;
}) => {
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

export const deleteOwnFolderDraft = async (input: ActorInput) =>
  await runOjt(deleteFolderDraftCore({ actor: input.actor })).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

const templateHref = (kind: string) => `/student/templates/file/${kind}`;

export const listSectionTemplates = async (input: ActorInput) => {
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

export const listSectionAnnouncements = async (input: ActorInput) =>
  await runOjt(listSectionAnnouncementsCore({ actor: input.actor })).then(
    (result) =>
      result.ok
        ? { ok: true, value: result.value.map(toAnnouncementView) }
        : result
  );

export const getOwnRecords = async (input: ActorInput) => {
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

export const submitNarrativeReport = async (input: {
  actor: Actor;
  file: UploadedFile;
}) => {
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
    storeNarrativePdf(
      input.actor,
      placement.value.id,
      input.file.fileName,
      input.file.bytes
    )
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

export const readOwnFile = async (input: {
  actor: Actor;
  documentId: string;
}) =>
  await runOjt(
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

export const readTemplateFile = async (input: {
  actor: Actor;
  kind: string;
}) => {
  if (!isOjtTemplateKind(input.kind)) {
    return {
      failure: { code: "VALIDATION", message: "Unknown template." },
      ok: false,
    };
  }

  return await runOjt(
    openOjtTemplate({
      actor: input.actor,
      kind: input.kind,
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
};
