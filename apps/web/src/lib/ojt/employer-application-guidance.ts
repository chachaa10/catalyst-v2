import type { ApplicationStatus, OfferStatus } from "./views.js";

/**
 * The next valid action for one application, as the Employer reads it.
 *
 * The server keeps the state rules. This file only names the one action that
 * moves the record on, and the words that a costly action confirms with. The
 * confirm names the record and the effect before the employer commits.
 */
export type EmployerNextKey =
  | "decide"
  | "interview"
  | "none"
  | "offer"
  | "review"
  | "wait";

export interface EmployerNextAction {
  /** The short state word on the badge. */
  label: string;
  /** The one action. */
  action: string;
  /** Who acts, and what follows. */
  detail: string;
  key: EmployerNextKey;
}

const accepted: EmployerNextAction = {
  action: "No application action is left.",
  detail:
    "The OJT Adviser clears the initial folder. The hosted student record shows the placement dates.",
  key: "none",
  label: "Accepted",
};

const closed: EmployerNextAction = {
  action: "This application is closed.",
  detail: "No action is left. The record stays for history.",
  key: "none",
  label: "Closed",
};

export const employerNextAction = (input: {
  /** The answer deadline, already formatted for the screen. */
  offerDeadline: string | null;
  offerStatus: OfferStatus | null;
  status: ApplicationStatus;
}): EmployerNextAction => {
  switch (input.status) {
    case "accepted": {
      return accepted;
    }
    case "rejected":
    case "withdrawn": {
      return closed;
    }
    case "offered": {
      if (input.offerStatus !== "open") {
        return {
          action: "Decide the next state.",
          detail:
            "The offer is not open. Record a shortlist or a rejection, then answer the student.",
          key: "decide",
          label: "Offer closed",
        };
      }
      return {
        action: "Wait for the student answer.",
        detail:
          input.offerDeadline === null
            ? "The student answers before the deadline. You can withdraw the offer until then."
            : `The student answers by ${input.offerDeadline}. You can withdraw the offer until then.`,
        key: "wait",
        label: "Offer open",
      };
    }
    case "interview": {
      return {
        action: "Send one open offer.",
        detail:
          "The offer names an answer deadline. Acceptance is not clearance to start OJT. The adviser clears the folder.",
        key: "offer",
        label: "Interview set",
      };
    }
    case "shortlisted": {
      return {
        action: "Record the interview or send one offer.",
        detail:
          "The student sees the interview date, or the offer with its deadline.",
        key: "interview",
        label: "Shortlisted",
      };
    }
    case "submitted": {
      return {
        action: "Review the application.",
        detail:
          "Record a shortlist, an interview, or a rejection. The student sees the state.",
        key: "review",
        label: "New",
      };
    }
    case "under_review": {
      return {
        action: "Review the application.",
        detail:
          "Record a shortlist, an interview, or a rejection. One answer moves this application on.",
        key: "review",
        label: "In review",
      };
    }
    default: {
      // Every state holds an answer. A new state still names one next step.
      return closed;
    }
  }
};

/** The costly actions that confirm before the employer commits. */
export type EmployerCostlyEffect =
  | "reject_application"
  | "send_offer"
  | "withdraw_offer";

export interface EmployerActionConfirm {
  confirmLabel: string;
  detail: string;
  title: string;
}

/** The confirm names the record and the effect. */
export const employerActionConfirm = (input: {
  companyName: string;
  /** The answer deadline for a sent offer, already formatted. */
  deadline?: string | null;
  effect?: EmployerCostlyEffect;
  postingTitle: string;
  studentName: string;
}): EmployerActionConfirm => {
  const record = `${input.studentName} for ${input.postingTitle} at ${input.companyName}`;
  if (input.effect === "withdraw_offer") {
    return {
      confirmLabel: "Withdraw the offer",
      detail: `Withdraw the offer to ${record}? The application returns to the shortlist and the student sees the withdrawal.`,
      title: "Withdraw this offer?",
    };
  }
  if (input.effect === "reject_application") {
    return {
      confirmLabel: "Reject the application",
      detail: `Reject the application from ${record}? The student sees the rejection and the reason. You cannot undo it.`,
      title: "Reject this application?",
    };
  }
  return {
    confirmLabel: "Send the offer",
    detail:
      input.deadline === null || input.deadline === undefined
        ? `Send the offer to ${record}? The student must answer before the deadline. The offer is not clearance to start OJT.`
        : `Send the offer to ${record}? The student must answer by ${input.deadline}. The offer is not clearance to start OJT.`,
    title: "Send this offer?",
  };
};
