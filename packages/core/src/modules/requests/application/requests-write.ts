import { buildCorrectionRequest } from '@core/modules/students/students.public';
import type { CorrectionDraftValues } from '@core/modules/students/students.public';
import type { Actor } from "@core/shared/actor";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { DateTime, Effect } from "effect";

import { correctionFieldLabelOf, manilaDateOnly, requestStatusLabelOf, validateConcernDraft, validatePlacementRequestDraft, RequestValidationError } from '@core/modules/requests/domain/requests';
import type { ConcernDraftInput, PlacementRequestDraftInput } from '@core/modules/requests/domain/requests';

import { RequestsRepository } from "./ports/requests-repository";

const ensureStudent = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(forbiddenError("This area belongs to the student account."));

const validationFailure = (fieldErrors: Record<string, string>) => {
  const message =
    Object.values(fieldErrors)[0] ??
    "Check the request and try again.";

  return new RequestValidationError({
    code: "VALIDATION",
    fieldErrors,
    message,
  });
};

export const createPlacementRequest = Effect.fn(
  "requests.createPlacementRequest"
)(function* createPlacementRequest(input: {
  actor: Actor;
  draft: PlacementRequestDraftInput;
}) {
  yield* ensureStudent(input.actor);
  const repository = yield* RequestsRepository;

  const context = yield* repository.readPlacementContext({
    actorId: input.actor.userId,
  });

  if (context === null) {
    return yield* validationError(
      "You do not have a current placement to change. Contact your adviser or the OJT office."
    );
  }

  const now = yield* DateTime.nowAsDate;

  const validated = validatePlacementRequestDraft(input.draft, {
    status: context.status,
    today: manilaDateOnly(now),
  });

  if (validated.value === null) {
    return yield* Effect.fail(validationFailure(validated.fieldErrors));
  }

  const created = yield* repository.createPlacementRequest({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    draft: validated.value,
    now,
    placementId: context.placementId,
  });

  return created;
});

export const createAccountCorrection = Effect.fn(
  "requests.createAccountCorrection"
)(function* createAccountCorrection(input: {
  actor: Actor;
  draft: CorrectionDraftValues;
}) {
  yield* ensureStudent(input.actor);
  const repository = yield* RequestsRepository;

  const current = yield* repository.readCorrectionPrefill({
    actorId: input.actor.userId,
  });

  if (current === null) {
    return yield* notFoundError("Student record not found.");
  }

  const built = buildCorrectionRequest(current, input.draft);

  if (Object.keys(built.fieldErrors).length > 0) {
    return yield* Effect.fail(validationFailure(built.fieldErrors));
  }

  const now = yield* DateTime.nowAsDate;

  const created = yield* repository.createAccountCorrection({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    now,
    previousValues: built.previousValues,
    proposedChanges: built.proposedChanges,
    reason: (input.draft.reason ?? "").trim(),
  });

  return {
    fieldLabels: Object.keys(built.proposedChanges).map((field) =>
      correctionFieldLabelOf(field)
    ),
    previousValues: built.previousValues,
    proposedChanges: built.proposedChanges,
    slug: created.slug,
  };
});

export const createConcern = Effect.fn("requests.createConcern")(
  function* createConcern(input: {
    actor: Actor;
    draft: ConcernDraftInput;
  }) {
    yield* ensureStudent(input.actor);
    const repository = yield* RequestsRepository;

    const options = yield* repository.readNewRequestOptions({
      actorId: input.actor.userId,
    });

    const allowedIds = options.concernCompanies.map((company) => company.id);

    if (allowedIds.length === 0) {
      return yield* validationError(
        options.concernBlockedReason ??
          "A concern can be submitted when you have a placement company on record. Contact the OJT office."
      );
    }

    const validated = validateConcernDraft(input.draft, allowedIds);

    if (validated.value === null) {
      return yield* Effect.fail(validationFailure(validated.fieldErrors));
    }

    return yield* repository.createConcern({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      companyId: validated.value.companyId,
      details: validated.value.details,
      subject: validated.value.subject,
    });
  }
);

export const withdrawRequest = Effect.fn("requests.withdrawRequest")(
  function* withdrawRequest(input: { actor: Actor; slug: string }) {
    yield* ensureStudent(input.actor);
    const slug = input.slug.trim();

    if (slug.length === 0) {
      return yield* notFoundError("The request is not available.");
    }

    const repository = yield* RequestsRepository;

    const result = yield* repository.withdrawRequest({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      slug,
    });

    if (result.kind === "not_found") {
      return yield* notFoundError("The request is not available.");
    }

    if (result.kind === "not_withdrawable") {
      if (result.requestKind === "privacy") {
        return yield* conflictError(
          "Privacy requests cannot be withdrawn here. Contact the Data Protection office."
        );
      }

      if (result.requestKind === "concern") {
        return yield* conflictError(
          "Concerns cannot be withdrawn in this portal yet. Contact the OJT office or your adviser."
        );
      }

      const label =
        result.requestKind === "placement_change"
          ? "placement change"
          : "account correction";

      return yield* conflictError(
        `This ${label} request is already ${requestStatusLabelOf(result.requestKind, result.status).toLowerCase()}. A final decision cannot be withdrawn.`
      );
    }

    return result;
  }
);
