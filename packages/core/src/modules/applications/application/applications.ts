import type {
  ApplicationStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import {
  consentText,
  employerReviewStatuses,
  offerDeadlineIsValid,
  reasonMaxLength,
  reasonMinLength,
} from "@core/modules/applications/domain/application-policy";
import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import {
  forbiddenError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { DateTime, Effect, Option } from "effect";

import { ApplicationsRepository } from "./ports/applications-repository";

const failWith = <E>(make: (message: string) => E, message: string) =>
  Effect.fail({ message }).pipe(Effect.mapError(() => make(message)));

const companyScope = (actor: Actor) =>
  actor.scopeType === "company" &&
  actor.scopeId !== null &&
  actor.scopeId.length > 0
    ? { id: actor.scopeId, type: "company" as const }
    : null;

const trimmedOrNull = (value?: string | null) => {
  if (value === null || value === undefined) {
    return null;
  }

  const text = value.trim().slice(0, reasonMaxLength);

  return text.length === 0 ? null : text;
};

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
      return yield* failWith(validationError, consentText);
    }

    if (
      input.resumeDocumentId.trim().length === 0 ||
      input.endorsementDocumentId.trim().length === 0
    ) {
      return yield* failWith(
        validationError,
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
    reason: trimmedOrNull(input.reason),
  });
});

export const reviewApplication = Effect.fn("applications.reviewApplication")(
  function* reviewApplication(input: {
    actor: Actor;
    applicationId: string;
    note?: string | null;
    status: ApplicationStatus;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "review",
      actor: input.actor,
      resource: "application",
      targetId: input.applicationId,
      targetType: "application",
    };

    yield* authorize(
      scope === null ? authorization : { ...authorization, scope }
    );

    if (!employerReviewStatuses.includes(input.status)) {
      return yield* failWith(validationError, "Choose a review state.");
    }

    const repository = yield* ApplicationsRepository;

    return yield* repository.reviewApplication({
      actor: input.actor,
      applicationId: input.applicationId,
      note: trimmedOrNull(input.note),
      status: input.status,
    });
  }
);

export const scheduleInterview = Effect.fn("applications.scheduleInterview")(
  function* scheduleInterview(input: {
    actor: Actor;
    applicationId: string;
    mode: InterviewMode;
    notes?: string | null;
    scheduledAt: string;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "create",
      actor: input.actor,
      resource: "interview",
      targetId: input.applicationId,
      targetType: "application",
    };

    yield* authorize(
      scope === null ? authorization : { ...authorization, scope }
    );

    const parsedScheduledAt = DateTime.make(input.scheduledAt);

    if (Option.isNone(parsedScheduledAt)) {
      return yield* failWith(validationError, "Enter the interview time.");
    }

    const scheduledAt = DateTime.toDate(parsedScheduledAt.value);

    const repository = yield* ApplicationsRepository;

    return yield* repository.addInterview({
      actor: input.actor,
      interview: {
        applicationId: input.applicationId,
        mode: input.mode,
        notes: trimmedOrNull(input.notes),
        scheduledAt,
      },
    });
  }
);

export const sendOffer = Effect.fn("applications.sendOffer")(
  function* sendOffer(input: {
    actor: Actor;
    applicationId: string;
    responseDeadline: string;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "create",
      actor: input.actor,
      resource: "offer",
      targetId: input.applicationId,
      targetType: "offer",
    };

    yield* authorize(
      scope === null ? authorization : { ...authorization, scope }
    );

    const parsedDeadline = DateTime.make(input.responseDeadline);

    if (
      Option.isNone(parsedDeadline) ||
      !offerDeadlineIsValid(DateTime.toDate(parsedDeadline.value))
    ) {
      return yield* failWith(
        validationError,
        "Enter a response deadline in the future."
      );
    }

    const responseDeadline = DateTime.toDate(parsedDeadline.value);

    const repository = yield* ApplicationsRepository;

    return yield* repository.sendOffer({
      actor: input.actor,
      applicationId: input.applicationId,
      responseDeadline,
    });
  }
);

export const withdrawOffer = Effect.fn("applications.withdrawOffer")(
  function* withdrawOffer(input: {
    actor: Actor;
    offerId: string;
    reason: string;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "withdraw",
      actor: input.actor,
      resource: "offer",
      targetId: input.offerId,
      targetType: "offer",
    };

    yield* authorize(
      scope === null ? authorization : { ...authorization, scope }
    );
    const reason = input.reason.trim();

    if (reason.length < reasonMinLength) {
      return yield* failWith(
        validationError,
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

export const expireOffers = Effect.fn("applications.expireOffers")(
  function* expireOffers(input: { actor: Actor; now?: string | null }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "offer",
      targetType: "offer",
    });

    if (input.actor.role !== "admin") {
      return yield* failWith(
        forbiddenError,
        "The offer sweep belongs to the Admin job."
      );
    }

    const now =
      input.now === null || input.now === undefined || input.now.length === 0
        ? DateTime.make(yield* DateTime.nowAsDate)
        : DateTime.make(input.now);

    if (Option.isNone(now)) {
      return yield* failWith(validationError, "Enter a valid cutoff time.");
    }

    const cutoff = DateTime.toDate(now.value);

    const repository = yield* ApplicationsRepository;

    const offers = yield* repository.expireOffers({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      now: cutoff,
    });

    return { expired: offers.length, now: cutoff.toISOString(), offers };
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

    const query: Parameters<typeof repository.listApplications>[0] = {
      actor: input.actor,
      search: input.search.trim(),
    };

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listApplications(query);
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
      return yield* failWith(notFoundError, "Application not found.");
    }

    return application;
  }
);
