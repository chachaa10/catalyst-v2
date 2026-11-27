import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type { RecruitmentDecision } from "../domain/recruitment-review";
import {
  evaluateRecruitmentGate,
  recruitmentEvidenceLimit,
  recruitmentGateMessage,
  recruitmentReasonMaxLength,
  recruitmentReasonMinLength,
} from "../domain/recruitment-review";
import { RecruitmentReviewRepository } from "./ports/recruitment-review-repository";

/** The acting employer holds the company scope. Never read it from a form. */
const companyScopeOf = (actor: Actor) => {
  if (
    actor.role !== "employer" ||
    actor.scopeType !== "company" ||
    !actor.scopeId
  ) {
    return null;
  }
  return { id: actor.scopeId, type: "company" as const };
};

const cleanDocumentIds = (
  documentIds: readonly string[]
): readonly string[] | string => {
  const unique = [...new Set(documentIds.map((id) => id.trim()))].filter(
    (id) => id.length > 0
  );
  if (unique.length === 0) {
    return "Attach at least one evidence file.";
  }
  if (unique.length > recruitmentEvidenceLimit) {
    return `Attach ${recruitmentEvidenceLimit} files or fewer.`;
  }
  return unique;
};

const cleanReason = (reason: string): string | null => {
  const text = reason.trim();
  if (text.length < recruitmentReasonMinLength) {
    return null;
  }
  return text.slice(0, recruitmentReasonMaxLength);
};

/**
 * The item that a return or a rejection asks the employer to correct.
 * An approval names no item. The database holds the same rule.
 */
const cleanDecisionItem = (input: {
  decision: RecruitmentDecision;
  decisionItem?: string | null;
  reason: string | null;
}): string | null => {
  if (input.decision === "approve") {
    return null;
  }
  const named = input.decisionItem?.trim() ?? "";
  const item = named.length > 0 ? named : (input.reason ?? "");
  return item.slice(0, recruitmentReasonMaxLength).trim() || null;
};

/** The employer submits the company registration evidence. */
export const submitCompanyRegistrationEvidence = Effect.fn(
  "verification.submitCompanyRegistrationEvidence"
)(function* submitCompanyRegistrationEvidence(input: {
  actor: Actor;
  companyName?: string | null;
  documentIds: readonly string[];
  registrationNumber?: string | null;
}) {
  const scope = companyScopeOf(input.actor);
  if (!scope) {
    return yield* validationError("The account holds no company scope.");
  }
  yield* authorize({
    action: "create",
    actor: input.actor,
    resource: "case",
    scope,
    targetId: scope.id,
    targetType: "recruitment_review",
  });
  const documentIds = cleanDocumentIds(input.documentIds);
  if (typeof documentIds === "string") {
    return yield* validationError(documentIds);
  }
  const repository = yield* RecruitmentReviewRepository;
  return yield* repository.submitEvidence({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    companyId: scope.id,
    companyName: input.companyName?.trim() || null,
    documentIds,
    kind: "company_registration",
    membershipId: null,
    registrationNumber: input.registrationNumber?.trim() || null,
  });
});

/** The employer asks the auditor to check that the person can act for it. */
export const submitRepresentativeEvidence = Effect.fn(
  "verification.submitRepresentativeEvidence"
)(function* submitRepresentativeEvidence(input: {
  actor: Actor;
  documentIds: readonly string[];
}) {
  const scope = companyScopeOf(input.actor);
  if (!scope) {
    return yield* validationError("The account holds no company scope.");
  }
  yield* authorize({
    action: "create",
    actor: input.actor,
    resource: "case",
    scope,
    targetId: scope.id,
    targetType: "recruitment_review",
  });
  const documentIds = cleanDocumentIds(input.documentIds);
  if (typeof documentIds === "string") {
    return yield* validationError(documentIds);
  }
  const repository = yield* RecruitmentReviewRepository;
  return yield* repository.submitEvidence({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    companyId: scope.id,
    companyName: null,
    documentIds,
    kind: "representative_authority",
    membershipId: null,
    registrationNumber: null,
  });
});

/** An auditor claims an unclaimed request. The first claim wins. */
export const claimReviewRequest = Effect.fn("verification.claimReviewRequest")(
  function* claimReviewRequest(input: { actor: Actor; requestId: string }) {
    if (input.actor.role !== "auditor") {
      return yield* forbiddenError(
        "Only a Company Auditor can claim a request."
      );
    }
    yield* authorize({
      action: "assign",
      actor: input.actor,
      resource: "case",
      targetId: input.requestId,
      targetType: "recruitment_review",
    });
    const repository = yield* RecruitmentReviewRepository;
    return yield* repository.claimRequest({
      auditorId: input.actor.userId,
      requestId: input.requestId,
    });
  }
);

/** The admin assigns an unclaimed request. It does not decide it. */
export const assignReviewRequest = Effect.fn(
  "verification.assignReviewRequest"
)(function* assignReviewRequest(input: {
  actor: Actor;
  auditorId: string;
  requestId: string;
}) {
  if (input.actor.role !== "admin") {
    return yield* forbiddenError("Only an Admin can assign a request.");
  }
  yield* authorize({
    action: "assign",
    actor: input.actor,
    resource: "case",
    targetId: input.requestId,
    targetType: "recruitment_review",
  });
  const repository = yield* RecruitmentReviewRepository;
  return yield* repository.assignRequest({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    auditorId: input.auditorId,
    requestId: input.requestId,
  });
});

/** A revision is a positive whole count. */
const isRevision = (revision: number): boolean =>
  Number.isSafeInteger(revision) && revision > 0;

/** The message that names the one fix for a decision with no copy. */
export const missingRevisionMessage =
  "Reload the request. The decision needs the copy that waits for a check.";

/** Only the assigned auditor decides. The admin does not repeat the decision. */
export const decideReviewRequest = Effect.fn(
  "verification.decideReviewRequest"
)(function* decideReviewRequest(input: {
  actor: Actor;
  decision: RecruitmentDecision;
  decisionItem?: string | null;
  /** The copy that the screen read. A decision names it, so a stale copy stays. */
  expectedRevision: number;
  reason: string;
  requestId: string;
}) {
  if (input.actor.role !== "auditor") {
    return yield* forbiddenError(
      "Only a Company Auditor can decide a request."
    );
  }
  yield* authorize({
    action: "decide",
    actor: input.actor,
    resource: "case",
    targetId: input.requestId,
    targetType: "recruitment_review",
  });
  if (!isRevision(input.expectedRevision)) {
    return yield* validationError(missingRevisionMessage);
  }
  const reason = cleanReason(input.reason);
  const needsReason =
    input.decision !== "approve" || input.reason.trim() !== "";
  if (needsReason && !reason) {
    return yield* validationError(
      `Write a reason with ${recruitmentReasonMinLength} characters or more.`
    );
  }
  const repository = yield* RecruitmentReviewRepository;
  return yield* repository.decideRequest({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    auditorId: input.actor.userId,
    decision: input.decision,
    decisionItem: cleanDecisionItem({
      decision: input.decision,
      decisionItem: input.decisionItem,
      reason,
    }),
    expectedRevision: input.expectedRevision,
    reason,
    requestId: input.requestId,
  });
});

/** A declared conflict takes the auditor off the request for good. */
export const declareReviewConflict = Effect.fn(
  "verification.declareReviewConflict"
)(function* declareReviewConflict(input: { actor: Actor; requestId: string }) {
  if (input.actor.role !== "auditor") {
    return yield* forbiddenError(
      "Only a Company Auditor can declare a conflict."
    );
  }
  yield* authorize({
    action: "assign",
    actor: input.actor,
    resource: "case",
    targetId: input.requestId,
    targetType: "recruitment_review",
  });
  const repository = yield* RecruitmentReviewRepository;
  return yield* repository.declareConflict({
    auditorId: input.actor.userId,
    requestId: input.requestId,
  });
});

/**
 * The queue.
 * An auditor reads the unclaimed requests and its own, and never a conflicted one.
 * An employer reads the requests of its own company.
 */
export const listReviewRequests = Effect.fn("verification.listReviewRequests")(
  function* listReviewRequests(input: {
    actor: Actor;
    companyId?: string | null;
    openOnly?: boolean;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "case",
      targetType: "recruitment_review",
    });
    const repository = yield* RecruitmentReviewRepository;
    const companyId =
      input.actor.role === "employer"
        ? input.actor.scopeId
        : (input.companyId ?? null);
    return yield* repository.listRequests({
      actorRole: input.actor.role,
      auditorId: input.actor.role === "auditor" ? input.actor.userId : null,
      companyId,
      openOnly: input.openOnly ?? false,
    });
  }
);

/**
 * The gate read for another module.
 * It holds no names and no file data. The caller authorizes its own command.
 */
export const readRecruitmentClearance = Effect.fn(
  "verification.readRecruitmentClearance"
)(function* readRecruitmentClearance(input: {
  companyId: string;
  userId: string | null;
}) {
  const repository = yield* RecruitmentReviewRepository;
  return yield* repository.readClearance(input);
});

/**
 * The recruitment gate.
 * A company and the acting representative both need approval before the person
 * can post, publish, or answer an application in Catalyst.
 */
export const checkRecruitmentGate = Effect.fn(
  "verification.checkRecruitmentGate"
)(function* checkRecruitmentGate(input: {
  companyId: string;
  userId: string | null;
}) {
  const clearance = yield* readRecruitmentClearance(input);
  const gate = evaluateRecruitmentGate(clearance);
  if (!gate.allowed) {
    return yield* forbiddenError(recruitmentGateMessage(gate.code));
  }
  return gate;
});
