import { authorize } from "@core/modules/identity/identity.public";
import {
  listFailedNotices,
  readNoticeCounts,
} from "@core/modules/notifications/notifications.public";
import { adminHomeCards } from "@core/modules/reporting/domain/home";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";

export const readAdminHome = Effect.fn("reporting.readAdminHome")(
  function* readAdminHome(input: { actor: Actor; now: Date }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "report",
      targetType: "report",
    });
    const repository = yield* ReportingRepository;

    const [snapshot, noticeCounts, failedNotices] = yield* Effect.all(
      [
        repository.readAdminQueue({ now: input.now }),
        readNoticeCounts({ actor: input.actor }),
        listFailedNotices({ actor: input.actor, limit: 5 }),
      ],
      { concurrency: "unbounded" }
    );

    const counts = {
      ...snapshot.counts,
      failedNotices: noticeCounts.failed,
    };

    return {
      cards: adminHomeCards(counts),
      counts,
      failedNotices,
      term: snapshot.term,
      unreadNotices: noticeCounts.unread,
    };
  }
);
