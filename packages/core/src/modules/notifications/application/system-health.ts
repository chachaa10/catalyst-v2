import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option } from "effect";

import { notificationForbiddenError } from "./notification-errors";
import { EmailQueueRepository } from "./ports/email-queue-repository";
import type { RepositoryEffect } from "./ports/repository-effect";

const reading = <A>(source: RepositoryEffect<A>) =>
  Effect.option(source).pipe(Effect.map(Option.getOrNull));

const backupTime = (raw: string | null, now: Date) => {
  if (raw === null) {
    return null;
  }

  const parsed = DateTime.make(raw);

  if (
    Option.isNone(parsed) ||
    DateTime.toEpochMillis(parsed.value) > now.getTime()
  ) {
    return null;
  }

  return DateTime.toDateUtc(parsed.value).toISOString();
};

export const readSystemHealth = Effect.fn("notifications.readSystemHealth")(
  function* readSystemHealth(actor: Actor) {
    if (actor.role !== "admin") {
      return yield* notificationForbiddenError("action_not_allowed");
    }

    const repo = yield* EmailQueueRepository;
    const now = yield* DateTime.nowAsDate;
    const { health } = repo;

    const metrics = yield* Effect.all({
      database: reading(health.database),
      email: reading(health.email(now)),
      used: reading(health.used(now)),
      limit: reading(repo.resolveDailyLimit()),
      queued: reading(health.queued),
      failed: reading(health.failed),
      processing: reading(health.processing(now)),
      backup: reading(health.backup),
      storageBytes: reading(health.storageBytes),
    });

    return {
      ...metrics,
      backup: backupTime(metrics.backup, now),
      checkedAt: now.toISOString(),
    };
  }
);
