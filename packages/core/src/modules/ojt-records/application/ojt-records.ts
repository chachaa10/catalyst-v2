import {
  deriveOjtRecordsDetailView,
  deriveOjtRecordsListView,
} from "@core/modules/ojt-records/domain/ojt-records-view";
import type {
  OjtRecordsDetailView,
  OjtRecordsListView,
} from "@core/modules/ojt-records/domain/ojt-records-view";
import type { Actor } from "@core/shared/actor";
import { Effect, Option, Schema } from "effect";

import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsForbiddenError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "./ojt-records-errors";
import { OjtRecordsRepository } from "./ports/ojt-records-repository";

const placementSlugSchema = Schema.String.pipe(
  Schema.check(Schema.isMinLength(1), Schema.isMaxLength(160))
);

const isStudent = (actor: Actor) => actor.role === "student";

export const readStudentOjtRecords = Effect.fn(
  "ojt-records.readStudentOjtRecords"
)(function* readStudentOjtRecords(input: { actor: Actor }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (!isStudent(input.actor)) {
    return yield* ojtRecordsForbiddenError("ojt_records_student_only");
  }

  const repository = yield* OjtRecordsRepository;

  const facts = yield* repository.readStudentRecordsOverview({
    userId: input.actor.userId,
  });

  return deriveOjtRecordsListView(facts) satisfies OjtRecordsListView;
});

export const readStudentOjtRecordDetail = Effect.fn(
  "ojt-records.readStudentOjtRecordDetail"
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
    return yield* ojtRecordsForbiddenError("ojt_records_student_only");
  }

  const parsed = Schema.decodeUnknownOption(placementSlugSchema)(
    input.placementSlug
  );

  if (Option.isNone(parsed)) {
    return yield* ojtRecordsValidationError(
      "placement_record_address_invalid",
      { field: "placementSlug" }
    );
  }

  const repository = yield* OjtRecordsRepository;

  const facts = yield* repository.readStudentRecordsDetail({
    placementSlug: parsed.value,
    userId: input.actor.userId,
  });

  if (facts === null) {
    return yield* ojtRecordsNotFoundError("placement_record");
  }

  return deriveOjtRecordsDetailView(facts) satisfies OjtRecordsDetailView;
});
