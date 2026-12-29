import {
  listFailedNotices,
  readNoticeCounts,
} from "@core/modules/notifications/notifications.public";
import { adminHomeCards } from "@core/modules/reporting/domain/home";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";
import {
  reportingDatabaseError,
  reportingForbiddenError,
} from "./reporting-errors";
import { authorizeReporting } from "./transaction";

export const readAdminHome = Effect.fn("reporting.readAdminHome")(
  function* readAdminHome(input: { actor: Actor; now: Date }) {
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

    const [snapshot, noticeCounts, failedNotices] = yield* Effect.all(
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
      ],
      { concurrency: "unbounded" }
    );

    const counts = {
      ...snapshot.counts,
      failedNotices: noticeCounts.failed,
    };

    return {
      cards: adminHomeCards(counts),
      cohort: snapshot.cohort,
      counts,
      failedNotices,
      term: snapshot.term,
      unreadNotices: noticeCounts.unread,
    };
  }
);
