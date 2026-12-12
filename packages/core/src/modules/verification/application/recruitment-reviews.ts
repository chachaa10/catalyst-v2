import { authorize } from "@core/modules/identity/identity.public";
import type {
  RecruitmentDecision,
  RecruitmentGate,
} from "@core/modules/verification/domain/recruitment-review";
import {
  evaluateRecruitmentGate,
  recruitmentEvidenceLimit,
  recruitmentGateCodes,
  recruitmentGateMessage,
  recruitmentReasonMaxLength,
  recruitmentReasonMinLength,
} from "@core/modules/verification/domain/recruitment-review";
import type { Actor } from "@core/shared/actor";
import { forbiddenError, validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { RecruitmentReviewRepository } from "./ports/recruitment-review-repository";

const companyScopeOf = (actor: Actor) => {
  if (
    actor.role !== "employer" ||
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    return null;
  }

  return { id: actor.scopeId, type: "company" as const };
};

type DocumentIdCheck =
  | { readonly documentIds: string[]; readonly ok: true }
  | { readonly error: string; readonly ok: false };

const cleanDocumentIds = (documentIds: readonly string[]) => {
  const unique = [...new Set(documentIds.map((id) => id.trim()))].filter(
    (id) => id.length > 0
  );

  if (unique.length === 0) {
    return {
      error: "Attach at least one evidence file.",
      ok: false,
    } satisfies DocumentIdCheck;
  }

  if (unique.length > recruitmentEvidenceLimit) {
    return {
      error: `Attach ${recruitmentEvidenceLimit} files or fewer.`,
      ok: false,
    } satisfies DocumentIdCheck;
  }

  return { documentIds: unique, ok: true } satisfies DocumentIdCheck;
};

const trimmedOrNull = (value?: string | null) => {
  if (value === null || value === undefined) {
    return null;
  }

  const text = value.trim();

  return text.length === 0 ? null : text;
};

const cleanReason = (reason: string) => {
  const text = reason.trim();

  if (text.length < recruitmentReasonMinLength) {
    return null;
  }

  return text.slice(0, recruitmentReasonMaxLength);
};

const cleanDecisionItem = (input: {
  decision: RecruitmentDecision;
  decisionItem?: string | null;
  reason: string | null;
}) => {
  if (input.decision === "approve") {
    return null;
  }

  const named = input.decisionItem?.trim() ?? "";
  const item = named.length > 0 ? named : (input.reason ?? "");

  return item.slice(0, recruitmentReasonMaxLength).trim() || null;
};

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

  if (!documentIds.ok) {
    return yield* validationError(documentIds.error);
  }

  const repository = yield* RecruitmentReviewRepository;

  return yield* repository.submitEvidence({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    companyId: scope.id,
    companyName: trimmedOrNull(input.companyName),
    documentIds: documentIds.documentIds,
    kind: "company_registration",
    membershipId: null,
    registrationNumber: trimmedOrNull(input.registrationNumber),
  });
});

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

  if (!documentIds.ok) {
    return yield* validationError(documentIds.error);
  }

  const repository = yield* RecruitmentReviewRepository;

  return yield* repository.submitEvidence({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    companyId: scope.id,
    companyName: null,
    documentIds: documentIds.documentIds,
    kind: "representative_authority",
    membershipId: null,
    registrationNumber: null,
  });
});

export const claimReviewRequest = Effect.fn("verification.claimReviewRequest")(
  function* claimReviewRequest(input: { actor: Actor; requestId: string }) {
    if (input.actor.role !== "company_manager") {
      return yield* forbiddenError(
        "Only a Company Manager can claim a request."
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
      company_managerId: input.actor.userId,
      requestId: input.requestId,
    });
  }
);

export const assignReviewRequest = Effect.fn(
  "verification.assignReviewRequest"
)(function* assignReviewRequest(input: {
  actor: Actor;
  company_managerId: string;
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
    company_managerId: input.company_managerId,
    requestId: input.requestId,
  });
});

const isRevision = (revision: number) =>
  Number.isSafeInteger(revision) && revision > 0;

export const missingRevisionMessage =
  "Reload the request. The decision needs the copy that waits for a check.";

export const decideReviewRequest = Effect.fn(
  "verification.decideReviewRequest"
)(function* decideReviewRequest(input: {
  actor: Actor;
  decision: RecruitmentDecision;
  decisionItem?: string | null;

  expectedRevision: number;
  reason: string;
  requestId: string;
}) {
  if (input.actor.role !== "company_manager") {
    return yield* forbiddenError(
      "Only a Company Manager can decide a request."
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

  if (needsReason && reason === null) {
    return yield* validationError(
      `Write a reason with ${recruitmentReasonMinLength} characters or more.`
    );
  }

  const repository = yield* RecruitmentReviewRepository;

  const decisionItemInput: Parameters<typeof cleanDecisionItem>[0] = {
    decision: input.decision,
    reason,
  };

  if (input.decisionItem !== undefined) {
    decisionItemInput.decisionItem = input.decisionItem;
  }

  const decisionItem = cleanDecisionItem(decisionItemInput);

  return yield* repository.decideRequest({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    company_managerId: input.actor.userId,
    decision: input.decision,
    decisionItem,
    expectedRevision: input.expectedRevision,
    reason,
    requestId: input.requestId,
  });
});

export const declareReviewConflict = Effect.fn(
  "verification.declareReviewConflict"
)(function* declareReviewConflict(input: { actor: Actor; requestId: string }) {
  if (input.actor.role !== "company_manager") {
    return yield* forbiddenError(
      "Only a Company Manager can declare a conflict."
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
    company_managerId: input.actor.userId,
    requestId: input.requestId,
  });
});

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
      company_managerId:
        input.actor.role === "company_manager" ? input.actor.userId : null,
      companyId,
      openOnly: input.openOnly ?? false,
    });
  }
);

export const readRecruitmentClearance = Effect.fn(
  "verification.readRecruitmentClearance"
)(function* readRecruitmentClearance(input: {
  companyId: string;
  userId: string | null;
}) {
  const repository = yield* RecruitmentReviewRepository;

  return yield* repository.readClearance(input);
});

export const checkRecruitmentGate = Effect.fn(
  "verification.checkRecruitmentGate"
)(function* checkRecruitmentGate(input: {
  companyId: string;
  userId: string | null;
}) {
  const clearance = yield* readRecruitmentClearance(input);
  const evaluated = evaluateRecruitmentGate(clearance);

  const code = recruitmentGateCodes.find(
    (candidate) => candidate === evaluated.code
  );

  if (code === undefined) {
    return yield* forbiddenError("Recruitment is not allowed.");
  }

  const gate = { allowed: evaluated.allowed, code } satisfies RecruitmentGate;

  if (!gate.allowed) {
    return yield* forbiddenError(recruitmentGateMessage(gate.code));
  }

  return gate;
});
