import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { checkRecruitmentGate } from "../../verification/verification.public";
import type { PostingInput } from "../domain/posting";
import type { PostingFacts } from "../domain/posting-policy";
import {
  canClosePosting,
  canEditPosting,
  canPublishPosting,
  canReopenPosting,
  postingFieldErrors,
} from "../domain/posting-policy";
import { InternshipsRepository } from "./ports/internships-repository";

/**
 * The program choices for the posting form.
 * An employer holds `posting:create`, so the read uses that grant. It returns
 * the code, the name, and the id only. The hours target stays school-internal.
 */
export const listPostingPrograms = Effect.fn("internships.listPostingPrograms")(
  function* listPostingPrograms(input: { actor: Actor }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const repository = yield* InternshipsRepository;
    return yield* repository.listProgramOptions();
  }
);

const companyScopeOf = (actor: Actor) =>
  actor.scopeType === "company" && actor.scopeId
    ? { id: actor.scopeId, type: "company" as const }
    : null;

/**
 * The grant check runs first, so a wrong role gets a denial row.
 * The scope check then limits the row to the own company. The repository
 * compares the posting company with the actor company as well.
 */
const authorizeCompanyPosting = Effect.fn(
  "internships.authorizeCompanyPosting"
)(function* authorizeCompanyPosting(input: {
  action: "close" | "create" | "publish" | "reopen" | "update";
  actor: Actor;
  postingId?: string;
}) {
  const scope = companyScopeOf(input.actor);
  yield* authorize({
    action: input.action,
    actor: input.actor,
    resource: "posting",
    ...(scope ? { scope } : {}),
    targetId: input.postingId ?? null,
    targetType: "posting",
  });
  if (!scope) {
    return yield* validationError("The account holds no company scope.");
  }
  return scope;
});

/** The dates arrive as ISO strings. An unreadable date is a field error. */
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

/**
 * The employer reads its own posting.
 * A wrong company and a missing posting return the same answer.
 */
const ownedFacts = Effect.fn("internships.ownedFacts")(
  function* ownedFacts(input: { actor: Actor; postingId: string }) {
    const repository = yield* InternshipsRepository;
    const facts = yield* repository.getPostingFacts(input.postingId);
    if (!facts || facts.companyId !== input.actor.scopeId) {
      return yield* notFoundError("Posting not found.");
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
    // A draft needs no recruitment approval. A publication does.
    const fields = toFields(input.input);
    if (!fields) {
      return yield* validationError("Enter a valid date.");
    }
    const [firstError] = postingFieldErrors(fields);
    if (firstError) {
      return yield* validationError(firstError);
    }
    const repository = yield* InternshipsRepository;
    return yield* repository.createPosting({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      companyId: scope.id,
      input: input.input,
      programId: fields.programId,
    });
  }
);

/** The employer edits a posting before the first application (BR-071). */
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
      return yield* conflictError(
        facts.applicationCount > 0
          ? "Close the posting and open a new one after the first application."
          : "A closed posting does not change."
      );
    }
    const fields = toFields(input.input);
    if (!fields) {
      return yield* validationError("Enter a valid date.");
    }
    const [firstError] = postingFieldErrors(fields);
    if (firstError) {
      return yield* validationError(firstError);
    }
    const repository = yield* InternshipsRepository;
    return yield* repository.updatePosting({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      companyId: scope.id,
      input: input.input,
      postingId: input.postingId,
      programId: fields.programId,
    });
  }
);

/**
 * The employer publishes a posting.
 * The company and the acting representative need approval first.
 */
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
    if (!canPublishPosting(facts, new Date())) {
      return yield* conflictError(
        facts.termState === "active"
          ? "The posting is not a draft with a free slot and a future deadline."
          : "The term takes no new posting."
      );
    }
    yield* checkRecruitmentGate({
      companyId: facts.companyId,
      userId: input.actor.userId,
    });
    const repository = yield* InternshipsRepository;
    return yield* repository.publishPosting({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      companyId: facts.companyId,
      postingId: input.postingId,
    });
  }
);

/** The employer closes a published posting with a reason. */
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
      return yield* validationError(
        "Write a reason with 5 characters or more."
      );
    }
    const facts = yield* ownedFacts({
      actor: input.actor,
      postingId: input.postingId,
    });
    if (!canClosePosting(facts)) {
      return yield* conflictError("Only a published posting closes.");
    }
    const repository = yield* InternshipsRepository;
    return yield* repository.closePosting({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      companyId: facts.companyId,
      postingId: input.postingId,
      reason: reason.slice(0, 500),
    });
  }
);

/** The employer reopens a closed posting before its deadline. */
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
    if (!canReopenPosting(facts, new Date())) {
      return yield* conflictError(
        "A posting reopens before its deadline while the term is active."
      );
    }
    yield* checkRecruitmentGate({
      companyId: facts.companyId,
      userId: input.actor.userId,
    });
    const repository = yield* InternshipsRepository;
    return yield* repository.reopenPosting({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      companyId: facts.companyId,
      postingId: input.postingId,
    });
  }
);

export const listPostings = Effect.fn("internships.listPostings")(
  function* listPostings(input: {
    actor: Actor;
    search: string;
    status?: PostingFacts["status"];
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetType: "posting",
    });
    const repository = yield* InternshipsRepository;
    return yield* repository.listPostings({
      companyId: input.actor.role === "employer" ? input.actor.scopeId : null,
      role: input.actor.role,
      search: input.search.trim(),
      status: input.status,
      userId: input.actor.userId,
    });
  }
);

export const getPosting = Effect.fn("internships.getPosting")(
  function* getPosting(input: { actor: Actor; postingId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "posting",
      targetId: input.postingId,
      targetType: "posting",
    });
    const repository = yield* InternshipsRepository;
    const posting = yield* repository.getPosting(input.postingId);
    if (!posting) {
      return yield* notFoundError("Posting not found.");
    }
    if (
      input.actor.role === "employer" &&
      posting.companyId !== input.actor.scopeId
    ) {
      return yield* forbiddenError("The posting belongs to another company.");
    }
    // A student reads only a published posting for the own program in the
    // active term. The list applies that rule, so the id read reuses it
    // instead of holding a second copy that can drift.
    if (input.actor.role === "student") {
      const visible = yield* repository.listPostings({
        companyId: null,
        role: "student",
        search: "",
        userId: input.actor.userId,
      });
      if (!visible.some((row) => row.id === input.postingId)) {
        return yield* notFoundError("Posting not found.");
      }
    }
    return posting;
  }
);
