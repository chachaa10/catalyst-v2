import type {
  ApplicationStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import {
  consentText,
  coverNoteMaxLength,
  employerReviewStatuses,
  endorsementMaxBytes,
  offerDeadlineIsValid,
  reasonMaxLength,
  reasonMinLength,
  resumeMaxBytes,
  sharingAcknowledgmentText,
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
    coverNote?: string | null;
    endorsementDocumentId: string;
    postingId: string;
    resumeDocumentId: string;
    sharingAcknowledged?: boolean;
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

    if (input.sharingAcknowledged !== true) {
      return yield* failWith(validationError, sharingAcknowledgmentText);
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

    const coverNote = input.coverNote?.trim() ?? "";

    if (coverNote.length > coverNoteMaxLength) {
      return yield* failWith(
        validationError,
        `Keep the message to ${coverNoteMaxLength} characters or fewer.`
      );
    }

    const repository = yield* ApplicationsRepository;

    return yield* repository.apply({
      actorId: input.actor.userId,
      consent: true,
      coverNote: coverNote.length === 0 ? null : coverNote,
      endorsementDocumentId: input.endorsementDocumentId.trim(),
      postingId: input.postingId.trim(),
      resumeDocumentId: input.resumeDocumentId.trim(),
      sharingAcknowledged: true,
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
    acknowledged?: boolean;
    actor: Actor;
    offerId: string;
    reason?: string | null;
    response: "accept" | "decline";
  }) {
    yield* authorize({
      action: "respond",
      actor: input.actor,
      resource: "offer",
      targetId: input.offerId,
      targetType: "offer",
    });

    if (input.response === "accept" && input.acknowledged !== true) {
      return yield* failWith(
        validationError,
        "Acknowledge the effects on your other applications, offers and external requests before accepting."
      );
    }

    const reason = input.reason?.trim() ?? "";

    if (reason.length > reasonMaxLength) {
      return yield* failWith(
        validationError,
        `Keep the reason to ${reasonMaxLength} characters or fewer.`
      );
    }

    const repository = yield* ApplicationsRepository;

    return yield* repository.respondOffer({
      acknowledged: input.acknowledged,
      actor: input.actor,
      offerId: input.offerId,
      reason: reason.length === 0 ? null : reason,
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


const requireStudentAccount = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(
        forbiddenError("This page belongs to the student account.")
      );

export const listStudentApplications = Effect.fn(
  "applications.listStudentApplications"
)(function* listStudentApplications(input: { actor: Actor }) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetType: "application",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.listStudentApplications({ actor: input.actor });
});

export const getStudentPublicKey = Effect.fn(
  "applications.getStudentPublicKey"
)(function* getStudentPublicKey(input: { actor: Actor }) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetType: "application",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.getStudentPublicKey({ actor: input.actor });
});

export const getStudentApplicationDetail = Effect.fn(
  "applications.getStudentApplicationDetail"
)(function* getStudentApplicationDetail(input: {
  actor: Actor;
  applicationId: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetId: input.applicationId,
    targetType: "application",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.getStudentApplicationDetail({
    actor: input.actor,
    applicationId: input.applicationId,
  });
});

export const getStudentApplyContext = Effect.fn(
  "applications.getStudentApplyContext"
)(function* getStudentApplyContext(input: {
  actor: Actor;
  postingId: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "create",
    actor: input.actor,
    resource: "application",
    targetId: input.postingId,
    targetType: "application",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.getStudentApplyContext({
    actor: input.actor,
    postingId: input.postingId,
  });
});

export const listStudentDocuments = Effect.fn(
  "applications.listStudentDocuments"
)(function* listStudentDocuments(input: { actor: Actor }) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.listStudentDocuments({ actor: input.actor });
});

export const confirmInterviewAttendance = Effect.fn(
  "applications.confirmInterviewAttendance"
)(function* confirmInterviewAttendance(input: {
  actor: Actor;
  applicationId: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "interview",
    targetId: input.applicationId,
    targetType: "application",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.confirmInterview({
    actor: input.actor,
    applicationId: input.applicationId,
  });
});

export const requestInterviewReschedule = Effect.fn(
  "applications.requestInterviewReschedule"
)(function* requestInterviewReschedule(input: {
  actor: Actor;
  applicationId: string;
  reason: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "interview",
    targetId: input.applicationId,
    targetType: "application",
  });
  const reason = input.reason.trim();

  if (reason.length < reasonMinLength) {
    return yield* failWith(
      validationError,
      `Write a reason with ${reasonMinLength} characters or more.`
    );
  }

  if (reason.length > reasonMaxLength) {
    return yield* failWith(
      validationError,
      `Keep the reason to ${reasonMaxLength} characters or fewer.`
    );
  }

  const repository = yield* ApplicationsRepository;

  return yield* repository.requestInterviewReschedule({
    actor: input.actor,
    applicationId: input.applicationId,
    reason,
  });
});

export const listStudentOffers = Effect.fn("applications.listStudentOffers")(
  function* listStudentOffers(input: { actor: Actor }) {
    yield* requireStudentAccount(input.actor);
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "offer",
      targetType: "offer",
    });
    const repository = yield* ApplicationsRepository;

    return yield* repository.listStudentOffers({ actor: input.actor });
  }
);

export const getStudentOfferDetail = Effect.fn(
  "applications.getStudentOfferDetail"
)(function* getStudentOfferDetail(input: { actor: Actor; offerId: string }) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "offer",
    targetId: input.offerId,
    targetType: "offer",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.getStudentOfferDetail({
    actor: input.actor,
    offerId: input.offerId,
  });
});

export const compareStudentOffers = Effect.fn(
  "applications.compareStudentOffers"
)(function* compareStudentOffers(input: {
  actor: Actor;
  offerIds: string[];
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "offer",
    targetType: "offer",
  });

  if (input.offerIds.length > 3) {
    return yield* failWith(validationError, "Choose up to 3 offers to compare.");
  }

  const repository = yield* ApplicationsRepository;

  return yield* repository.compareStudentOffers({
    actor: input.actor,
    offerIds: input.offerIds,
  });
});

export const getStudentApplicationDocument = Effect.fn(
  "applications.getStudentApplicationDocument"
)(function* getStudentApplicationDocument(input: {
  actor: Actor;
  applicationId: string;
  documentId: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "download",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  });
  const repository = yield* ApplicationsRepository;

  return yield* repository.getStudentApplicationDocument({
    actor: input.actor,
    applicationId: input.applicationId,
    documentId: input.documentId,
  });
});


export const recordStudentDocumentUpload = Effect.fn(
  "applications.recordStudentDocumentUpload"
)(function* recordStudentDocumentUpload(input: {
  actor: Actor;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  type: "endorsement_letter" | "resume";
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorize({
    action: "upload",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });

  if (
    input.fileName.trim().length === 0 ||
    input.fileName.length > 200 ||
    input.fileName.includes("/") ||
    input.fileName.includes("\\")
  ) {
    return yield* failWith(validationError, "The upload does not hold a file name.");
  }

  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return yield* failWith(validationError, "The file is empty.");
  }

  const maxBytes =
    input.type === "resume" ? resumeMaxBytes : endorsementMaxBytes;

  if (input.sizeBytes > maxBytes) {
    return yield* failWith(
      validationError,
      input.type === "resume"
        ? "The résumé is larger than 5 MB."
        : "The file is larger than 10 MB."
    );
  }

  const repository = yield* ApplicationsRepository;

  return yield* repository.recordStudentDocumentUpload(input);
});
