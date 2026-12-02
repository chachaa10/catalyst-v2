/**
 * The data contract for one review request. The action, the page, and the
 * browser query share these types. Only the server decides a request.
 */
import type { ReviewAnswer } from "#lib/ojt/review-decision.js";
import type {
  ReviewRequestDetail,
  ReviewRequestRow,
  ReviewRequestStatus,
} from "#lib/ojt/views.js";

import type {
  ClaimValues,
  ConflictValues,
  DecideValues,
  ReviewFieldErrors,
} from "./schema.js";

export interface ReviewScope {
  assignmentId: string;
  role: string;
  userId: string;
  userName: string;
}

export type ReviewAction =
  | { action: "claim"; values: ClaimValues }
  | { action: "conflict"; values: ConflictValues }
  | { action: "decide"; values: DecideValues };

export interface ReviewFailure {
  code: string;
  error: string;
  fieldErrors?: ReviewFieldErrors;
  values?: DecideValues;
}

export type ReviewOutcome =
  | { action: "claim" | "conflict"; notice: string; status: "changed" }
  | {
      action: "decide";
      decision: ReviewAnswer;
      notice: string;
      reason: string;
      status: "changed";
    }
  | { message: string; status: "unchanged" };

export type ReviewResult =
  | { readonly ok: true; readonly outcome: ReviewOutcome }
  | { readonly ok: false; readonly failure: ReviewFailure };

/** The core conflicts where the stored value already matches the request. */
export const unchangedMessages = [
  "The request already holds an auditor.",
  "The request holds another copy. Reload the request before you decide.",
  "This request holds a decision or another owner. Reload the request to read the check.",
  "This request holds a decision. Reload the request to read the check.",
] as const;

export const isUnchangedMessage = (message: string): boolean =>
  (unchangedMessages as readonly string[]).includes(message);

export const statusForAnswer = (answer: ReviewAnswer): ReviewRequestStatus => {
  if (answer === "approved") {
    return "approved";
  }
  if (answer === "rejected") {
    return "rejected";
  }
  return "returned";
};

const withoutPending = (detail: ReviewRequestDetail): ReviewRequestDetail => ({
  ...detail,
  history: detail.history.filter((entry) => !entry.id.startsWith("pending-")),
});

const decisionEntry = (answer: ReviewAnswer) => {
  if (answer === "approved") {
    return "Decision recorded";
  }
  if (answer === "rejected") {
    return "Request rejected";
  }
  return "Request returned";
};

/** The copy that the screen shows while the action is in flight. */
export const optimisticDetail = (
  detail: ReviewRequestDetail,
  write: ReviewAction,
  scope: ReviewScope
): ReviewRequestDetail => {
  if (write.action === "claim") {
    return {
      ...detail,
      auditorName: scope.userName,
      // The claim form stays in place and shows its pending label until the
      // server answers. The decision controls wait for the confirmed owner.
      canClaim: true,
      canDecide: false,
      claimedByMe: true,
    };
  }
  if (write.action === "conflict") {
    return {
      ...detail,
      auditorName: null,
      canClaim: false,
      canDecide: false,
      canDeclareConflict: false,
      claimedByMe: false,
    };
  }
  const { decision, reason } = write.values;
  return {
    ...detail,
    canClaim: false,
    canDecide: false,
    canDeclareConflict: detail.status === "in_review",
    history: [
      ...detail.history,
      {
        action: decisionEntry(decision),
        actorName: scope.userName,
        at: new Date().toISOString(),
        id: `pending-${decision}`,
        reason: reason.trim() || null,
      },
    ],
    status: statusForAnswer(decision),
  };
};

export const reconcileDetail = (
  detail: ReviewRequestDetail,
  outcome: ReviewOutcome,
  scope: ReviewScope
): ReviewRequestDetail => {
  const settled = withoutPending(detail);
  if (outcome.status === "unchanged") {
    return settled;
  }
  if (outcome.action === "claim") {
    return {
      ...settled,
      auditorName: scope.userName,
      canClaim: false,
      canDecide: settled.status === "in_review",
      claimedByMe: true,
    };
  }
  if (outcome.action === "conflict") {
    return {
      ...settled,
      auditorName: null,
      canClaim: false,
      canDecide: false,
      canDeclareConflict: false,
      claimedByMe: false,
    };
  }
  if (outcome.action === "decide") {
    return {
      ...settled,
      status: statusForAnswer(outcome.decision),
      canClaim: false,
      canDecide: false,
      canDeclareConflict: outcome.decision === "returned",
    };
  }
  return settled;
};

/** Patch only the affected row. Other requests keep their cached copy. */
export const optimisticQueue = (
  rows: ReviewRequestRow[],
  write: ReviewAction,
  scope: ReviewScope
): ReviewRequestRow[] => {
  if (write.action === "conflict") {
    return rows.filter((row) => row.id !== write.values.requestId);
  }
  return rows.map((row) => {
    if (row.id !== write.values.requestId) {
      return row;
    }
    if (write.action === "claim") {
      return { ...row, auditorName: scope.userName, claimedByMe: true };
    }
    return { ...row, status: statusForAnswer(write.values.decision) };
  });
};

export const reconcileQueue = (
  rows: ReviewRequestRow[],
  write: ReviewAction,
  outcome: ReviewOutcome
): ReviewRequestRow[] => {
  if (outcome.status === "unchanged") {
    return rows;
  }
  if (outcome.action === "conflict") {
    return rows.filter((row) => row.id !== write.values.requestId);
  }
  return rows.map((row) => {
    if (row.id !== write.values.requestId) {
      return row;
    }
    if (outcome.action === "decide") {
      return { ...row, status: statusForAnswer(outcome.decision) };
    }
    return { ...row, claimedByMe: true };
  });
};
