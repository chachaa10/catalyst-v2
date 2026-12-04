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
  AdviserClearanceRow,
  AdviserNarrativeRow,
  NarrativeStatus,
  WarWeekRow,
} from "#lib/ojt/views.js";

import { runOjt } from "./result.server.js";
import type { ActorInput, OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

const adviserFileHref = (documentId: string) => `/adviser/files/${documentId}`;

const toFileRef = (file: CoreFileRef | null | undefined) =>
  file
    ? {
        fileName: file.fileName,
        href: adviserFileHref(file.documentId),
        sizeBytes: file.sizeBytes,
      }
    : null;

const toManilaDay = (value: string) => toManilaDateInput(value);

const toWarStatus = (status: WarWeekView["status"]) =>
  status === "recorded" ? "hours_recorded" : status;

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

const toSubmissionDecision = (decision: string | null) => {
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

const toClearanceSubmissions = (row: CoreClearanceRow) =>
  row.revisions.map((revision) => ({
    decidedAt: revision.decidedAt,
    decision: toSubmissionDecision(revision.decision),
    evidence: revision.evidence.map((item) => ({
      file: {
        fileName: item.fileName,
        href: adviserFileHref(item.documentId),
        sizeBytes: item.sizeBytes,
      },
      kind: item.kind,
    })),
    id: revision.id,
    returnReason: revision.returnReason,
    revision: revision.revision,
    submittedAt: revision.submittedAt,
  }));

const toClearanceRow = (row: CoreClearanceRow) => ({
  companyName: row.companyName,
  id: row.id,
  returnReason: row.returnReason,
  revision: row.latestRevision ?? 0,
  route: row.companyId === null ? "outside" : "portal",
  state: toClearanceState(row),
  studentName: row.studentName,
  submittedAt: row.submittedAt ?? "",
});

const toClearanceView = (row: CoreClearanceRow) => ({
  adviserName: row.adviserName,
  hostName: row.companyName,
  requiredKinds: [...clearanceEvidenceKinds],
  route: row.companyId === null ? "outside" : "portal",
  state: toClearanceState(row),
  submissions: toClearanceSubmissions(row),
});

const toNarrativeRow = (row: NarrativeQueueRow) => ({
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
  status: row.status,
  studentName: row.studentName,
  submittedAt: row.submittedAt,
  targetMinutes: row.targetMinutes,
});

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
) => ({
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

const toPlacementRow = (row: CoreAdviserPlacementRow) => ({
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

const pendingClearances = async (actor: Actor) => {
  const result = await runOjt(listClearances({ actor, status: "pending" }));

  return result.ok
    ? { ok: true, value: result.value.map(toClearanceRow) }
    : result;
};

export const readAdviserDashboard = async (input: ActorInput) => {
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

export const listAdviserWarQueue = async (input: {
  actor: Actor;
  search: string;
}) => {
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

export const getAdviserWar = async (input: {
  actor: Actor;
  submissionId: string;
}) => {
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

const pendingSubmissionId = async (actor: Actor, reportId: string) => {
  const queue = await runOjt(listWarQueue({ actor }));

  if (!queue.ok) {
    return queue;
  }

  const row = queue.value.find(
    (entry) => entry.reportId === reportId && entry.status === "in_review"
  );

  if (row === undefined || row.id === undefined || row.id === "") {
    return {
      failure: {
        code: "NOT_FOUND",
        message: "This week holds no signed report that waits for a decision.",
      },
      ok: false,
    } satisfies OjtResult<string>;
  }

  return { ok: true, value: row.id } satisfies OjtResult<string>;
};

export const recordWarHours = async (input: {
  actor: Actor;
  minutes: number;
  submissionId: string;
}) => {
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

  return result.ok
    ? ({ ok: true, value: null } satisfies OjtResult<null>)
    : result;
};

export const returnWar = async (input: {
  actor: Actor;
  reason: string;
  submissionId: string;
}) => {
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

  return result.ok
    ? ({ ok: true, value: null } satisfies OjtResult<null>)
    : result;
};

export const listAdviserPlacements = async (input: ActorInput) =>
  await runOjt(listAdviserPlacementsCore({ actor: input.actor })).then(
    (result) =>
      result.ok ? { ok: true, value: result.value.map(toPlacementRow) } : result
  );

export const getAdviserPlacement = async (input: {
  actor: Actor;
  placementId: string;
}) => {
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

export const listAdviserClearances = async (input: ActorInput) =>
  await pendingClearances(input.actor);

export const getAdviserClearance = async (input: {
  actor: Actor;
  clearanceId: string;
}) => {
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

export const decideClearance = async (input: {
  actor: Actor;
  clearanceId: string;
  decision: "cleared" | "returned";
  endsAt?: string | null;
  expectedRevision: number;
  reason: string;
  startsAt?: string | null;
  supervisorName?: string | null;
}) =>
  await runOjt(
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

export const decideNarrativeReport = async (input: {
  actor: Actor;
  decision: "accepted" | "returned";
  reason: string;
  submissionId: string;
}) =>
  await runOjt(
    decideNarrativeReportCore({
      actor: input.actor,
      decision: input.decision === "accepted" ? "accept" : "return",
      reason: input.reason,
      submissionId: input.submissionId,
    })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

export const listAdviserNarratives = async (input: ActorInput) =>
  await runOjt(readAdviserQueue({ actor: input.actor })).then((result) =>
    result.ok
      ? { ok: true, value: result.value.narratives.map(toNarrativeRow) }
      : result
  );

export interface AdviserReviewQueueSources {
  folders: OjtResult<AdviserClearanceRow[]>;
  narratives: OjtResult<AdviserNarrativeRow[]>;
  war: OjtResult<WarWeekRow[]>;
}

const listUnavailable = (message: string) => ({
  failure: { code: "UNAVAILABLE", message },
  ok: false,
});

export const readAdviserReviewQueue = async (input: ActorInput) => {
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

export const listAdviserSectionCourses = async (input: ActorInput) =>
  await runOjt(readSectionContexts({ actor: input.actor })).then((result) =>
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

export const listAdviserPrograms = async (input: ActorInput) =>
  await runOjt(listProgramsCore({ actor: input.actor })).then((result) =>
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

export const setProgramHoursTarget = async (input: {
  actor: Actor;
  minutes: number;
  programId: string;
}) =>
  await runOjt(
    setProgramHoursTargetCore({
      actor: input.actor,
      id: input.programId,
      minutes: input.minutes,
    })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

export const listAdviserTemplates = async (input: ActorInput) =>
  await runOjt(listOjtTemplates({ actor: input.actor })).then((result) =>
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

export const postAnnouncement = async (input: {
  actor: Actor;
  body: string;
  endsAt: string | null;
  sectionCourseId: string;
  title: string;
}) =>
  await runOjt(postAnnouncementCore(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

export const updateAnnouncement = async (input: {
  actor: Actor;
  announcementId: string;
  body: string;
  endsAt: string | null;
  title: string;
}) =>
  await runOjt(
    updateAnnouncementCore({
      actor: input.actor,
      announcementId: input.announcementId,
      body: input.body,
      endsAt: input.endsAt,
      title: input.title,
    })
  ).then((result) => (result.ok ? { ok: true, value: null } : result));

export const listAdviserAnnouncements = async (input: ActorInput) =>
  await runOjt(listAdviserAnnouncementsCore({ actor: input.actor })).then(
    (result) =>
      result.ok
        ? { ok: true, value: result.value.map(toAnnouncementView) }
        : result
  );

export const removeAnnouncement = async (input: {
  actor: Actor;
  announcementId: string;
  reason: string;
}) =>
  await runOjt(removeAnnouncementCore(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

export const publishSectionTemplate = async (input: {
  actor: Actor;
  file: UploadedFile;
  instructions: string;
  kind: string;
  sectionCourseId: string;
}) => {
  if (!isOjtTemplateKind(input.kind)) {
    return {
      failure: {
        code: "VALIDATION",
        message: "Choose one of the seven school forms.",
      },
      ok: false,
    };
  }

  const stored = await runOjt<{ documentId: string }, unknown>(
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

export const readAdviserFile = async (input: {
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
