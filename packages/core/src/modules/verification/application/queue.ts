import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { VerificationWorkflowRepository } from "./ports/verification-workflow-repository";
import {
  inVerificationDatabaseTransaction,
  inVerificationTransaction,
} from "./transaction";
import { verificationForbiddenError } from "./verification-errors";

export { principal, transaction, transition } from "./legacy-workflow-support";

export type {
  AdminVerificationAssignmentRow,
  AdminVerificationAssignments,
} from "./ports/verification-workflow-repository";

const kinds = Schema.Literals([
  "registration",
  "proposal",
  "claim",
  "replacement",
  "change",
  "renewal",
]);

const statuses = Schema.Literals([
  "submitted",
  "reviewing",
  "revision",
  "resubmitted",
  "approved",
  "rejected",
  "withdrawn",
]);

const submission = Schema.Struct({
  institutionId: Schema.String,
  applicantId: Schema.String,
  reference: Schema.NonEmptyString,
  kind: kinds,
  companyName: Schema.NonEmptyString,
  organizationType: Schema.String,
  industry: Schema.String,
  city: Schema.String,
  province: Schema.String,
  required: Schema.Array(Schema.String),
  provided: Schema.Array(Schema.String),
  duplicates: Schema.Array(Schema.String),
});

export const submitVerification = Effect.fn("verification.submit")(
  function* submitVerification(input: typeof submission.Type) {
    const decoded = yield* Schema.decodeEffect(submission)(input);
    const repository = yield* VerificationWorkflowRepository;

    return yield* inVerificationDatabaseTransaction(
      "could_not_complete_the_action",
      repository.submitVerification(decoded)
    );
  }
);

export const isVerificationEvidence = Effect.fn("verification.isEvidence")(
  function* isVerificationEvidence(storageKey: string) {
    const repository = yield* VerificationWorkflowRepository;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_evidence_file",
      repository.isVerificationEvidence(storageKey)
    );
  }
);

const filters = Schema.Struct({
  view: Schema.optional(
    Schema.Literals([
      "all",
      "unassigned",
      "mine",
      "revision",
      "resubmitted",
      "completed",
    ])
  ),
  kind: Schema.optional(kinds),
  status: Schema.optional(statuses),
  assigned: Schema.optional(
    Schema.String.check(Schema.isPattern(/^\d{1,18}$/u))
  ),
  date: Schema.optional(
    Schema.String.check(Schema.isPattern(/^\d{4}-\d\d-\d\d$/u))
  ),
});

export const verificationQueue = Effect.fn("verification.queue")(
  function* verificationQueue(
    actor: Actor,
    input: Readonly<Record<string, string>>
  ) {
    const decoded = yield* Schema.decodeEffect(filters)(input);
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationDatabaseTransaction(
      "could_not_read_the_requests",
      repository.verificationQueue({ actor, filters: decoded, now })
    );
  }
);

const adminAssignmentFilters = Schema.Struct({
  search: Schema.optional(
    Schema.String.pipe(
      Schema.check(Schema.isTrimmed(), Schema.isMaxLength(120))
    )
  ),
});

export const adminVerificationAssignments = Effect.fn(
  "verification.adminAssignments"
)(function* adminVerificationAssignments(input: {
  actor: Actor;
  search?: string;
}) {
  if (input.actor.role !== "admin") {
    return yield* verificationForbiddenError(
      "only_an_admin_can_assign_a_request"
    );
  }

  const decoded = yield* Schema.decodeEffect(adminAssignmentFilters)({
    search: input.search,
  });

  const repository = yield* VerificationWorkflowRepository;

  return yield* inVerificationDatabaseTransaction(
    "could_not_read_the_requests",
    repository.adminVerificationAssignments({
      actor: input.actor,
      search: decoded.search,
    })
  );
});

const command = Schema.Struct({
  reference: Schema.NonEmptyString,
  action: Schema.Literals([
    "claim",
    "note",
    "clarify",
    "revision",
    "resubmit",
    "approve",
    "reject",
    "withdraw",
    "reassign",
  ]),
  text: Schema.optional(Schema.String),
  target: Schema.optional(Schema.String),
});

export const updateVerification = Effect.fn("verification.update")(
  function* updateVerification(actor: Actor, input: typeof command.Type) {
    const decoded = yield* Schema.decodeEffect(command)(input);
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.updateVerification({
        actor,
        command: decoded,
        now,
      })
    );
  }
);

export const sweepVerification = Effect.fn("verification.sweep")(
  function* sweepVerification() {
    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_complete_the_action",
      repository.sweepVerification(now)
    );
  }
);
