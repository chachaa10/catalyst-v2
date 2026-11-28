import {
  listPrograms as listProgramsCore,
  setProgramHoursTarget as setProgramHoursTargetCore,
} from "@catalyst-v2/core/academics";
import { openPrivateFile } from "@catalyst-v2/core/documents";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  clearanceEvidenceKinds,
  decideClearance as decideClearanceCore,
  decideNarrativeReport as decideNarrativeReportCore,
  decideWar,
  isOjtTemplateKind,
  listAdviserPlacements as listAdviserPlacementsCore,
  listAdviserAnnouncements as listAdviserAnnouncementsCore,
  listClearances,
  listOjtTemplates,
  listWarQueue,
  listWarSubmissions,
  postAnnouncement as postAnnouncementCore,
  publishOjtTemplate as publishOjtTemplateCore,
  removeAnnouncement as removeAnnouncementCore,
  updateAnnouncement as updateAnnouncementCore,
  readAdviserPlacement,
  readAdviserQueue,
  readSectionContexts,
  readWarWeek,
} from "@catalyst-v2/core/placements";
import type {
  AdviserPlacementRow as CoreAdviserPlacementRow,
  ClearanceRow as CoreClearanceRow,
  FileRef as CoreFileRef,
  NarrativeQueueRow,
  WarWeekView,
} from "@catalyst-v2/core/placements";

import { toManilaDateInput } from "#lib/ojt/manila.js";
import type {
  AdviserClearanceDetail,
  AdviserClearanceRow,
  AdviserDashboardView,
  AdviserNarrativeRow,
  AdviserPlacementDetail,
  AdviserPlacementRow,
  AnnouncementView,
  ClearanceState,
  ClearanceSubmissionRow,
  ClearanceView,
  FileRef,
  NarrativeStatus,
  ProgramTargetRow,
  SectionCourseRow,
  TemplateView,
  WarHistoryRow,
  WarStatus,
  WarWeekDetail,
  WarWeekRow,
} from "#lib/ojt/views.js";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

/* ------------------------------------------------------------------ *
 * Mapping helpers
 * ------------------------------------------------------------------ */

const adviserFileHref = (documentId: string) => `/adviser/files/${documentId}`;

const toFileRef = (file: CoreFileRef | null | undefined): FileRef | null =>
  file
    ? {
        fileName: file.fileName,
        href: adviserFileHref(file.documentId),
        sizeBytes: file.sizeBytes,
      }
    : null;

const toManilaDay = (value: string) => toManilaDateInput(value);

const toWarStatus = (status: WarWeekView["status"]): WarStatus =>
  status === "recorded" ? "hours_recorded" : status;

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

const toWarHistoryRow = (row: {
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
 * The core redacts the draft text. The adviser reads the signed revisions.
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
    .map(toWarHistoryRow)
    .toSorted((left, right) => right.revision - left.revision);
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

/** Every copy of the folder, oldest first, with the signed files of each. */
const toClearanceSubmissions = (
  row: CoreClearanceRow
): ClearanceSubmissionRow[] =>
  row.revisions.map((revision) => ({
    decidedAt: revision.decidedAt,
    decision: toSubmissionDecision(revision.decision),
    evidence: revision.evidence.map((item) => ({
      file: {
        fileName: item.fileName,
        href: adviserFileHref(item.documentId),
        sizeBytes: item.sizeBytes,
      },
      kind: item.kind as ClearanceSubmissionRow["evidence"][number]["kind"],
    })),
    id: revision.id,
    returnReason: revision.returnReason,
    revision: revision.revision,
    submittedAt: revision.submittedAt,
  }));

const toClearanceRow = (row: CoreClearanceRow): AdviserClearanceRow => ({
  companyName: row.companyName,
  id: row.id,
  returnReason: row.returnReason,
  revision: row.latestRevision ?? 0,
  route: row.companyId === null ? "outside" : "portal",
  state: toClearanceState(row),
  studentName: row.studentName,
  submittedAt: row.submittedAt ?? "",
});

const toClearanceView = (row: CoreClearanceRow): ClearanceView => ({
  adviserName: row.adviserName,
  hostName: row.companyName,
  requiredKinds: [...clearanceEvidenceKinds],
  route: row.companyId === null ? "outside" : "portal",
  state: toClearanceState(row),
  submissions: toClearanceSubmissions(row),
});

const toNarrativeRow = (row: NarrativeQueueRow): AdviserNarrativeRow => ({
  companyName: row.companyName,
  decidedAt: row.decidedAt,
  file: {
    fileName: row.signedFile.fileName,
    href: adviserFileHref(row.signedFile.documentId),
    sizeBytes: row.signedFile.sizeBytes,
  },
  id: row.id,
  placementId: row.placementId,
  recordedMinutes: row.recordedMinutes,
  returnReason: row.returnReason,
  revision: row.revision,
  status: row.status as NarrativeStatus,
  studentName: row.studentName,
  submittedAt: row.submittedAt,
  targetMinutes: row.targetMinutes,
});

/** One report revision of the placement view, with its student context. */
const toHistoryRow = (
  row: {
    decidedAt: string | null;
    id: string;
    recordedMinutes: number | null;
    returnReason: string | null;
    revision: number;
    signedFile: CoreFileRef;
    status: NarrativeStatus;
    submittedAt: string;
    targetMinutes: number | null;
  },
  companyName: string,
  placementId: string,
  studentName: string
): AdviserNarrativeRow => ({
  companyName,
  decidedAt: row.decidedAt,
  file: {
    fileName: row.signedFile.fileName,
    href: adviserFileHref(row.signedFile.documentId),
    sizeBytes: row.signedFile.sizeBytes,
  },
  id: row.id,
  placementId,
  recordedMinutes: row.recordedMinutes,
  returnReason: row.returnReason,
  revision: row.revision,
  status: row.status,
  studentName,
  submittedAt: row.submittedAt,
  targetMinutes: row.targetMinutes,
});

const toPlacementRow = (row: CoreAdviserPlacementRow): AdviserPlacementRow => ({
  clearanceState: "cleared",
  companyName: row.companyName,
  id: row.id,
  narrativeStatus: row.narrativeStatus,
  programCode: row.programCode,
  recordedMinutes: row.hours.recordedMinutes,
  startedAt: row.startedAt,
  status: "cleared",
  studentName: row.studentName,
  targetMinutes: row.hours.targetMinutes,
});

const pendingClearances = async (
  actor: Actor
): Promise<OjtResult<AdviserClearanceRow[]>> => {
  const result = await runOjt(listClearances({ actor, status: "pending" }));

  return result.ok
    ? { ok: true, value: result.value.map(toClearanceRow) }
    : result;
};

/* ------------------------------------------------------------------ *
 * Dashboard and queues
 * ------------------------------------------------------------------ */

/** core: placements.readAdviserQueue and placements.listClearances */
export const readAdviserDashboard = async (
  input: ActorInput
): Promise<OjtResult<AdviserDashboardView>> => {
  const [queue, clearances] = await Promise.all([
    runOjt(readAdviserQueue({ actor: input.actor })),
    pendingClearances(input.actor),
  ]);

  if (!queue.ok) {
    return queue;
  }

  return {
    ok: true,
    value: {
      clearances: clearances.ok ? clearances.value : [],
      counts: {
        clearances: clearances.ok ? clearances.value.length : 0,
        narratives: queue.value.counts.narratives,
        war: queue.value.counts.war,
      },
      narratives: queue.value.narratives.map(toNarrativeRow),
      warQueue: queue.value.war.map(toWarWeekRow),
    },
  };
};

/** core: placements.readAdviserQueue({ actor }).war */
export const listAdviserWarQueue = async (input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<WarWeekRow[]>> => {
  const queue = await runOjt(readAdviserQueue({ actor: input.actor }));

  if (!queue.ok) {
    return queue;
  }

  const needle = input.search.trim().toLowerCase();
  const rows = queue.value.war.map(toWarWeekRow);

  return {
    ok: true,
    value:
      needle.length === 0
        ? rows
        : rows.filter((row) => row.studentName.toLowerCase().includes(needle)),
  };
};

/** core: placements.readWarWeek({ actor, reportId }) */
export const getAdviserWar = async (input: {
  actor: Actor;
  submissionId: string;
}): Promise<OjtResult<WarWeekDetail>> => {
  const week = await runOjt(
    readWarWeek({ actor: input.actor, reportId: input.submissionId })
  );

  if (!week.ok) {
    return week;
  }

  const { value } = week;
  const history = await warHistory(input.actor, input.submissionId);

  return {
    ok: true,
    value: {
      ...toWarWeekRow(value),
      canEditDraft: value.canEditDraft,
      days: [],
      department: null,
      draftTotalMinutes: value.draft?.weeklyMinutes ?? 0,
      history,
      hostName: null,
      supervisorContact: null,
      supervisorName: null,
    },
  };
};

/**
 * The core decides one signed report by its submission id.
 * The screen holds the report id, so the pending queue resolves the id.
 */
const pendingSubmissionId = async (
  actor: Actor,
  reportId: string
): Promise<OjtResult<string>> => {
  const queue = await runOjt(listWarQueue({ actor }));

  if (!queue.ok) {
    return queue;
  }

  const row = queue.value.find(
    (entry) => entry.reportId === reportId && entry.status === "in_review"
  );

  if (!row) {
    return {
      failure: {
        code: "NOT_FOUND",
        message: "This week holds no signed report that waits for a decision.",
      },
      ok: false,
    };
  }

  return { ok: true, value: row.id };
};

/** core: placements.decideWar({ actor, decision: "record", ... }) */
export const recordWarHours = async (input: {
  actor: Actor;
  minutes: number;
  submissionId: string;
}): Promise<OjtResult<null>> => {
  const submission = await pendingSubmissionId(input.actor, input.submissionId);
  if (!submission.ok) {
    return submission;
  }

  const result = await runOjt(
    decideWar({
      actor: input.actor,
      decision: "record",
      recordedMinutes: input.minutes,
      submissionId: submission.value,
    })
  );

  return result.ok ? { ok: true, value: null } : result;
};

/** core: placements.decideWar({ actor, decision: "return", reason }) */
export const returnWar = async (input: {
  actor: Actor;
  reason: string;
  submissionId: string;
}): Promise<OjtResult<null>> => {
  const submission = await pendingSubmissionId(input.actor, input.submissionId);
  if (!submission.ok) {
    return submission;
  }

  const result = await runOjt(
    decideWar({
      actor: input.actor,
      decision: "return",
      reason: input.reason,
      submissionId: submission.value,
    })
  );

  return result.ok ? { ok: true, value: null } : result;
};

/* ------------------------------------------------------------------ *
 * Placements and folders
 * ------------------------------------------------------------------ */

/** core: placements.listAdviserPlacements({ actor }) */
export const listAdviserPlacements = (
  input: ActorInput
): Promise<OjtResult<AdviserPlacementRow[]>> =>
  runOjt(listAdviserPlacementsCore({ actor: input.actor })).then((result) =>
    result.ok ? { ok: true, value: result.value.map(toPlacementRow) } : result
  );

/** core: placements.readAdviserPlacement({ actor, placementId }) */
export const getAdviserPlacement = async (input: {
  actor: Actor;
  placementId: string;
}): Promise<OjtResult<AdviserPlacementDetail>> => {
  const [detail, clearances] = await Promise.all([
    runOjt(
      readAdviserPlacement({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runOjt(listClearances({ actor: input.actor })),
  ]);

  if (!detail.ok) {
    return detail;
  }

  const folder = clearances.ok
    ? clearances.value.find((row) => row.placementId === input.placementId)
    : undefined;

  return {
    ok: true,
    value: {
      ...toPlacementRow(detail.value.placement),
      clearance: folder ? toClearanceView(folder) : null,
      narrativeGate: detail.value.narrativeGate,
      narratives: detail.value.narratives.map((row) =>
        toHistoryRow(
          row,
          detail.value.placement.companyName,
          input.placementId,
          detail.value.placement.studentName
        )
      ),
      supervisorName: null,
      warWeeks: detail.value.warWeeks.map(toWarWeekRow),
    },
  };
};

/** core: placements.listClearances({ actor, status: "pending" }) */
export const listAdviserClearances = (
  input: ActorInput
): Promise<OjtResult<AdviserClearanceRow[]>> => pendingClearances(input.actor);

/** core: placements.listClearances({ actor }) for one folder id */
export const getAdviserClearance = async (input: {
  actor: Actor;
  clearanceId: string;
}): Promise<OjtResult<AdviserClearanceDetail>> => {
  const rows = await runOjt(listClearances({ actor: input.actor }));

  if (!rows.ok) {
    return rows;
  }

  const row = rows.value.find((entry) => entry.id === input.clearanceId);

  if (!row) {
    return {
      failure: {
        code: "NOT_FOUND",
        message: "Clearance folder not found.",
      },
      ok: false,
    };
  }

  return {
    ok: true,
    value: {
      ...toClearanceRow(row),
      clearance: toClearanceView(row),
      programCode: row.programCode,
    },
  };
};

/**
 * core: placements.decideClearance({ actor, clearanceId, decision, ... })
 * A clear decision needs the start date, the end date, and the supervisor.
 * The expected revision refuses a decision from a screen that read an old copy.
 */
export const decideClearance = (input: {
  actor: Actor;
  clearanceId: string;
  decision: "cleared" | "returned";
  endsAt?: string | null;
  expectedRevision: number;
  reason: string;
  startsAt?: string | null;
  supervisorName?: string | null;
}): Promise<OjtResult<null>> =>
  runOjt(
    decideClearanceCore({
      actor: input.actor,
      clearanceId: input.clearanceId,
      decision: input.decision === "cleared" ? "clear" : "return",
      endsAt: input.endsAt ?? null,
      expectedRevision: input.expectedRevision,
      reason: input.reason,
      startsAt: input.startsAt ?? null,
      supervisorName: input.supervisorName ?? null,
    })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

/** core: placements.decideNarrativeReport({ actor, decision, ... }) */
export const decideNarrativeReport = (input: {
  actor: Actor;
  decision: "accepted" | "returned";
  reason: string;
  submissionId: string;
}): Promise<OjtResult<null>> =>
  runOjt(
    decideNarrativeReportCore({
      actor: input.actor,
      decision: input.decision === "accepted" ? "accept" : "return",
      reason: input.reason,
      submissionId: input.submissionId,
    })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

/** core: placements.readAdviserQueue({ actor }).narratives */
export const listAdviserNarratives = (
  input: ActorInput
): Promise<OjtResult<AdviserNarrativeRow[]>> =>
  runOjt(readAdviserQueue({ actor: input.actor })).then((result) =>
    result.ok
      ? { ok: true, value: result.value.narratives.map(toNarrativeRow) }
      : result
  );

/** The three reads behind the review queue. Each list keeps its own answer. */
export interface AdviserReviewQueueSources {
  folders: OjtResult<AdviserClearanceRow[]>;
  narratives: OjtResult<AdviserNarrativeRow[]>;
  war: OjtResult<WarWeekRow[]>;
}

/** A named list that did not answer. The screen names the list, not a code. */
const listUnavailable = (message: string): OjtResult<never> => ({
  failure: { code: "UNAVAILABLE", message },
  ok: false,
});

/**
 * core: placements.listClearances and placements.readAdviserQueue.
 * One failed read keeps the two other lists. The screen tells the lists apart,
 * so a failure never shows as an empty queue.
 */
export const readAdviserReviewQueue = async (
  input: ActorInput
): Promise<AdviserReviewQueueSources> => {
  const [folders, queue] = await Promise.all([
    pendingClearances(input.actor),
    runOjt(readAdviserQueue({ actor: input.actor })),
  ]);

  return {
    folders: folders.ok
      ? folders
      : listUnavailable("The initial folders are not available."),
    narratives: queue.ok
      ? { ok: true, value: queue.value.narratives.map(toNarrativeRow) }
      : listUnavailable("The Narrative Reports are not available."),
    war: queue.ok
      ? { ok: true, value: queue.value.war.map(toWarWeekRow) }
      : listUnavailable("The signed weekly reports are not available."),
  };
};

/* ------------------------------------------------------------------ *
 * Section courses and programs
 * ------------------------------------------------------------------ */

/** core: placements.readSectionContexts({ actor }) */
export const listAdviserSectionCourses = (
  input: ActorInput
): Promise<OjtResult<SectionCourseRow[]>> =>
  runOjt(readSectionContexts({ actor: input.actor })).then((result) =>
    result.ok
      ? {
          ok: true,
          value: result.value.map((row) => ({
            adviserName: row.adviserName,
            code: row.code,
            id: row.id,
            programCode: row.programCode,
            studentCount: row.studentCount,
            termCode: row.termCode,
          })),
        }
      : result
  );

/** core: academics.listPrograms({ actor }) */
export const listAdviserPrograms = (
  input: ActorInput
): Promise<OjtResult<ProgramTargetRow[]>> =>
  runOjt(listProgramsCore({ actor: input.actor })).then((result) =>
    result.ok
      ? {
          ok: true,
          value: result.value.map((row) => ({
            code: row.code,
            id: row.id,
            name: row.name,
            studentCount: row.studentCount,
            targetMinutes: row.ojtTargetMinutes,
          })),
        }
      : result
  );

/** core: academics.setProgramHoursTarget({ actor, id, minutes }) */
export const setProgramHoursTarget = (input: {
  actor: Actor;
  minutes: number;
  programId: string;
}): Promise<OjtResult<null>> =>
  runOjt(
    setProgramHoursTargetCore({
      actor: input.actor,
      id: input.programId,
      minutes: input.minutes,
    })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

/** core: placements.listOjtTemplates({ actor }) for the own section courses. */
export const listAdviserTemplates = (
  input: ActorInput
): Promise<OjtResult<TemplateView[]>> =>
  runOjt(listOjtTemplates({ actor: input.actor })).then((result) =>
    result.ok
      ? {
          ok: true,
          value: result.value.map((row) => ({
            file: {
              fileName: row.document.fileName,
              href: `/adviser/files/${row.document.documentId}`,
              sizeBytes: row.document.sizeBytes,
            },
            instructions: row.instructions,
            kind: row.kind,
            label: row.label,
            publishedAt: row.publishedAt,
            version: row.version,
          })),
        }
      : result
  );

/* ------------------------------------------------------------------ *
 * Still unwired
 * ------------------------------------------------------------------ */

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

/** core: placements.postAnnouncement({ actor, ..., sectionCourseId }) */
export const postAnnouncement = (input: {
  actor: Actor;
  body: string;
  endsAt: string | null;
  sectionCourseId: string;
  title: string;
}): Promise<OjtResult<null>> =>
  runOjt(postAnnouncementCore(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

/**
 * core: placements.updateAnnouncement({ actor, announcementId, ... })
 * An edit keeps the row and sends no notice.
 */
export const updateAnnouncement = (input: {
  actor: Actor;
  announcementId: string;
  body: string;
  endsAt: string | null;
  title: string;
}): Promise<OjtResult<null>> =>
  runOjt(
    updateAnnouncementCore({
      actor: input.actor,
      announcementId: input.announcementId,
      body: input.body,
      endsAt: input.endsAt,
      title: input.title,
    })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

/** core: placements.listAdviserAnnouncements({ actor }) */
export const listAdviserAnnouncements = (
  input: ActorInput
): Promise<OjtResult<AnnouncementView[]>> =>
  runOjt(listAdviserAnnouncementsCore({ actor: input.actor })).then((result) =>
    result.ok
      ? { ok: true, value: result.value.map(toAnnouncementView) }
      : result
  );

/** core: placements.removeAnnouncement({ actor, announcementId, reason }) */
export const removeAnnouncement = (input: {
  actor: Actor;
  announcementId: string;
  reason: string;
}): Promise<OjtResult<null>> =>
  runOjt(removeAnnouncementCore(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

/**
 * core: documents.authorizePrivateUpload({ ownerType: "section_course",
 * type: "ojt_template", ownerId: sectionCourseId }), then
 * placements.publishOjtTemplate({ actor, documentId, instructions, kind,
 * sectionCourseId }).
 *
 * The adviser picks the section course. The previous current version of that
 * kind retires in the same core transaction.
 */
export const publishSectionTemplate = async (input: {
  actor: Actor;
  file: UploadedFile;
  instructions: string;
  kind: string;
  sectionCourseId: string;
}): Promise<OjtResult<null>> => {
  if (!isOjtTemplateKind(input.kind)) {
    return {
      failure: {
        code: "VALIDATION",
        message: "Choose one of the seven school forms.",
      },
      ok: false,
    };
  }

  const stored = await runOjt(
    storePrivateUpload({
      actor: input.actor,
      file: input.file,
      ownerId: input.sectionCourseId,
      ownerType: "section_course",
      type: "ojt_template",
    })
  );

  if (!stored.ok) {
    return stored;
  }

  const published = await runOjt(
    publishOjtTemplateCore({
      actor: input.actor,
      documentId: stored.value.documentId,
      instructions: input.instructions,
      kind: input.kind,
      sectionCourseId: input.sectionCourseId,
    })
  );

  return published.ok ? { ok: true, value: null } : published;
};

/**
 * core: documents.openPrivateFile({ actor, documentId })
 * The core checks the record scope and writes the read audit row.
 */
export const readAdviserFile = (input: {
  actor: Actor;
  documentId: string;
}): Promise<OjtResult<{ fileName: string; storageKey: string }>> =>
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
