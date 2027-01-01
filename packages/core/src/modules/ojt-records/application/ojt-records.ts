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
import { readCompletion } from "./work-records";

const effectForEach = Effect.forEach;

const withCredit = <T extends { slug: string; status: string }>(
  actor: Actor,
  row: T
) =>
  Effect.map(
    readCompletion({ actor, placementId: row.slug }),
    ({ credit, ready }) => ({
      ...row,
      status: ready ? "pending_completion_review" : row.status,
      credit: {
        officialMinutes: credit.officialMinutes,
        progressPercent: credit.progressPercent,
      },
    })
  );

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

  const placements = yield* effectForEach(facts.placements, (row) =>
    withCredit(input.actor, row)
  );

  return deriveOjtRecordsListView({
    ...facts,
    placements,
  }) satisfies OjtRecordsListView;
});

export interface Selection {
  actor: Actor;
  placementSlug: string;
}

export const readStudentOjtRecordDetail = Effect.fn(
  "ojt-records.readStudentOjtRecordDetail"
)(function* readStudentOjtRecordDetail(input: Selection) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (!isStudent(input.actor)) {
    return yield* ojtRecordsForbiddenError("ojt_records_student_only");
  }

  const parsed = Schema.decodeOption(placementSlugSchema)(input.placementSlug);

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

  const detail = yield* withCredit(input.actor, facts);

  const priorPlacements = yield* effectForEach(facts.priorPlacements, (row) =>
    withCredit(input.actor, row)
  );

  return deriveOjtRecordsDetailView({
    ...detail,
    priorPlacements,
  }) satisfies OjtRecordsDetailView;
});
