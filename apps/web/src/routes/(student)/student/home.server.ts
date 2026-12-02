/**
 * The Student Home reads in one request.
 *
 * The earlier load called four adapters that each read the own placement
 * again. Here the placement is read once and shared by the hour, folder, and
 * weekly-report reads. The remaining reads run in one parallel batch. Each
 * read still fails on its own, so a missing step does not hide the others.
 */
import type { Actor } from "@catalyst-v2/core/identity";
import {
  listOwnNotices,
  readNoticeCounts,
} from "@catalyst-v2/core/notifications";
import type { NotificationRow } from "@catalyst-v2/core/notifications";
import {
  listClearances,
  listSectionAnnouncements,
  listWarWeeks,
  readStudentPlacement,
} from "@catalyst-v2/core/placements";
import type {
  AnnouncementRow,
  ClearanceRow,
  FileRef as CoreFileRef,
  StudentPlacementView,
  WarWeekView,
} from "@catalyst-v2/core/placements";

import { toManilaDateInput } from "#lib/ojt/manila.js";
import type {
  AnnouncementView,
  ClearanceSubmissionRow,
  ClearanceView,
  HoursProgress,
  NoticeView,
  PlacementSummary,
  WarWeekRow,
} from "#lib/ojt/views.js";
import { runOjt } from "#lib/server/ojt/result.server.js";
import type { OjtFailure, OjtResult } from "#lib/server/ojt/result.server.js";

const fileHref = (documentId: string) => `/student/files/${documentId}`;

const toFileRef = (file: CoreFileRef | null | undefined) =>
  file
    ? {
        fileName: file.fileName,
        href: fileHref(file.documentId),
        sizeBytes: file.sizeBytes,
      }
    : null;

const toNoticeView = (row: NotificationRow): NoticeView => ({
  createdAt: row.createdAt,
  id: row.id,
  readAt: row.readAt,
  relatedId: row.relatedId,
  relatedType: row.relatedType,
  status: row.status,
  subject: row.subject,
  template: row.template,
});

const toAnnouncement = (row: AnnouncementRow): AnnouncementView => ({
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

const decisionOf = (value: string | null) =>
  value === "cleared" || value === "returned" ? value : "in_review";

const stateOf = (
  row: Pick<ClearanceRow, "status" | "latestDecision" | "submittedAt">
) => {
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

const toClearance = (row: ClearanceRow): ClearanceView => ({
  adviserName: row.adviserName,
  hostName: row.companyName,
  requiredKinds: [],
  route: row.companyId === null ? "outside" : "portal",
  state: stateOf(row),
  submissions: row.revisions.map((revision): ClearanceSubmissionRow => ({
    decidedAt: revision.decidedAt,
    decision: decisionOf(revision.decision),
    evidence: revision.evidence.map((item) => ({
      file: {
        fileName: item.fileName,
        href: fileHref(item.documentId),
        sizeBytes: item.sizeBytes,
      },
      kind: item.kind,
    })),
    id: revision.id,
    returnReason: revision.returnReason,
    revision: revision.revision,
    submittedAt: revision.submittedAt,
  })),
});

const toWeek = (week: WarWeekView): WarWeekRow => ({
  decidedAt: week.decidedAt,
  id: week.id,
  returnReason: week.returnReason,
  revision: week.revision,
  signedFile: toFileRef(week.signedFile),
  status: week.status === "recorded" ? "hours_recorded" : week.status,
  studentName: week.studentName,
  submittedAt: week.submittedAt,
  totalMinutes: week.totalMinutes,
  weekEnd: toManilaDateInput(week.weekEnd),
  weekNumber: week.weekNumber,
  weekStart: toManilaDateInput(week.weekStart),
});

const toPlacement = (row: StudentPlacementView): PlacementSummary => ({
  adviserName: row.adviserName,
  companyName: row.companyName,
  department: null,
  id: row.id,
  programCode: row.programCode,
  route: row.route,
  sectionCourseCode: row.sectionCourseCode,
  startedAt: row.startedAt,
  status: row.status,
  supervisorName: row.supervisorName,
});

const failed = <T>(failure: OjtFailure): OjtResult<T> => ({
  failure,
  ok: false,
});

const hoursOf = (
  placement: OjtResult<StudentPlacementView | null>
): OjtResult<HoursProgress> => {
  if (!placement.ok) {
    return failed(placement.failure);
  }
  if (placement.value === null) {
    return failed({
      code: "NOT_FOUND",
      message: "The adviser has not cleared a placement yet.",
    });
  }
  return { ok: true, value: placement.value.hours };
};

export interface NoticeBoard {
  counts: { failed: number; unread: number };
  notices: NoticeView[];
}

export interface StudentHomeData extends NoticeBoard {
  announcements: OjtResult<AnnouncementView[]>;
  clearance: OjtResult<ClearanceView | null>;
  hours: OjtResult<HoursProgress>;
  placement: OjtResult<PlacementSummary | null>;
  warWeeks: OjtResult<WarWeekRow[]>;
}

/** The interactive notice board. Used by the Home load and the scoped query. */
export const loadOwnNoticeBoard = async (
  actor: Actor
): Promise<NoticeBoard> => {
  const [notices, counts] = await Promise.all([
    runOjt(listOwnNotices({ actor, limit: 5 })),
    runOjt(readNoticeCounts({ actor })),
  ]);
  return {
    counts: counts.ok ? counts.value : { failed: 0, unread: 0 },
    notices: notices.ok ? notices.value.map(toNoticeView) : [],
  };
};

/**
 * One placement read feeds four cards. The other reads have no overlap, so
 * they go out together after the placement id is known.
 */
export const loadStudentHome = async (
  actor: Actor
): Promise<StudentHomeData> => {
  const placement = await runOjt(readStudentPlacement({ actor }));
  const placementId = placement.ok ? (placement.value?.id ?? null) : null;

  const [clearance, announcements, board, weeks] = await Promise.all([
    runOjt(listClearances({ actor })).then(
      (result): OjtResult<ClearanceView | null> =>
        result.ok
          ? {
              ok: true,
              value:
                result.value.length > 0 ? toClearance(result.value[0]) : null,
            }
          : failed(result.failure)
    ),
    runOjt(listSectionAnnouncements({ actor })).then(
      (result): OjtResult<AnnouncementView[]> =>
        result.ok
          ? { ok: true, value: result.value.map(toAnnouncement) }
          : failed(result.failure)
    ),
    loadOwnNoticeBoard(actor),
    placementId === null
      ? Promise.resolve<OjtResult<WarWeekRow[]>>({ ok: true, value: [] })
      : runOjt(listWarWeeks({ actor, placementId })).then(
          (result): OjtResult<WarWeekRow[]> =>
            result.ok
              ? { ok: true, value: result.value.map(toWeek) }
              : failed(result.failure)
        ),
  ]);

  return {
    announcements,
    clearance,
    counts: board.counts,
    notices: board.notices,
    hours: hoursOf(placement),
    placement: placement.ok
      ? {
          ok: true,
          value: placement.value === null ? null : toPlacement(placement.value),
        }
      : failed(placement.failure),
    warWeeks: weeks,
  };
};
