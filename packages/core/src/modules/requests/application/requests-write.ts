import {
  correctionFieldLabelOf,
  manilaDateOnly,
  validateConcernDraft,
  validatePlacementRequestDraft,
  RequestValidationError,
} from "@core/modules/requests/domain/requests";
import type {
  ConcernDraftInput,
  PlacementRequestDraftInput,
} from "@core/modules/requests/domain/requests";
import { buildCorrectionRequest } from "@core/modules/students/students.public";
import type { CorrectionDraftValues } from "@core/modules/students/students.public";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { RequestsRepository } from "./ports/requests-repository";
import {
  requestConflictError,
  requestDatabaseError,
  requestForbiddenError,
  requestNotFoundError,
  requestValidationError,
} from "./request-errors";
import { inRequestTransaction } from "./transaction";

const ensureStudent = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(
        requestForbiddenError("this_area_belongs_to_the_student_account")
      );

const validationFailure = (fieldErrors: Record<string, string>) =>
  new RequestValidationError({
    fieldErrors,
    transient: false,
  });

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
    return yield* requestValidationError(
      "you_do_not_have_a_current_placement_to_change_contact_your_adviser_or_the_ojt_of"
    );
  }

  const now = yield* DateTime.nowAsDate;

  const validated = validatePlacementRequestDraft(input.draft, {
    status: context.status,
    today: manilaDateOnly(now),
  });

  if (validated.value === null) {
    return yield* validationFailure(validated.fieldErrors);
  }

  const created = yield* inRequestTransaction(
    "could_not_submit_the_placement_request",
    repository.createPlacementRequest({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      draft: validated.value,
      now,
      placementId: context.placementId,
    })
  );

  if (created === undefined) {
    return yield* requestDatabaseError(
      "could_not_submit_the_placement_request"
    );
  }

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
    return yield* requestNotFoundError("student_record_not_found");
  }

  const built = buildCorrectionRequest(current, input.draft);

  if (Object.keys(built.fieldErrors).length > 0) {
    return yield* validationFailure(built.fieldErrors);
  }

  const now = yield* DateTime.nowAsDate;

  const created = yield* inRequestTransaction(
    "could_not_submit_the_correction_request",
    repository.createAccountCorrection({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      now,
      previousValues: built.previousValues,
      proposedChanges: built.proposedChanges,
      reason: (input.draft.reason ?? "").trim(),
    })
  );

  if (created === undefined) {
    return yield* requestDatabaseError(
      "could_not_submit_the_correction_request"
    );
  }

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
  function* createConcern(input: { actor: Actor; draft: ConcernDraftInput }) {
    yield* ensureStudent(input.actor);
    const repository = yield* RequestsRepository;

    const options = yield* repository.readNewRequestOptions({
      actorId: input.actor.userId,
    });

    const allowedIds = options.concernCompanies.map((company) => company.id);

    if (allowedIds.length === 0) {
      return yield* requestValidationError(
        "a_concern_can_be_submitted_when_you_have_a_placement_company_on_record_contact_the_ojt_office"
      );
    }

    const validated = validateConcernDraft(input.draft, allowedIds);

    if (validated.value === null) {
      return yield* validationFailure(validated.fieldErrors);
    }

    const created = yield* inRequestTransaction(
      "could_not_submit_the_concern",
      repository.createConcern({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        companyId: validated.value.companyId,
        details: validated.value.details,
        subject: validated.value.subject,
      })
    );

    if (created === undefined) {
      return yield* requestDatabaseError("could_not_submit_the_concern");
    }

    return created;
  }
);

export const withdrawRequest = Effect.fn("requests.withdrawRequest")(
  function* withdrawRequest(input: { actor: Actor; slug: string }) {
    yield* ensureStudent(input.actor);
    const slug = input.slug.trim();

    if (slug.length === 0) {
      return yield* requestNotFoundError("the_request_is_not_available");
    }

    const repository = yield* RequestsRepository;

    const result = yield* inRequestTransaction(
      "could_not_withdraw_the_request",
      repository.withdrawRequest({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        slug,
      })
    );

    if (result === undefined) {
      return yield* requestDatabaseError("could_not_withdraw_the_request");
    }

    if (result.kind === "not_found") {
      return yield* requestNotFoundError("the_request_is_not_available");
    }

    if (result.kind === "not_withdrawable") {
      if (result.requestKind === "privacy") {
        return yield* requestConflictError(
          "privacy_requests_cannot_be_withdrawn_here_contact_the_data_protection_office"
        );
      }

      if (result.requestKind === "concern") {
        return yield* requestConflictError(
          "concerns_cannot_be_withdrawn_in_this_portal_yet_contact_the_ojt_office_or_your_a"
        );
      }

      return yield* requestConflictError("request_already_final");
    }

    return result;
  }
);

export const reviewAccountCorrection = Effect.fn(
  "requests.reviewAccountCorrection"
)(function* reviewAccountCorrection(input: {
  actor: Actor;
  decision: "approved" | "rejected" | "under_review";
  slug: string;
  reason: string;
}) {
  const { actor, decision, slug } = input;

  if (actor.role !== "admin" && actor.role !== "auditor") {
    return yield* requestForbiddenError("action_not_allowed");
  }

  const reason = input.reason.trim();

  if (
    reason.length < 10 ||
    reason.length > 1000 ||
    !["approved", "rejected", "under_review"].includes(decision)
  ) {
    return yield* requestValidationError("check_the_request_and_try_again");
  }

  const repository = yield* RequestsRepository;
  const now = yield* DateTime.nowAsDate;

  const result = yield* inRequestTransaction(
    "could_not_submit_the_correction_request",
    repository.reviewAccountCorrection({
      actorId: actor.userId,
      role: actor.role,
      now,
      decision,
      slug,
      reason,
    })
  );

  if (result === "unavailable") {
    return yield* requestConflictError("request_already_final");
  }

  return result;
});
