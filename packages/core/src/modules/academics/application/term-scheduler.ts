import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Result } from "effect";

import { authorizeAcademics } from "./authorize";
import {
  CohortSettingsRepository,
  inCohortTransaction,
  validateCohortSchedule,
} from "./cohort-settings";

export const scheduleTermTransitions = Effect.fn(
  "academics.scheduleTermTransitions"
)(function* scheduleTermTransitions(input: {
  actor: Actor;
  autoActivateAt: string | null;
  autoCloseAt: string | null;
  termId: string;
}) {
  yield* authorizeAcademics({
    action: "update",
    actor: input.actor,
    resource: "term",
    targetId: input.termId,
    targetType: "academic_term",
  });

  const schedule = validateCohortSchedule(input);

  if (Result.isFailure(schedule)) {
    return yield* schedule.failure;
  }

  const repository = yield* CohortSettingsRepository;

  return yield* inCohortTransaction(
    "Could not save the term transition schedule.",
    repository.scheduleTermTransitions({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      autoActivateAt: schedule.success.autoActivateAt,
      autoCloseAt: schedule.success.autoCloseAt,
      termId: input.termId,
    })
  );
});

export const runScheduledTransitions = Effect.fn(
  "academics.runScheduledTransitions"
)(function* runScheduledTransitions(input: { actor: Actor; now?: Date }) {
  yield* authorizeAcademics({
    action: "state",
    actor: input.actor,
    resource: "term",
    targetType: "academic_term",
  });
  const repository = yield* CohortSettingsRepository;

  return yield* inCohortTransaction(
    "Could not run the scheduled term transitions.",
    repository.runScheduledTransitions({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      now: input.now ?? (yield* DateTime.nowAsDate),
    })
  );
});

export const overrideTermState = Effect.fn("academics.overrideTermState")(
  function* overrideTermState(input: {
    actor: Actor;
    note: string;
    state: "active" | "closed";
    termId: string;
  }) {
    yield* authorizeAcademics({
      action: "state",
      actor: input.actor,
      resource: "term",
      targetId: input.termId,
      targetType: "academic_term",
    });
    const repository = yield* CohortSettingsRepository;

    return yield* inCohortTransaction(
      "Could not apply the manual term override.",
      repository.overrideTermState({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        note: input.note,
        state: input.state,
        termId: input.termId,
      })
    );
  }
);
