import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  forbiddenError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type {
  ApplicationStatus,
  InterviewMode,
} from "../domain/application-policy";
import {
  consentText,
  employerReviewStatuses,
  offerDeadlineIsValid,
  reasonMaxLength,
  reasonMinLength,
} from "../domain/application-policy";
import { ApplicationsRepository } from "./ports/applications-repository";

const companyScope = (actor: Actor) =>
  actor.scopeType === "company" && actor.scopeId
    ? { id: actor.scopeId, type: "company" as const }
    : null;

/**
 * The student applies to a posting.
 * The student records consent before the files reach the employer.
 */
export const applyToPosting = Effect.fn("applications.applyToPosting")(
  function* applyToPosting(input: {
    actor: Actor;
    consent: boolean;
    endorsementDocumentId: string;
    postingId: string;
    resumeDocumentId: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "application",
      targetId: input.postingId,
      targetType: "application",
    });
    if (!input.consent) {
      return yield* validationError(consentText);
    }
    if (
      input.resumeDocumentId.trim().length === 0 ||
      input.endorsementDocumentId.trim().length === 0
    ) {
      return yield* validationError(
        "Attach the resume and the adviser-signed endorsement letter."
      );
    }
    const repository = yield* ApplicationsRepository;
    return yield* repository.apply({
      actorId: input.actor.userId,
      consent: true,
      endorsementDocumentId: input.endorsementDocumentId.trim(),
      postingId: input.postingId.trim(),
      resumeDocumentId: input.resumeDocumentId.trim(),
    });
  }
);

/** The student withdraws an own application before a decision. */
export const withdrawApplication = Effect.fn(
  "applications.withdrawApplication"
)(function* withdrawApplication(input: {
  actor: Actor;
  applicationId: string;
  reason?: string | null;
}) {
  yield* authorize({
    action: "withdraw",
    actor: input.actor,
    resource: "application",
    targetId: input.applicationId,
    targetType: "application",
  });
  const repository = yield* ApplicationsRepository;
  return yield* repository.withdrawApplication({
    actor: input.actor,
    applicationId: input.applicationId,
    reason: input.reason?.trim().slice(0, reasonMaxLength) || null,
  });
});

/**
 * The employer answers an application.
 * The first useful response stops the delay flag.
 */
export const reviewApplication = Effect.fn("applications.reviewApplication")(
  function* reviewApplication(input: {
    actor: Actor;
    applicationId: string;
    note?: string | null;
    status: ApplicationStatus;
  }) {
    const scope = companyScope(input.actor);
    yield* authorize({
      action: "review",
      actor: input.actor,
      resource: "application",
      ...(scope ? { scope } : {}),
      targetId: input.applicationId,
      targetType: "application",
    });
    if (!employerReviewStatuses.includes(input.status)) {
      return yield* validationError("Choose a review state.");
    }
    const repository = yield* ApplicationsRepository;
    return yield* repository.reviewApplication({
      actor: input.actor,
      applicationId: input.applicationId,
      note: input.note?.trim().slice(0, reasonMaxLength) || null,
      status: input.status,
    });
  }
);

/** The employer records or reschedules one interview. */
export const scheduleInterview = Effect.fn("applications.scheduleInterview")(
  function* scheduleInterview(input: {
    actor: Actor;
    applicationId: string;
    mode: InterviewMode;
    notes?: string | null;
    scheduledAt: string;
  }) {
    const scope = companyScope(input.actor);
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "interview",
      ...(scope ? { scope } : {}),
      targetId: input.applicationId,
      targetType: "application",
    });
    const scheduledAt = new Date(input.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      return yield* validationError("Enter the interview time.");
    }
    const repository = yield* ApplicationsRepository;
    return yield* repository.addInterview({
      actor: input.actor,
      interview: {
        applicationId: input.applicationId,
        mode: input.mode,
        notes: input.notes?.trim().slice(0, reasonMaxLength) || null,
        scheduledAt,
      },
    });
  }
);

/** The employer sends one open offer with a response deadline. */
export const sendOffer = Effect.fn("applications.sendOffer")(
  function* sendOffer(input: {
    actor: Actor;
    applicationId: string;
    responseDeadline: string;
  }) {
    const scope = companyScope(input.actor);
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "offer",
      ...(scope ? { scope } : {}),
      targetId: input.applicationId,
      targetType: "offer",
    });
    const responseDeadline = new Date(input.responseDeadline);
    if (
      Number.isNaN(responseDeadline.getTime()) ||
      !offerDeadlineIsValid(responseDeadline)
    ) {
      return yield* validationError("Enter a response deadline in the future.");
    }
    const repository = yield* ApplicationsRepository;
    return yield* repository.sendOffer({
      actor: input.actor,
      applicationId: input.applicationId,
      responseDeadline,
    });
  }
);

/** The employer withdraws an open offer. The application returns to shortlist. */
export const withdrawOffer = Effect.fn("applications.withdrawOffer")(
  function* withdrawOffer(input: {
    actor: Actor;
    offerId: string;
    reason: string;
  }) {
    const scope = companyScope(input.actor);
    yield* authorize({
      action: "withdraw",
      actor: input.actor,
      resource: "offer",
      ...(scope ? { scope } : {}),
      targetId: input.offerId,
      targetType: "offer",
    });
    const reason = input.reason.trim();
    if (reason.length < reasonMinLength) {
      return yield* validationError(
        `Write a reason with ${reasonMinLength} characters or more.`
      );
    }
    const repository = yield* ApplicationsRepository;
    return yield* repository.withdrawOffer({
      actor: input.actor,
      offerId: input.offerId,
      reason: reason.slice(0, reasonMaxLength),
    });
  }
);

/**
 * The student answers an offer.
 * An acceptance withdraws the other open applications and reserves the slot.
 */
export const respondToOffer = Effect.fn("applications.respondToOffer")(
  function* respondToOffer(input: {
    actor: Actor;
    offerId: string;
    response: "accept" | "decline";
  }) {
    yield* authorize({
      action: "respond",
      actor: input.actor,
      resource: "offer",
      targetId: input.offerId,
      targetType: "offer",
    });
    const repository = yield* ApplicationsRepository;
    return yield* repository.respondOffer({
      actor: input.actor,
      offerId: input.offerId,
      response: input.response,
    });
  }
);

/**
 * The sweep for the offers that passed their deadline.
 * The parent holds the scheduled job. This pass authorises the Admin only.
 */
export const expireOffers = Effect.fn("applications.expireOffers")(
  function* expireOffers(input: { actor: Actor; now?: string | null }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "offer",
      targetType: "offer",
    });
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("The offer sweep belongs to the Admin job.");
    }
    const now = input.now ? new Date(input.now) : new Date();
    if (Number.isNaN(now.getTime())) {
      return yield* validationError("Enter a valid cutoff time.");
    }
    const repository = yield* ApplicationsRepository;
    const offers = yield* repository.expireOffers({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      now,
    });
    return { expired: offers.length, now: now.toISOString(), offers };
  }
);

export const listApplications = Effect.fn("applications.listApplications")(
  function* listApplications(input: {
    actor: Actor;
    search: string;
    status?: ApplicationStatus;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "application",
      targetType: "application",
    });
    const repository = yield* ApplicationsRepository;
    return yield* repository.listApplications({
      actor: input.actor,
      search: input.search.trim(),
      status: input.status,
    });
  }
);

export const getApplication = Effect.fn("applications.getApplication")(
  function* getApplication(input: { actor: Actor; applicationId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "application",
      targetId: input.applicationId,
      targetType: "application",
    });
    const repository = yield* ApplicationsRepository;
    const application = yield* repository.getApplication({
      actor: input.actor,
      applicationId: input.applicationId,
    });
    if (!application) {
      return yield* notFoundError("Application not found.");
    }
    return application;
  }
);
