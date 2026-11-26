import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import {
  listFailedNotices,
  readNoticeCounts,
} from "../../notifications/notifications.public";
import { adminHomeCards } from "../domain/home";
import { ReportingRepository } from "./ports/reporting-repository";

/**
 * The home shows the live queue counts, the active term state, the failed
 * notice count, and the open override count.
 */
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
