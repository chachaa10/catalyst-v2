import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Option } from "effect";

import { notificationForbiddenError } from "./notification-errors";
import { EmailQueueRepository } from "./ports/email-queue-repository";
import type { RepositoryEffect } from "./ports/repository-effect";
import { inNotificationTransaction } from "./transaction";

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

    const alerts = yield* Effect.option(readActiveAlerts(actor));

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
      alerts: Option.getOrNull(alerts),
      backup: backupTime(metrics.backup, now),
      checkedAt: now.toISOString(),
    };
  }
);

const incidents = [
  ["outage", "Email service unavailable"],
  ["quota", "Daily email limit reached"],
  ["delivery", "Three consecutive email deliveries failed"],
  ["processing", "Background processing lease expired"],
  ["storage", "File storage is at least 90% full"],
  ["backup", "Latest backup failed"],
] as const;

const outageStatus = (email: string | null) => {
  if (email === "Authentication failed" || email === "Mailer unavailable") {
    return true;
  }

  return email === "Provider accepted last email" ? false : null;
};

const backupStatus = (failure: string | null, success: string | null) => {
  if (failure === null) {
    return success === null ? null : false;
  }

  return success === null || failure > success;
};

export const readEmailSettings = Effect.fn("notifications.readEmailSettings")(
  function* readEmailSettings(actor: Actor) {
    if (actor.role !== "admin") {
      return yield* notificationForbiddenError("action_not_allowed");
    }

    const repository = yield* EmailQueueRepository;

    return { limit: yield* repository.resolveDailyLimit() };
  }
);

export const updateEmailSettings = Effect.fn(
  "notifications.updateEmailSettings"
)(function* updateEmailSettings(input: { actor: Actor; dailyLimit: number }) {
  if (input.actor.role !== "admin") {
    return yield* notificationForbiddenError("action_not_allowed");
  }

  const repository = yield* EmailQueueRepository;
  const previous = yield* repository.resolveDailyLimit();

  const limit = yield* repository.setDailyLimit(
    Math.max(1, Math.floor(input.dailyLimit))
  );

  return { limit, previous };
});

export const observeSystemHealth = Effect.fn(
  "notifications.observeSystemHealth"
)(function* observeSystemHealth() {
  return yield* inNotificationTransaction(
    "create_notice",
    Effect.gen(function* reconcileIncidents() {
      const repo = yield* EmailQueueRepository;
      const { health } = repo;
      yield* health.lock;
      const now = yield* DateTime.nowAsDate;
      const previous = yield* health.open;
      const email = yield* health.email(now);
      const used = yield* health.used(now);
      const limit = yield* repo.resolveDailyLimit();
      const failure = backupTime(yield* health.backupFailure, now);
      const success = backupTime(yield* health.backup, now);

      const active = {
        outage: outageStatus(email),
        quota:
          email === "Quota paused" || (used === null ? null : used >= limit),
        delivery: yield* health.repeated,
        processing: (yield* health.processing(now)) === "Expired lease",
        storage:
          BigInt(yield* health.storageBytes) * 10n >= 9n * 8n * 1024n ** 3n,
        backup: backupStatus(failure, success),
      };

      const open = new Set(previous);
      const alerts: { code: string; title: string }[] = [];

      for (const [code, title] of incidents) {
        if (active[code] === false) {
          open.delete(code);
        }

        if (active[code] === true && !open.has(code)) {
          open.add(code);
          alerts.push({ code, title });
        }
      }

      if (alerts.length || previous.length !== open.size) {
        yield* health.save([...open], alerts);
      }
    })
  );
});

export const readActiveAlerts = Effect.fn("notifications.readActiveAlerts")(
  function* readActiveAlerts(actor: Actor) {
    if (actor.role !== "admin") {
      return yield* notificationForbiddenError("action_not_allowed");
    }

    const repo = yield* EmailQueueRepository;
    const open = yield* repo.health.open;

    return incidents.flatMap(([code, title]) =>
      open.includes(code) ? [title] : []
    );
  }
);
