import { authorize } from "@core/modules/identity/identity.public";
import {
  deriveStudentRecordsPlacementView,
  deriveStudentScheduleView,
} from "@core/modules/placements/domain/records-placement-view";
import type {
  StudentRecordsPlacementView,
  StudentScheduleView,
} from "@core/modules/placements/domain/records-placement-view";
import type { Actor } from "@core/shared/actor";
import { forbiddenError } from "@core/shared/errors";
import { DateTime, Effect } from "effect";

import { RecordsPlacementRepository } from "./ports/records-placement-repository";

const isStudent = (actor: Actor) => actor.role === "student";

export const readStudentPlacementDetail = Effect.fn(
  "placements.readStudentPlacementDetail"
)(function* readStudentPlacementDetail(input: { actor: Actor; now?: Date }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (!isStudent(input.actor)) {
    return yield* forbiddenError(
      "The student placement belongs to the student account."
    );
  }

  const repository = yield* RecordsPlacementRepository;
  const facts = yield* repository.readStudentPlacement({
    userId: input.actor.userId,
  });

  if (facts === null) {
    return null;
  }

  const now = input.now ?? (yield* DateTime.nowAsDate);

  return deriveStudentRecordsPlacementView(
    facts,
    now
  ) satisfies StudentRecordsPlacementView;
});

export const readStudentSchedule = Effect.fn("placements.readStudentSchedule")(
  function* readStudentSchedule(input: { actor: Actor; now?: Date }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "placement",
      targetType: "placement",
    });

    if (!isStudent(input.actor)) {
      return yield* forbiddenError(
        "The student schedule belongs to the student account."
      );
    }

    const repository = yield* RecordsPlacementRepository;
    const facts = yield* repository.readStudentSchedule({
      userId: input.actor.userId,
    });
    const now = input.now ?? (yield* DateTime.nowAsDate);

    return deriveStudentScheduleView(facts, now) satisfies StudentScheduleView;
  }
);
