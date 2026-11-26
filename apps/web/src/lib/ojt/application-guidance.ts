import type { ApplicationStatus, OfferStatus } from "./views.js";

/**
 * The screen copy for one application. The server enforces the state. This
 * helper only names the record state and the person who acts next.
 */
export type ApplicationNextActor = "adviser" | "company" | "none" | "student";

export interface ApplicationGuidance {
  nextAction: string;
  nextActor: ApplicationNextActor;
  nextActorLabel: string;
}

const guidanceByStatus: Record<ApplicationStatus, ApplicationGuidance> = {
  accepted: {
    nextAction:
      "Your OJT Adviser checks the initial folder. An accepted offer is not clearance to start OJT.",
    nextActor: "adviser",
    nextActorLabel: "Your OJT Adviser",
  },
  interview: {
    nextAction:
      "The company holds the interview and decides the next step. Wait for the company.",
    nextActor: "company",
    nextActorLabel: "The company",
  },
  offered: {
    nextAction:
      "The company sent an offer. You answer the offer before the response deadline.",
    nextActor: "student",
    nextActorLabel: "You",
  },
  rejected: {
    nextAction:
      "The company did not continue with this application. No action is needed.",
    nextActor: "none",
    nextActorLabel: "No action",
  },
  shortlisted: {
    nextAction:
      "The company shortlisted your application and decides the next step. Wait for the company.",
    nextActor: "company",
    nextActorLabel: "The company",
  },
  submitted: {
    nextAction:
      "The company reviews your application. Wait for the company to answer.",
    nextActor: "company",
    nextActorLabel: "The company",
  },
  under_review: {
    nextAction:
      "The company reviews your application. Wait for the company to answer.",
    nextActor: "company",
    nextActorLabel: "The company",
  },
  withdrawn: {
    nextAction: "You withdrew this application. No action is needed.",
    nextActor: "none",
    nextActorLabel: "No action",
  },
};

export const applicationGuidance = (input: {
  offerStatus: OfferStatus | null;
  status: ApplicationStatus;
}): ApplicationGuidance => {
  if (input.status === "offered" && input.offerStatus !== "open") {
    return {
      nextAction:
        "The offer is closed. The company decides the next step. Wait for the company.",
      nextActor: "company",
      nextActorLabel: "The company",
    };
  }
  return guidanceByStatus[input.status];
};

export interface OfferResponseGuidance {
  confirmLabel: string;
  detail: string;
  title: string;
}

/**
 * The confirm text names the record and the effect before the student commits.
 * An acceptance names the other applications that close.
 */
export const offerResponseGuidance = (input: {
  companyName: string;
  postingTitle: string;
  response: "accept" | "decline";
}): OfferResponseGuidance =>
  input.response === "accept"
    ? {
        confirmLabel: "Accept the offer",
        detail: `Accept the offer from ${input.companyName} for ${input.postingTitle}? Your other open applications close. This does not clear you to start OJT.`,
        title: "Accept this offer?",
      }
    : {
        confirmLabel: "Decline the offer",
        detail: `Decline the offer from ${input.companyName} for ${input.postingTitle}? The company sees your answer. You can apply to other postings.`,
        title: "Decline this offer?",
      };
