import {
  getApplication,
  listApplications,
} from "@catalyst-v2/core/applications";
import type { ApplicationRow } from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import { readStudentSchedule } from "@catalyst-v2/core/placements";

import type {
  SchedulePageItem,
  SchedulePageView,
} from "#lib/features/student/placement/schedule-types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export type ScheduleLoadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: SchedulePageView };

const failureMessage = (cause: unknown, fallback: string) => {
  const failure = diagnose(cause);
  const message = failure.message.trim();

  return message.length > 0 ? message : fallback;
};

const errorResult = (cause: unknown, fallback: string) =>
  ({
    kind: "error",
    message: failureMessage(cause, fallback),
  }) satisfies ScheduleLoadResult;

const upcomingOfferOf = (row: ApplicationRow, now: number) => {
  if (row.offerStatus !== "open" || row.offerDeadline === null) {
    return null;
  }

  const deadline = Date.parse(row.offerDeadline);

  if (Number.isNaN(deadline) || deadline < now) {
    return null;
  }

  return { deadline: row.offerDeadline, row };
};

const nextStepDetail = (row: ApplicationRow) => {
  if (row.nextStepNote === null || row.nextStepNote.trim().length === 0) {
    return row.postingTitle;
  }

  return `${row.postingTitle} · ${row.nextStepNote}`;
};

const nextStepItemFor = (row: ApplicationRow, now: number) => {
  if (row.nextStepAt === null) {
    return null;
  }

  const stepAt = Date.parse(row.nextStepAt);

  const sameAsOffer =
    row.offerStatus === "open" && row.offerDeadline === row.nextStepAt;

  if (Number.isNaN(stepAt) || stepAt < now || sameAsOffer) {
    return null;
  }

  return {
    allDay: false,
    at: row.nextStepAt,
    detail: nextStepDetail(row),
    href: `/student/applications/${row.applicationId}`,
    id: `next-step-${row.applicationId}`,
    kind: "next_step",
    title: `Next step for ${row.companyName}`,
  } satisfies SchedulePageItem;
};

const offerItemFor = (
  row: ApplicationRow,
  offerId: string | null,
  offerDeadline: string
) =>
  ({
    allDay: false,
    at: offerDeadline,
    detail: row.postingTitle,
    href:
      offerId === null
        ? `/student/applications/${row.applicationId}`
        : `/student/offers/${offerId}`,
    id: `offer-${row.applicationId}`,
    kind: "offer_deadline",
    title: `Offer deadline for ${row.companyName}`,
  }) satisfies SchedulePageItem;

export const loadStudentSchedule = async (actor: Actor) => {
  const [scheduleResult, applicationsResult] = await Promise.all([
    runServerEffect(readStudentSchedule({ actor })),
    runServerEffect(listApplications({ actor, search: "" })),
  ]);

  if (!scheduleResult.ok) {
    return errorResult(
      scheduleResult.error,
      "We could not load your schedule. Try again."
    );
  }

  if (!applicationsResult.ok) {
    return errorResult(
      applicationsResult.error,
      "We could not load your applications. Try again."
    );
  }

  const now = Date.now();

  const offerEntries = applicationsResult.value.flatMap((row) => {
    const offer = upcomingOfferOf(row, now);

    return offer === null ? [] : [offer];
  });

  const offerResults = await Promise.all(
    offerEntries.map(async (entry) => ({
      detail: await runServerEffect(
        getApplication({ actor, applicationId: entry.row.applicationId })
      ),
      entry,
    }))
  );

  const failedOffer = offerResults.find((result) => !result.detail.ok);

  if (failedOffer !== undefined && !failedOffer.detail.ok) {
    return errorResult(
      failedOffer.detail.error,
      "We could not load your application. Try again."
    );
  }

  const offerItems = offerResults.flatMap((result) =>
    result.detail.ok
      ? [
          offerItemFor(
            result.entry.row,
            result.detail.value.offerId,
            result.entry.deadline
          ),
        ]
      : []
  );

  const nextStepItems = applicationsResult.value.flatMap((row) => {
    const item = nextStepItemFor(row, now);

    return item === null ? [] : [item];
  });

  const items = [
    ...scheduleResult.value.items,
    ...offerItems,
    ...nextStepItems,
  ].toSorted((left, right) => {
    const diff = Date.parse(left.at) - Date.parse(right.at);

    return diff === 0 ? left.id.localeCompare(right.id) : diff;
  });

  return {
    kind: "ready",
    value: {
      items,
      placement: scheduleResult.value.placement,
    },
  } satisfies ScheduleLoadResult;
};
