import {
  readActiveAlerts,
  listFailedNotices,
  readNoticeCounts,
} from "@core/modules/notifications/notifications.public";
import { adminHomeCards } from "@core/modules/reporting/domain/home";
import { listAssignedCorrections } from "@core/modules/requests/requests.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";
import {
  reportingDatabaseError,
  reportingForbiddenError,
} from "./reporting-errors";
import { authorizeReporting } from "./transaction";

export const readAdminHome = Effect.fn("reporting.readAdminHome")(
  function* readAdminHome(input: {
    actor: Actor;
    now: Date;
    queue?: string | null;
  }) {
    yield* authorizeReporting({
      action: "read",
      actor: input.actor,
      resource: "report",
      targetType: "report",
    });

    if (input.actor.role !== "admin") {
      return yield* reportingForbiddenError("action_not_allowed");
    }

    const repository = yield* ReportingRepository;

    const [snapshot, noticeCounts, failedNotices, corrections, alerts] =
      yield* Effect.all(
        [
          repository.readAdminQueue({ now: input.now }),
          readNoticeCounts({ actor: input.actor }).pipe(
            Effect.mapError((cause) =>
              reportingDatabaseError("read_notices", cause)
            )
          ),
          listFailedNotices({ actor: input.actor, limit: 5 }).pipe(
            Effect.mapError((cause) =>
              reportingDatabaseError("read_notices", cause)
            )
          ),
          listAssignedCorrections({ actor: input.actor }).pipe(
            Effect.mapError((cause) =>
              reportingDatabaseError("could_not_read_the_admin_queue", cause)
            )
          ),
          readActiveAlerts(input.actor).pipe(
            Effect.mapError((cause) =>
              reportingDatabaseError("read_notices", cause)
            )
          ),
        ],
        { concurrency: "unbounded" }
      );

    const counts = {
      ...snapshot.counts,
      failedNotices: noticeCounts.failed,
    };

    return {
      cards: adminHomeCards(counts, {
        programs: snapshot.programs.length,
        activations: snapshot.activations.length,
        corrections: corrections.length,
        alerts: alerts.length,
      }),
      work: selectWork(input.queue, snapshot),
      cohort: snapshot.cohort,
      counts,
      failedNotices,
      term: snapshot.term,
      unreadNotices: noticeCounts.unread,
    };
  }
);

const selectWork = (
  queue: string | null | undefined,
  snapshot: { programs: string[]; activations: string[] }
) => {
  if (queue === "programs") {
    return {
      title: "Programs without Advisers",
      items: snapshot.programs,
      href: "/admin/section-courses/new",
      action: "Assign a program Adviser",
    };
  }

  if (queue === "activations") {
    return {
      title: "Failed activation emails",
      items: snapshot.activations,
      href: "/admin/staff/invite#reissue-title",
      action: "Replace an invitation",
    };
  }

  return null;
};
