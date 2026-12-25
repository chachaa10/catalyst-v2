import type { PostingInput } from "@core/modules/internships/domain/posting";
import type { PostingFacts } from "@core/modules/internships/domain/posting-policy";
import {
  canClosePosting,
  canEditPosting,
  canReopenPosting,
  postingFieldProblems,
  publishBlockOf,
} from "@core/modules/internships/domain/posting-policy";
import {
  checkRecruitmentGate,
  isVerificationError,
} from "@core/modules/verification/verification.public";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import {
  internshipConflictError,
  internshipDatabaseError,
  internshipForbiddenError,
  internshipNotFoundError,
  internshipValidationError,
} from "./internship-errors";
import { recordInternshipAudits } from "./internship-events";
import { InternshipsRepository } from "./ports/internships-repository";
import { authorizeInternship, inInternshipTransaction } from "./transaction";

export const listPostingPrograms = Effect.fn("internships.listPostingPrograms")(
  function* listPostingPrograms(input: { actor: Actor }) {
    return yield* Effect.gen(function* listPrograms() {
      yield* authorizeInternship({
        action: "create",
        actor: input.actor,
        resource: "posting",
        targetType: "posting",
      });
      const repository = yield* InternshipsRepository;

      return yield* repository.listProgramOptions;
    });
  }
);

const companyScopeOf = (actor: Actor) =>
  actor.scopeType === "company" &&
  actor.scopeId !== null &&
  actor.scopeId !== ""
    ? { id: actor.scopeId, type: "company" as const }
    : null;

const authorizeCompanyPosting = Effect.fn(
  "internships.authorizeCompanyPosting"
)(function* authorizeCompanyPosting(input: {
  action: "close" | "create" | "publish" | "reopen" | "update";
  actor: Actor;
  postingId?: string;
}) {
  const scope = companyScopeOf(input.actor);
  yield* authorizeInternship({
    action: input.action,
    actor: input.actor,
    resource: "posting",
    scope,
    targetId: input.postingId ?? null,
    targetType: "posting",
  });

  if (!scope) {
    return yield* internshipValidationError(
      "the_account_holds_no_company_scope"
    );
  }

  return scope;
});

const toFields = (input: PostingInput) => {
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  const applicationDeadline = new Date(input.applicationDeadline);

  if (
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime()) ||
    Number.isNaN(applicationDeadline.getTime())
  ) {
    return null;
  }

  return {
    applicationDeadline,
    conditions: input.conditions,
    description: input.description,
    endsAt,
    location: input.location,
    programId: input.programId,
    slots: input.slots,
    startsAt,
    title: input.title,
    workMode: input.workMode,
  };
};

const requireRecruitmentGate = (input: {
  companyId: string;
  userId: string | null;
}) =>
  checkRecruitmentGate(input).pipe(
    Effect.mapError((cause) => {
      if (!isVerificationError(cause)) {
        return internshipDatabaseError("read_clearance", cause);
      }

      if (cause._tag === "VerificationDatabaseError") {
        return internshipDatabaseError("read_clearance", cause);
      }

      if (cause._tag === "VerificationForbiddenError") {
        const { reason } = cause;

        if (
          reason === "company_suspended" ||
          reason === "membership_inactive" ||
          reason === "company_review_missing" ||
          reason === "evidence_restricted" ||
          reason === "company_review_open" ||
          reason === "company_review_returned" ||
          reason === "company_review_rejected" ||
          reason === "representative_review_missing" ||
          reason === "representative_review_open" ||
          reason === "representative_review_returned" ||
          reason === "representative_review_rejected" ||
          reason === "recruitment_not_allowed"
        ) {
          return internshipForbiddenError(reason);
        }
      }

      return internshipForbiddenError("recruitment_not_allowed");
    })
  );

const ownedFacts = Effect.fn("internships.ownedFacts")(
  function* ownedFacts(input: { actor: Actor; postingId: string }) {
    const repository = yield* InternshipsRepository;
    const facts = yield* repository.getPostingFacts(input.postingId);

    if (!facts || facts.companyId !== input.actor.scopeId) {
      return yield* internshipNotFoundError("posting_not_found");
    }

    return facts;
  }
);

export const createPosting = Effect.fn("internships.createPosting")(
  function* createPosting(input: { actor: Actor; input: PostingInput }) {
    const scope = yield* authorizeCompanyPosting({
      action: "create",
      actor: input.actor,
    });

    const fields = toFields(input.input);

    if (!fields) {
      return yield* internshipValidationError("enter_a_valid_date");
    }

    const [firstError] = postingFieldProblems(fields);

    if (firstError !== undefined) {
      return yield* internshipValidationError(firstError);
    }

    const repository = yield* InternshipsRepository;

    return yield* inInternshipTransaction(
      "could_not_create_the_posting",
      Effect.gen(function* createPostingTransaction() {
        const outcome = yield* repository.createPosting({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          companyId: scope.id,
          input: input.input,
          programId: fields.programId,
        });

        yield* recordInternshipAudits(
          outcome.auditEvents,
          "could_not_create_the_posting"
        );

        return outcome.posting;
      })
    );
  }
);

export const updatePosting = Effect.fn("internships.updatePosting")(
  function* updatePosting(input: {
    actor: Actor;
    input: PostingInput;
    postingId: string;
  }) {
    const scope = yield* authorizeCompanyPosting({
      action: "update",
      actor: input.actor,
      postingId: input.postingId,
    });

    const facts = yield* ownedFacts({
      actor: input.actor,
      postingId: input.postingId,
    });

    if (!canEditPosting(facts)) {
      return yield* internshipConflictError(
        facts.applicationCount > 0
          ? "close_the_posting_and_open_a_new_one_after_the_first_application"
          : "a_closed_posting_does_not_change"
      );
    }

    const fields = toFields(input.input);

    if (!fields) {
      return yield* internshipValidationError("enter_a_valid_date");
    }

    const [firstError] = postingFieldProblems(fields);

    if (firstError !== undefined) {
      return yield* internshipValidationError(firstError);
    }

    const repository = yield* InternshipsRepository;

    return yield* inInternshipTransaction(
      "could_not_save_the_posting",
      Effect.gen(function* updatePostingTransaction() {
        const outcome = yield* repository.updatePosting({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          companyId: scope.id,
          input: input.input,
          postingId: input.postingId,
          programId: fields.programId,
        });

        yield* recordInternshipAudits(
          outcome.auditEvents,
          "could_not_save_the_posting"
        );

        return outcome.posting;
      })
    );
  }
);

export const publishPosting = Effect.fn("internships.publishPosting")(
  function* publishPosting(input: { actor: Actor; postingId: string }) {
    yield* authorizeCompanyPosting({
      action: "publish",
      actor: input.actor,
      postingId: input.postingId,
    });

    const facts = yield* ownedFacts({
      actor: input.actor,
      postingId: input.postingId,
    });

    const now = yield* DateTime.now;

    const block = publishBlockOf(facts, DateTime.toDateUtc(now));

    if (block) {
      return yield* internshipConflictError(block.code);
    }

    yield* requireRecruitmentGate({
      companyId: facts.companyId,
      userId: input.actor.userId,
    });
    const repository = yield* InternshipsRepository;

    return yield* inInternshipTransaction(
      "could_not_publish_the_posting",
      Effect.gen(function* publishPostingTransaction() {
        const outcome = yield* repository.publishPosting({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          companyId: facts.companyId,
          postingId: input.postingId,
        });

        yield* recordInternshipAudits(
          outcome.auditEvents,
          "could_not_publish_the_posting"
        );

        return outcome.posting;
      })
    );
  }
);

export const closePosting = Effect.fn("internships.closePosting")(
  function* closePosting(input: {
    actor: Actor;
    postingId: string;
    reason: string;
  }) {
    yield* authorizeCompanyPosting({
      action: "close",
      actor: input.actor,
      postingId: input.postingId,
    });
    const reason = input.reason.trim();

    if (reason.length < 5) {
      return yield* internshipValidationError(
        "write_a_reason_with_5_characters_or_more"
      );
    }

    const facts = yield* ownedFacts({
      actor: input.actor,
      postingId: input.postingId,
    });

    if (!canClosePosting(facts)) {
      return yield* internshipConflictError("only_a_published_posting_closes");
    }

    const repository = yield* InternshipsRepository;

    return yield* inInternshipTransaction(
      "could_not_close_the_posting",
      Effect.gen(function* closePostingTransaction() {
        const outcome = yield* repository.closePosting({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          companyId: facts.companyId,
          postingId: input.postingId,
          reason: reason.slice(0, 500),
        });

        yield* recordInternshipAudits(
          outcome.auditEvents,
          "could_not_close_the_posting"
        );

        return outcome.posting;
      })
    );
  }
);

export const reopenPosting = Effect.fn("internships.reopenPosting")(
  function* reopenPosting(input: { actor: Actor; postingId: string }) {
    yield* authorizeCompanyPosting({
      action: "reopen",
      actor: input.actor,
      postingId: input.postingId,
    });

    const facts = yield* ownedFacts({
      actor: input.actor,
      postingId: input.postingId,
    });

    const now = yield* DateTime.now;

    if (!canReopenPosting(facts, DateTime.toDateUtc(now))) {
      return yield* internshipConflictError(
        "a_posting_reopens_before_its_deadline_while_the_term_is_active"
      );
    }

    yield* checkRecruitmentGate({
      companyId: facts.companyId,
      userId: input.actor.userId,
    });
    const repository = yield* InternshipsRepository;

    return yield* inInternshipTransaction(
      "could_not_reopen_the_posting",
      Effect.gen(function* reopenPostingTransaction() {
        const outcome = yield* repository.reopenPosting({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          companyId: facts.companyId,
          postingId: input.postingId,
        });

        yield* recordInternshipAudits(
          outcome.auditEvents,
          "could_not_reopen_the_posting"
        );

        return outcome.posting;
      })
    );
  }
);

export const listPostings = Effect.fn("internships.listPostings")(
  function* listPostings(input: {
    actor: Actor;
    scope?: "all" | "mine";
    search: string;
    status?: PostingFacts["status"];
  }) {
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const repository = yield* InternshipsRepository;

    const query: Parameters<typeof repository.listPostings>[0] = {
      companyId:
        input.actor.role === "company_representative"
          ? input.actor.scopeId
          : null,
      role: input.actor.role,
      scope: input.scope ?? "mine",
      search: input.search.trim(),
      userId: input.actor.userId,
    };

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listPostings(query);
  }
);

export const getPosting = Effect.fn("internships.getPosting")(
  function* getPosting(input: { actor: Actor; postingId: string }) {
    yield* authorizeInternship({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetId: input.postingId,
      targetType: "posting",
    });
    const repository = yield* InternshipsRepository;
    const posting = yield* repository.getPosting(input.postingId);

    if (!posting) {
      return yield* internshipNotFoundError("posting_not_found");
    }

    if (
      input.actor.role === "company_representative" &&
      posting.companyId !== input.actor.scopeId
    ) {
      return yield* internshipForbiddenError(
        "the_posting_belongs_to_another_company"
      );
    }

    if (input.actor.role === "student") {
      const visible = yield* repository.listPostings({
        companyId: null,
        role: "student",
        scope: "all",
        search: "",
        userId: input.actor.userId,
      });

      if (!visible.some((row) => row.id === input.postingId)) {
        return yield* internshipNotFoundError("posting_not_found");
      }
    }

    return posting;
  }
);
