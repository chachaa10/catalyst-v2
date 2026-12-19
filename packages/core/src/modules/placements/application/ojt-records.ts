import { authorize } from "@core/modules/identity/identity.public";
import {
  deriveOjtRecordsDetailView,
  deriveOjtRecordsListView,
  type OjtRecordsDetailView,
  type OjtRecordsListView,
} from "@core/modules/placements/domain/ojt-records-view";
import type { Actor } from "@core/shared/actor";
import { forbiddenError, notFoundError, validationError } from "@core/shared/errors";
import { DateTime, Effect, Option, Schema } from "effect";

import { OjtRecordsRepository } from "./ports/ojt-records-repository";

const placementSlugSchema = Schema.String.pipe(
  Schema.check(Schema.isMinLength(1), Schema.isMaxLength(160))
);

const isStudent = (actor: Actor) => actor.role === "student";

export const readStudentOjtRecords = Effect.fn(
  "placements.readStudentOjtRecords"
)(function* readStudentOjtRecords(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (!isStudent(input.actor)) {
    return yield* forbiddenError("OJT records belong to the student account.");
  }

  const repository = yield* OjtRecordsRepository;
  const facts = yield* repository.readStudentRecordsOverview({
    userId: input.actor.userId,
  });

  return deriveOjtRecordsListView(facts) satisfies OjtRecordsListView;
});

export const readStudentOjtRecordDetail = Effect.fn(
  "placements.readStudentOjtRecordDetail"
)(function* readStudentOjtRecordDetail(input: {
  actor: Actor;
  placementSlug: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (!isStudent(input.actor)) {
    return yield* forbiddenError("OJT records belong to the student account.");
  }

  const parsed = Schema.decodeUnknownOption(placementSlugSchema)(
    input.placementSlug
  );

  if (Option.isNone(parsed)) {
    return yield* validationError("Enter a placement record address.");
  }

  const repository = yield* OjtRecordsRepository;
  const facts = yield* repository.readStudentRecordsDetail({
    placementSlug: parsed.value,
    userId: input.actor.userId,
  });

  if (facts === null) {
    return yield* notFoundError("Placement record not found.");
  }

  return deriveOjtRecordsDetailView(facts) satisfies OjtRecordsDetailView;
});
