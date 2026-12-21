import {
  getApplication,
  listApplications,
} from "@catalyst-v2/core/applications";
import { listOwnNotices } from "@catalyst-v2/core/notifications";
import {
  listSectionAnnouncements,
  readStudentPlacement,
} from "@catalyst-v2/core/placements";

import { studentGreeting } from "#lib/features/student/format.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import type { PageServerLoad } from "./$types";

type Read<T> =
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | { kind: "ready"; value: T };

const failureOf = (error: Parameters<typeof diagnose>[0]) => {
  const failure = diagnose(error);

  const outcome: { kind: "empty" } | { kind: "error"; message: string } =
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

export const load = (async ({ parent }) => {
  const { actor } = await parent();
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

  const placement: Read<{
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
  }> = placementResult.ok
    ? {
        kind: "ready",
        value: {
          adviserName: placementResult.value.adviserName,
          companyName: placementResult.value.companyName,
          hours: {
            recordedMinutes: placementResult.value.hours.recordedMinutes,
            targetMinutes: placementResult.value.hours.targetMinutes,
          },
          id: placementResult.value.id,
          narrativeStatus: placementResult.value.narrativeStatus,
          ojtComplete: placementResult.value.ojtComplete,
          pefBlockedReason: placementResult.value.pefBlockedReason,
          pefOpen: placementResult.value.pefOpen,
          programCode: placementResult.value.programCode,
          route: placementResult.value.route,
          sectionCourseCode: placementResult.value.sectionCourseCode,
          startedAt: placementResult.value.startedAt,
          status: placementResult.value.status,
          supervisorName: placementResult.value.supervisorName,
        },
      }
    : failureOf(placementResult.error);

  const applications: Read<
    {
      applicationId: string;
      companyName: string;
      nextStepAt: string | null;
      nextStepNote: string | null;
      offerDeadline: string | null;
      offerStatus: string | null;
      postingTitle: string;
      status: string;
      submittedAt: string;
    }[]
  > = applicationsResult.ok
    ? {
        kind: "ready",
        value: applicationsResult.value.map((row) => ({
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
      }
    : failureOf(applicationsResult.error);

  const appRows = applications.kind === "ready" ? applications.value : [];

  const pendingOffer =
    appRows.find((row) => row.offerStatus === "open") ?? null;

  let offerHref: string | null = null;

  if (pendingOffer !== null) {
    const detail = await runServerEffect(
      getApplication({ actor, applicationId: pendingOffer.applicationId })
    );

    offerHref =
      detail.ok && detail.value.offerId !== null
        ? `/student/offers/${detail.value.offerId}`
        : `/student/applications/${pendingOffer.applicationId}`;
  }

  const activeApplications = appRows.filter(
    (row) =>
      row.status === "submitted" ||
      row.status === "under_review" ||
      row.status === "shortlisted" ||
      row.status === "interview" ||
      row.status === "offered"
  );

  const deadlines = appRows
    .flatMap((row) => {
      const items: {
        at: string;
        href: string;
        label: string;
        title: string;
      }[] = [];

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

  const announcements: Read<
    {
      adviserName: string;
      body: string;
      endsAt: string | null;
      id: string;
      postedAt: string;
      title: string;
    }[]
  > = announcementsResult.ok
    ? {
        kind: "ready",
        value: announcementsResult.value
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
      }
    : failureOf(announcementsResult.error);

  const activity: Read<
    { body: string; createdAt: string; id: string; subject: string }[]
  > = noticesResult.ok
    ? {
        kind: "ready",
        value: noticesResult.value.slice(0, 5).map((row) => ({
          body: row.body,
          createdAt: row.createdAt,
          id: row.id,
          subject: row.subject,
        })),
      }
    : failureOf(noticesResult.error);

  return {
    activeApplications,
    activity,
    announcements,
    applications,
    deadlines,
    greeting,
    offerHref,
    pendingOffer,
    placement,
  };
}) satisfies PageServerLoad;
