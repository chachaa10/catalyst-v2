import {
  getApplication,
  listApplications,
} from "@catalyst-v2/core/applications";
import { listOwnNotices } from "@catalyst-v2/core/notifications";
import {
  listSectionAnnouncements,
  readStudentPlacement,
} from "@catalyst-v2/core/placements";

import type { RoleHomeRead as Read } from "#lib/features/role-home/role-home.ts";
import { studentGreeting } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

type ReadFailure = Exclude<Read<never>, { kind: "ready" }>;

type EffectRead<Value> =
  | { readonly ok: true; readonly value: Value }
  | { readonly ok: false; readonly error: unknown };

interface PlacementValue {
  adviserName: string;
  companyName: string;
  hours: { recordedMinutes: number; targetMinutes: number | null };
  id: string;
  narrativeStatus: string;
  ojtComplete: boolean;
  pefBlockedReason: string | null;
  pefOpen: boolean;
  programCode: string;
  route: string;
  sectionCourseCode: string;
  startedAt: string;
  status: string;
  supervisorName: string | null;
}

interface ApplicationValue {
  applicationId: string;
  companyName: string;
  nextStepAt: string | null;
  nextStepNote: string | null;
  offerDeadline: string | null;
  offerStatus: string | null;
  postingTitle: string;
  status: string;
  submittedAt: string;
}

interface AnnouncementValue {
  adviserName: string;
  body: string;
  endsAt: string | null;
  id: string;
  postedAt: string;
  status: string;
  title: string;
}

interface NoticeValue {
  body: string;
  createdAt: string;
  id: string;
  subject: string;
}

type AnnouncementView = Omit<AnnouncementValue, "status">;

interface Deadline {
  at: string;
  href: string;
  label: string;
  title: string;
}

const failureOf = (error: Parameters<typeof diagnose>[0]) => {
  const failure = diagnose(error);

  const outcome: ReadFailure =
    failure.code === "NOT_FOUND"
      ? { kind: "empty" }
      : { kind: "error", message: failure.message };

  return outcome;
};

const parseTime = (value: string | null) => {
  if (value === null) {
    return null;
  }

  const time = new Date(value).getTime();

  return Number.isNaN(time) ? null : time;
};

const placementReadOf = (result: EffectRead<PlacementValue>) =>
  result.ok
    ? ({
        kind: "ready",
        value: {
          adviserName: result.value.adviserName,
          companyName: result.value.companyName,
          hours: {
            recordedMinutes: result.value.hours.recordedMinutes,
            targetMinutes: result.value.hours.targetMinutes,
          },
          id: result.value.id,
          narrativeStatus: result.value.narrativeStatus,
          ojtComplete: result.value.ojtComplete,
          pefBlockedReason: result.value.pefBlockedReason,
          pefOpen: result.value.pefOpen,
          programCode: result.value.programCode,
          route: result.value.route,
          sectionCourseCode: result.value.sectionCourseCode,
          startedAt: result.value.startedAt,
          status: result.value.status,
          supervisorName: result.value.supervisorName,
        },
      } satisfies Read<PlacementValue>)
    : failureOf(result.error);

const applicationsReadOf = (result: EffectRead<readonly ApplicationValue[]>) =>
  result.ok
    ? ({
        kind: "ready",
        value: result.value.map((row) => ({
          applicationId: row.applicationId,
          companyName: row.companyName,
          nextStepAt: row.nextStepAt,
          nextStepNote: row.nextStepNote,
          offerDeadline: row.offerDeadline,
          offerStatus: row.offerStatus,
          postingTitle: row.postingTitle,
          status: row.status,
          submittedAt: row.submittedAt,
        })),
      } satisfies Read<ApplicationValue[]>)
    : failureOf(result.error);

const announcementsReadOf = (
  result: EffectRead<readonly AnnouncementValue[]>
) =>
  result.ok
    ? ({
        kind: "ready",
        value: result.value
          .filter((row) => row.status !== "removed" && row.status !== "expired")
          .slice(0, 3)
          .map((row) => ({
            adviserName: row.adviserName,
            body: row.body,
            endsAt: row.endsAt,
            id: row.id,
            postedAt: row.postedAt,
            title: row.title,
          })),
      } satisfies Read<AnnouncementView[]>)
    : failureOf(result.error);

const activityReadOf = (result: EffectRead<readonly NoticeValue[]>) =>
  result.ok
    ? ({
        kind: "ready",
        value: result.value.slice(0, 5).map((row) => ({
          body: row.body,
          createdAt: row.createdAt,
          id: row.id,
          subject: row.subject,
        })),
      } satisfies Read<NoticeValue[]>)
    : failureOf(result.error);

const activeApplicationsOf = (rows: readonly ApplicationValue[]) =>
  rows.filter(
    (row) =>
      row.status === "submitted" ||
      row.status === "under_review" ||
      row.status === "shortlisted" ||
      row.status === "interview" ||
      row.status === "offered"
  );

const deadlinesOf = (
  rows: readonly ApplicationValue[],
  offerHref: string | null
) =>
  rows
    .flatMap((row) => {
      const items: Deadline[] = [];

      if (row.offerStatus === "open" && row.offerDeadline !== null) {
        items.push({
          at: row.offerDeadline,
          href: offerHref ?? `/student/applications/${row.applicationId}`,
          label: "Offer response deadline",
          title: `${row.companyName} · ${row.postingTitle}`,
        });
      }

      if (row.nextStepAt !== null) {
        items.push({
          at: row.nextStepAt,
          href: `/student/applications/${row.applicationId}`,
          label: "Interview or next step",
          title: `${row.companyName} · ${row.postingTitle}`,
        });
      }

      return items;
    })
    .filter((deadline) => {
      const time = parseTime(deadline.at);

      return time !== null && time >= Date.now();
    })
    .toSorted(
      (left, right) => (parseTime(left.at) ?? 0) - (parseTime(right.at) ?? 0)
    )
    .slice(0, 5);

const offerHrefOf = async (
  actor: Parameters<typeof listApplications>[0]["actor"],
  applicationId: string
) => {
  const detail = await runServerEffect(
    getApplication({ actor, applicationId })
  );

  return detail.ok && detail.value.offerId !== null
    ? `/student/offers/${detail.value.offerId}`
    : `/student/applications/${applicationId}`;
};

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const deferred = (async () => {
    const greeting = studentGreeting();

    const [
      placementResult,
      applicationsResult,
      announcementsResult,
      noticesResult,
    ] = await Promise.all([
      runServerEffect(readStudentPlacement({ actor })),
      runServerEffect(listApplications({ actor, search: "" })),
      runServerEffect(listSectionAnnouncements({ actor })),
      runServerEffect(listOwnNotices({ actor, limit: 5 })),
    ]);

    const placement = placementReadOf(placementResult);
    const applications = applicationsReadOf(applicationsResult);
    const appRows = applications.kind === "ready" ? applications.value : [];

    const pendingOffer =
      appRows.find((row) => row.offerStatus === "open") ?? null;

    const offerHref =
      pendingOffer === null
        ? null
        : await offerHrefOf(actor, pendingOffer.applicationId);

    return {
      activeApplications: activeApplicationsOf(appRows),
      activity: activityReadOf(noticesResult),
      announcements: announcementsReadOf(announcementsResult),
      applications,
      deadlines: deadlinesOf(appRows, offerHref),
      greeting,
      offerHref,
      pendingOffer,
      placement,
    };
  })();

  return { deferred };
}) satisfies PageServerLoad;
