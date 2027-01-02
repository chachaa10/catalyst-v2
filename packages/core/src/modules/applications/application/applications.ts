import type {
  StudentApplicationTab,
  StudentApplicationsPage,
} from "@core/modules/applications/domain/application";
import type {
  ApplicationOutcome,
  ApplicationStatus,
  EmployerBulkReviewStatus,
  InterviewMode,
} from "@core/modules/applications/domain/application-policy";
import {
  coverNoteMaxLength,
  employerBulkReviewStatuses,
  employerReviewStatuses,
  endorsementMaxBytes,
  offerDeadlineIsValid,
  reasonMaxLength,
  reasonMinLength,
  resumeMaxBytes,
} from "@core/modules/applications/domain/application-policy";
import { defaultOfferResponseDeadline } from "@core/modules/applications/domain/offer-policy";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { recordBranchConfirmation } from "@core/modules/internships/intake.public";
import {
  queueRepresentativeNotice,
  queueStudentNotice,
  representativeNoticeTemplates,
  sendInboxMessage,
  startOrResumeInboxThread,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type {
  RepresentativeNoticeTemplate,
  StudentNoticeTemplate,
} from "@core/modules/notifications/notifications.public";
import { createInternalPlacement } from "@core/modules/placements/confirmation.public";
import { checkRecruitmentGate } from "@core/modules/verification/verification.public";
import type { Actor } from "@core/shared/actor";
import { mapTransactionFailure } from "@core/shared/transaction";
import { DateTime, Effect, Option } from "effect";

import type {
  ApplicationConflictReason,
  ApplicationDatabaseReason,
  ApplicationError,
} from "./application-errors";
import {
  applicationConflictError,
  applicationDatabaseError,
  applicationErrorFromIdentity,
  applicationForbiddenError,
  applicationNotFoundError,
  applicationValidationError,
} from "./application-errors";
import { ApplicationReviewPort } from "./ports/application-review-port";
import type {
  ApplicationDraftInput,
  ApplicationPreviewInput,
} from "./ports/application-submission-port";
import { ApplicationSubmissionPort } from "./ports/application-submission-port";
import type {
  ApplicationAuditEvent,
  BulkReviewDecisionInput,
  CancelledInterviewNoticeFacts,
  InterviewNoticeFacts,
  OfferNoticeTarget,
} from "./ports/applications-ports";
import { OfferManagementPort } from "./ports/offer-management-port";
import { PostingTakedownPort } from "./ports/posting-takedown-port";
import { StudentApplicationPort } from "./ports/student-application-port";
import { StudentDocumentPort } from "./ports/student-document-port";
import { StudentOfferPort } from "./ports/student-offer-port";

const authorizeApplication = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(applicationErrorFromIdentity));

const inApplicationTransaction = <A, R>(
  reason: ApplicationDatabaseReason,
  effect: Effect.Effect<A, ApplicationError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    applicationDatabaseError(reason, cause)
  );

const recordApplicationAudits = (
  events: readonly ApplicationAuditEvent[],
  reason: ApplicationDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      recordAuditEvent(event).pipe(
        Effect.mapError((cause) => applicationDatabaseError(reason, cause))
      ),
    { discard: true }
  );

const expireDueOffersInTransaction = (input: {
  actorId: string | null;
  actorRole: string | null;
  now: Date;
  reason: ApplicationDatabaseReason;
}) =>
  Effect.gen(function* expireDueOffersEffect() {
    const repository = yield* OfferManagementPort;

    const records = yield* repository.expireOffers({
      actorId: input.actorId ?? "",
      actorRole: input.actorRole ?? "system",
      now: input.now,
    });

    for (const record of records) {
      yield* recordAuditEvent({
        action: "offer.expire",
        actorId: input.actorId,
        actorRole: input.actorRole ?? "system",
        metadata: {
          applicationId: record.applicationId,
          responseDeadline: record.responseDeadline,
        },
        outcome: "done",
        targetId: record.offerId,
        targetType: "offer",
      }).pipe(
        Effect.mapError((cause) =>
          applicationDatabaseError(input.reason, cause)
        )
      );

      yield* queueStudentNotice({
        dedupeKey: `offer-expired:${record.offerId}`,
        recipient: {
          email: record.recipientEmail,
          userId: record.recipientUserId,
        },
        relatedId: record.offerId,
        relatedType: "offer",
        template: studentNoticeTemplates.offerExpired,
        variables: { status: "expired" },
      }).pipe(
        Effect.mapError((cause) =>
          applicationDatabaseError(input.reason, cause)
        )
      );
    }

    return records;
  });

const gateConflictReasons = new Map<string, ApplicationConflictReason>([
  ["company_review_missing", "company_review_missing"],
  ["company_review_open", "company_review_open"],
  ["company_review_rejected", "company_review_rejected"],
  ["company_review_returned", "company_review_returned"],
  ["company_suspended", "company_suspended"],
  ["evidence_restricted", "evidence_restricted"],
  ["membership_inactive", "membership_inactive"],
  ["representative_review_missing", "representative_review_missing"],
  ["representative_review_open", "representative_review_open"],
  ["representative_review_rejected", "representative_review_rejected"],
  ["representative_review_returned", "representative_review_returned"],
  ["representative_vacant", "company_vacant"],
]);

const gateConflictReasonFor = (code: string) =>
  gateConflictReasons.get(code) ?? "company_unverified";

const requireOfferGate = (input: { companyId: string; userId: string }) =>
  checkRecruitmentGate(input).pipe(
    Effect.mapError((cause) =>
      cause._tag === "VerificationForbiddenError"
        ? applicationConflictError(gateConflictReasonFor(cause.reason))
        : applicationDatabaseError("authorize", cause)
    ),
    Effect.asVoid
  );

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

const reviewNoticeTemplateFor = (status: ApplicationStatus) => {
  if (status === "under_review") {
    return studentNoticeTemplates.applicationUnderReview;
  }

  if (status === "shortlisted") {
    return studentNoticeTemplates.applicationShortlisted;
  }

  if (status === "rejected") {
    return studentNoticeTemplates.applicationRejected;
  }

  return null;
};

const queueReviewNotice = (input: {
  applicationId: string;
  companyName: string;
  reason: ApplicationDatabaseReason;
  recipient: { email: string; userId: string };
  role: string;
  status: ApplicationStatus;
}) => {
  const template = reviewNoticeTemplateFor(input.status);

  if (template === null) {
    return Effect.void;
  }

  return queueStudentNotice({
    recipient: input.recipient,
    relatedId: input.applicationId,
    relatedType: "application",
    template,
    variables: { company: input.companyName, role: input.role },
  }).pipe(
    Effect.mapError((cause) => applicationDatabaseError(input.reason, cause))
  );
};

const interviewNoticeVariables = (facts: InterviewNoticeFacts) => ({
  alternativeScheduledAt: facts.alternativeStartsAt ?? "",
  company: facts.companyName,
  originalScheduledAt: facts.originalScheduledAt ?? "",
  reason: facts.reason ?? "",
  role: facts.role,
  scheduledAt: facts.scheduledAt,
});

const queueInterviewNoticePair = (input: {
  facts: InterviewNoticeFacts;
  reason: ApplicationDatabaseReason;
  representativeTemplate: RepresentativeNoticeTemplate;
  studentTemplate: StudentNoticeTemplate;
}) =>
  Effect.gen(function* queueInterviewNoticePairEffect() {
    const variables = interviewNoticeVariables(input.facts);

    yield* queueStudentNotice({
      recipient: input.facts.student,
      relatedId: input.facts.applicationId,
      relatedType: "application",
      template: input.studentTemplate,
      variables,
    }).pipe(
      Effect.mapError((cause) => applicationDatabaseError(input.reason, cause))
    );

    yield* Effect.forEach(
      input.facts.representatives,
      (recipient) =>
        queueRepresentativeNotice({
          recipient,
          relatedId: input.facts.applicationId,
          relatedType: "application",
          template: input.representativeTemplate,
          variables,
        }).pipe(
          Effect.mapError((cause) =>
            applicationDatabaseError(input.reason, cause)
          )
        ),
      { discard: true }
    );
  });

const queueInterviewCancellationNotices = (
  facts: readonly CancelledInterviewNoticeFacts[] | undefined,
  reason: ApplicationDatabaseReason
) =>
  Effect.forEach(
    facts ?? [],
    (notice) =>
      queueInterviewNoticePair({
        facts: notice,
        reason,
        representativeTemplate:
          representativeNoticeTemplates.interviewCancelled,
        studentTemplate: studentNoticeTemplates.interviewCancelled,
      }),
    { discard: true }
  );

const queueInterviewChangedNotices = (
  facts: InterviewNoticeFacts | null,
  reason: ApplicationDatabaseReason
) =>
  facts === null
    ? Effect.void
    : queueInterviewNoticePair({
        facts,
        reason,
        representativeTemplate: representativeNoticeTemplates.interviewChanged,
        studentTemplate: studentNoticeTemplates.interviewChanged,
      });

const queueInterviewInvitationNotices = (
  facts: InterviewNoticeFacts | null,
  reason: ApplicationDatabaseReason
) =>
  facts === null
    ? Effect.void
    : queueInterviewNoticePair({
        facts,
        reason,
        representativeTemplate:
          representativeNoticeTemplates.interviewScheduled,
        studentTemplate: studentNoticeTemplates.interviewInvited,
      });

const queueInterviewRescheduleRequestNotice = (
  facts: InterviewNoticeFacts | null,
  reason: ApplicationDatabaseReason
) =>
  facts === null
    ? Effect.void
    : Effect.forEach(
        facts.representatives,
        (recipient) =>
          queueRepresentativeNotice({
            recipient,
            relatedId: facts.applicationId,
            relatedType: "application",
            template:
              representativeNoticeTemplates.interviewRescheduleRequested,
            variables: interviewNoticeVariables(facts),
          }).pipe(
            Effect.mapError((cause) => applicationDatabaseError(reason, cause))
          ),
        { discard: true }
      );

const queueInterviewApprovedNotices = (
  facts: InterviewNoticeFacts | null,
  reason: ApplicationDatabaseReason
) =>
  facts === null
    ? Effect.void
    : queueInterviewNoticePair({
        facts,
        reason,
        representativeTemplate:
          representativeNoticeTemplates.interviewRescheduleApproved,
        studentTemplate: studentNoticeTemplates.interviewRescheduleApproved,
      });

const queueInterviewAlternativeNotices = (
  facts: InterviewNoticeFacts | null,
  reason: ApplicationDatabaseReason
) =>
  facts === null
    ? Effect.void
    : queueInterviewNoticePair({
        facts,
        reason,
        representativeTemplate:
          representativeNoticeTemplates.interviewRescheduleAlternative,
        studentTemplate: studentNoticeTemplates.interviewRescheduleAlternative,
      });

const queueInterviewDeclinedNotices = (
  facts: InterviewNoticeFacts | null,
  reason: ApplicationDatabaseReason
) =>
  facts === null
    ? Effect.void
    : queueInterviewNoticePair({
        facts,
        reason,
        representativeTemplate:
          representativeNoticeTemplates.interviewRescheduleDeclined,
        studentTemplate: studentNoticeTemplates.interviewRescheduleDeclined,
      });

export const applyToPosting = Effect.fn("applications.applyToPosting")(
  function* applyToPosting(input: {
    actor: Actor;
    branchId?: string | undefined;
    consent: boolean;
    coverNote?: string | null;
    endorsementDocumentId?: string | null | undefined;
    postingId: string;
    requirementFiles?: Readonly<Record<string, string>> | undefined;
    resumeDocumentId: string;
    sharingAcknowledged?: boolean;
  }) {
    yield* authorizeApplication({
      action: "create",
      actor: input.actor,
      resource: "application",
      targetId: input.postingId,
      targetType: "application",
    });

    if (!input.consent) {
      return yield* applicationValidationError("consent_required");
    }

    if (input.sharingAcknowledged !== true) {
      return yield* applicationValidationError(
        "sharing_acknowledgment_required"
      );
    }

    if (input.resumeDocumentId.trim().length === 0) {
      return yield* applicationValidationError("resume_document_missing");
    }

    const coverNote = input.coverNote?.trim() ?? "";

    if (coverNote.length > coverNoteMaxLength) {
      return yield* applicationValidationError("cover_note_too_long");
    }

    const repository = yield* ApplicationSubmissionPort;

    return yield* inApplicationTransaction(
      "submit_application",
      Effect.gen(function* submitApplicationEffect() {
        const outcome = yield* repository.apply({
          actorId: input.actor.userId,
          branchId: input.branchId,
          consent: true,
          coverNote: coverNote.length === 0 ? null : coverNote,
          endorsementDocumentId: input.endorsementDocumentId ?? null,
          now: yield* DateTime.nowAsDate,
          postingId: input.postingId.trim(),
          requirementFiles: input.requirementFiles,
          resumeDocumentId: input.resumeDocumentId.trim(),
          sharingAcknowledged: true,
        });

        yield* recordApplicationAudits(
          outcome.auditEvents,
          "submit_application"
        );

        return outcome.application;
      })
    );
  }
);

const requireStudentAction = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(applicationForbiddenError("student_account_only"));

export const saveStudentApplicationDraft = Effect.fn(
  "applications.saveStudentApplicationDraft"
)(function* saveStudentApplicationDraft(input: ApplicationDraftInput) {
  yield* requireStudentAction(input.actor);
  yield* authorizeApplication({
    action: "create",
    actor: input.actor,
    resource: "application",
    targetId: input.postingId,
    targetType: "application",
  });

  if ((input.coverNote?.length ?? 0) > coverNoteMaxLength) {
    return yield* applicationValidationError("cover_note_too_long");
  }

  const repository = yield* ApplicationSubmissionPort;

  return yield* inApplicationTransaction(
    "save_application_draft",
    repository.saveDraft({
      actor: input.actor,
      branchId: input.branchId,
      coverNote: input.coverNote,
      endorsementDocumentId: input.endorsementDocumentId,
      postingId: input.postingId,
      requirementFiles: input.requirementFiles,
      resumeDocumentId: input.resumeDocumentId,
      step: input.step,
    })
  );
});

export const discardStudentApplicationDraft = Effect.fn(
  "applications.discardStudentApplicationDraft"
)(function* discardStudentApplicationDraft(input: {
  actor: Actor;
  postingId: string;
}) {
  yield* requireStudentAction(input.actor);
  yield* authorizeApplication({
    action: "create",
    actor: input.actor,
    resource: "application",
    targetId: input.postingId,
    targetType: "application",
  });
  const repository = yield* ApplicationSubmissionPort;

  return yield* inApplicationTransaction(
    "discard_application_draft",
    repository.discardDraft({ actor: input.actor, postingId: input.postingId })
  );
});

export const listStudentApplicationDrafts = Effect.fn(
  "applications.listStudentApplicationDrafts"
)(function* listStudentApplicationDrafts(input: { actor: Actor }) {
  yield* requireStudentAction(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetType: "application",
  });
  const repository = yield* ApplicationSubmissionPort;

  return yield* inApplicationTransaction(
    "read_application_drafts",
    repository.listStudentApplicationDrafts({ actor: input.actor })
  );
});

export const previewStudentApplication = Effect.fn(
  "applications.previewStudentApplication"
)(function* previewStudentApplication(input: ApplicationPreviewInput) {
  yield* requireStudentAction(input.actor);
  yield* authorizeApplication({
    action: "create",
    actor: input.actor,
    resource: "application",
    targetId: input.postingId,
    targetType: "application",
  });
  const repository = yield* ApplicationSubmissionPort;

  return yield* inApplicationTransaction(
    "preview_application",
    repository.previewStudentApplication({
      actor: input.actor,
      branchId: input.branchId,
      coverNote: input.coverNote,
      endorsementDocumentId: input.endorsementDocumentId,
      postingId: input.postingId,
      requirementFiles: input.requirementFiles,
      resumeDocumentId: input.resumeDocumentId,
    })
  );
});

export const withdrawApplication = Effect.fn(
  "applications.withdrawApplication"
)(function* withdrawApplication(input: {
  actor: Actor;
  applicationId: string;
  reason?: string | null;
}) {
  yield* authorizeApplication({
    action: "withdraw",
    actor: input.actor,
    resource: "application",
    targetId: input.applicationId,
    targetType: "application",
  });
  const repository = yield* ApplicationSubmissionPort;

  return yield* inApplicationTransaction(
    "withdraw_application",
    Effect.gen(function* withdrawApplicationEffect() {
      const now = yield* DateTime.nowAsDate;

      const outcome = yield* repository.withdrawApplication({
        actor: input.actor,
        applicationId: input.applicationId,
        now,
        reason: trimmedOrNull(input.reason),
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "withdraw_application"
      );
      yield* queueInterviewCancellationNotices(
        outcome.interviewNotices,
        "withdraw_application"
      );

      return outcome.application;
    })
  );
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

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );

    if (!employerReviewStatuses.includes(input.status)) {
      return yield* applicationValidationError("review_status_invalid");
    }

    const note = input.note?.trim() ?? "";

    if (note.length > reasonMaxLength) {
      return yield* applicationValidationError("reason_too_long");
    }

    if (input.status === "rejected" && note.length < reasonMinLength) {
      return yield* applicationValidationError("reason_too_short");
    }

    const repository = yield* ApplicationReviewPort;

    return yield* inApplicationTransaction(
      "save_review",
      Effect.gen(function* reviewApplicationEffect() {
        const now = yield* DateTime.nowAsDate;

        const outcome = yield* repository.reviewApplication({
          actor: input.actor,
          applicationId: input.applicationId,
          note: note.length === 0 ? null : note,
          now,
          status: input.status,
        });

        yield* recordApplicationAudits(outcome.auditEvents, "save_review");

        if (outcome.notice !== null) {
          yield* queueReviewNotice({
            applicationId: outcome.application.applicationId,
            companyName: outcome.notice.companyName,
            reason: "save_review",
            recipient: outcome.notice.recipient,
            role: outcome.notice.role,
            status: input.status,
          });
        }

        yield* queueInterviewCancellationNotices(
          outcome.interviewNotices,
          "save_review"
        );

        return outcome.application;
      })
    );
  }
);

export const bulkReviewApplications = Effect.fn(
  "applications.bulkReviewApplications"
)(function* bulkReviewApplications(input: {
  actor: Actor;
  applications?: readonly BulkReviewDecisionInput[] | undefined;
  applicationIds?: readonly string[] | undefined;
  postingId: string;
  reason?: string | null | undefined;
  status: EmployerBulkReviewStatus;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "review",
    actor: input.actor,
    resource: "application",
    targetId: input.postingId,
    targetType: "application",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );

  if (!employerBulkReviewStatuses.some((status) => status === input.status)) {
    return yield* applicationValidationError("bulk_review_status_invalid");
  }

  const items =
    input.applications ??
    (input.applicationIds ?? []).map((applicationId) => ({
      applicationId,
    }));

  if (items.length === 0) {
    return yield* applicationValidationError("bulk_review_empty");
  }

  const reason = input.reason?.trim() ?? "";

  if (reason.length > reasonMaxLength) {
    return yield* applicationValidationError("reason_too_long");
  }

  if (input.status === "rejected" && reason.length < reasonMinLength) {
    return yield* applicationValidationError("reason_too_short");
  }

  const repository = yield* ApplicationReviewPort;
  const now = yield* DateTime.nowAsDate;

  return yield* inApplicationTransaction(
    "bulk_review",
    Effect.gen(function* bulkReviewApplicationsEffect() {
      const outcome = yield* repository.bulkReviewApplications({
        actor: input.actor,
        items,
        now,
        postingId: input.postingId,
        reason: reason.length === 0 ? null : reason,
        status: input.status,
      });

      yield* recordApplicationAudits(outcome.auditEvents, "bulk_review");

      for (const notice of outcome.notices) {
        yield* queueReviewNotice({
          applicationId: notice.applicationId,
          companyName: notice.companyName,
          reason: "bulk_review",
          recipient: notice.recipient,
          role: notice.role,
          status: input.status,
        });
      }

      yield* queueInterviewCancellationNotices(
        outcome.interviewNotices,
        "bulk_review"
      );

      return {
        batchId: outcome.batchId,
        results: outcome.results,
        status: outcome.status,
      };
    })
  );
});

export const compareApplications = Effect.fn(
  "applications.compareApplications"
)(function* compareApplications(input: {
  actor: Actor;
  applicationIds: readonly string[];
  postingId: string;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "read",
    actor: input.actor,
    resource: "application",
    targetId: input.postingId,
    targetType: "application",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );

  const unique = [
    ...new Set(input.applicationIds.map((id) => id.trim())),
  ].filter((id) => id.length > 0);

  if (unique.length > 3) {
    return yield* applicationValidationError("application_compare_limit");
  }

  if (unique.length === 0) {
    return [];
  }

  const repository = yield* ApplicationReviewPort;

  return yield* inApplicationTransaction(
    "compare_applications",
    repository.compareApplications({
      actor: input.actor,
      applicationIds: unique,
      postingId: input.postingId,
    })
  );
});

export const getCompanyApplicationDocument = Effect.fn(
  "applications.getCompanyApplicationDocument"
)(function* getCompanyApplicationDocument(input: {
  actor: Actor;
  applicationId: string;
  documentId: string;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "download",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );
  const repository = yield* ApplicationReviewPort;

  return yield* inApplicationTransaction(
    "read_document",
    repository.getApplicationDocument({
      actor: input.actor,
      applicationId: input.applicationId,
      documentId: input.documentId,
    })
  );
});

export const scheduleInterview = Effect.fn("applications.scheduleInterview")(
  function* scheduleInterview(input: {
    actor: Actor;
    applicationId: string;
    durationMinutes?: number | null | undefined;
    instructions?: string | null | undefined;
    location?: string | null | undefined;
    mode: InterviewMode;
    notes?: string | null | undefined;
    phoneContact?: string | null | undefined;
    scheduledAt: string;
    title?: string | null | undefined;
    videoLink?: string | null | undefined;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "create",
      actor: input.actor,
      resource: "interview",
      targetId: input.applicationId,
      targetType: "application",
    };

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );

    const parsedScheduledAt = DateTime.make(input.scheduledAt);

    if (Option.isNone(parsedScheduledAt)) {
      return yield* applicationValidationError("interview_time_invalid");
    }

    const scheduledAt = DateTime.toDate(parsedScheduledAt.value);
    const now = yield* DateTime.nowAsDate;

    if (scheduledAt.getTime() <= now.getTime()) {
      return yield* applicationValidationError("interview_time_invalid");
    }

    const repository = yield* ApplicationReviewPort;

    return yield* inApplicationTransaction(
      "record_interview",
      Effect.gen(function* scheduleInterviewEffect() {
        const outcome = yield* repository.addInterview({
          actor: input.actor,
          interview: {
            applicationId: input.applicationId,
            durationMinutes: input.durationMinutes,
            instructions: input.instructions ?? trimmedOrNull(input.notes),
            location: input.location,
            mode: input.mode,
            notes: trimmedOrNull(input.notes),
            phoneContact: input.phoneContact,
            scheduledAt,
            title: input.title,
            videoLink: input.videoLink,
          },
          now,
        });

        yield* recordApplicationAudits(outcome.auditEvents, "record_interview");
        yield* queueInterviewInvitationNotices(
          outcome.notice,
          "record_interview"
        );

        return outcome.application;
      })
    );
  }
);

const queueOfferStudentNoticeFor = (input: {
  dedupeKey: string;
  reason: ApplicationDatabaseReason;
  target: OfferNoticeTarget | null;
  template:
    | typeof studentNoticeTemplates.offerIssued
    | typeof studentNoticeTemplates.offerReminder
    | typeof studentNoticeTemplates.offerWithdrawn
    | typeof studentNoticeTemplates.offerExtended
    | typeof studentNoticeTemplates.offerExtensionDenied;
  variables?: Record<string, string>;
}) => {
  if (input.target === null) {
    return Effect.void;
  }

  return queueStudentNotice({
    dedupeKey: input.dedupeKey,
    recipient: {
      email: input.target.recipientEmail,
      userId: input.target.recipientUserId,
    },
    relatedId: input.target.offerSlug,
    relatedType: "offer",
    template: input.template,
    variables: {
      company: input.target.companyName,
      responseDeadline: input.target.responseDeadline,
      role: input.target.role,
      ...input.variables,
    },
  }).pipe(
    Effect.mapError((cause) => applicationDatabaseError(input.reason, cause))
  );
};

const parsedOfferDeadlineFor = (input: {
  fallbackToDefault: boolean;
  now: Date;
  value?: string | null | undefined;
}) => {
  const text = input.value?.trim() ?? "";

  if (text.length === 0) {
    return input.fallbackToDefault
      ? Effect.succeed(defaultOfferResponseDeadline(input.now))
      : Effect.fail(
          applicationValidationError("offer_deadline_future_required")
        );
  }

  const parsed = DateTime.make(text);

  if (Option.isNone(parsed)) {
    return Effect.fail(
      applicationValidationError("offer_deadline_future_required")
    );
  }

  const deadline = DateTime.toDate(parsed.value);

  return offerDeadlineIsValid(deadline, input.now)
    ? Effect.succeed(deadline)
    : Effect.fail(applicationValidationError("offer_deadline_future_required"));
};

export const sendOffer = Effect.fn("applications.sendOffer")(
  function* sendOffer(input: {
    actor: Actor;
    applicationId: string;
    branchId?: string | null;
    companyPdfDocumentId?: string | null;
    responseDeadline?: string | null;
    senderNote?: string | null;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "create",
      actor: input.actor,
      resource: "offer",
      targetId: input.applicationId,
      targetType: "offer",
    };

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );

    const now = yield* DateTime.nowAsDate;

    const responseDeadline = yield* parsedOfferDeadlineFor({
      fallbackToDefault: true,
      now,
      value: input.responseDeadline,
    });

    const repository = yield* OfferManagementPort;

    return yield* inApplicationTransaction(
      "send_offer",
      Effect.gen(function* sendOfferEffect() {
        yield* expireDueOffersInTransaction({
          actorId: null,
          actorRole: "system",
          now,
          reason: "send_offer",
        });

        if (scope !== null) {
          yield* requireOfferGate({
            companyId: scope.id,
            userId: input.actor.userId,
          });
        }

        const outcome = yield* repository.sendOffer({
          actor: input.actor,
          applicationId: input.applicationId,
          branchId: input.branchId ?? null,
          companyPdfDocumentId: input.companyPdfDocumentId ?? null,
          now,
          responseDeadline,
          senderNote: input.senderNote ?? null,
        });

        yield* recordApplicationAudits(outcome.auditEvents, "send_offer");
        yield* queueOfferStudentNoticeFor({
          dedupeKey: `offer-issued:${outcome.offer.id}:${outcome.offer.versionNo}`,
          reason: "send_offer",
          target: outcome.noticeTarget,
          template: studentNoticeTemplates.offerIssued,
        });

        return {
          application: outcome.application,
          offer: outcome.offer,
          targetWarning: outcome.targetWarning,
        };
      })
    );
  }
);

export const reissueOffer = Effect.fn("applications.reissueOffer")(
  function* reissueOffer(input: {
    actor: Actor;
    branchId?: string | null;
    companyPdfDocumentId?: string | null;
    offerId: string;
    reason?: string | null;
    responseDeadline?: string | null;
    senderNote?: string | null;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "create",
      actor: input.actor,
      resource: "offer",
      targetId: input.offerId,
      targetType: "offer",
    };

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );
    const now = yield* DateTime.nowAsDate;

    const responseDeadline = yield* parsedOfferDeadlineFor({
      fallbackToDefault: true,
      now,
      value: input.responseDeadline,
    });

    const reason = input.reason?.trim() ?? "";

    if (reason.length > reasonMaxLength) {
      return yield* applicationValidationError("reason_too_long");
    }

    const repository = yield* OfferManagementPort;

    return yield* inApplicationTransaction(
      "reissue_offer",
      Effect.gen(function* reissueOfferEffect() {
        yield* expireDueOffersInTransaction({
          actorId: null,
          actorRole: "system",
          now,
          reason: "reissue_offer",
        });

        if (scope !== null) {
          yield* requireOfferGate({
            companyId: scope.id,
            userId: input.actor.userId,
          });
        }

        const outcome = yield* repository.reissueOffer({
          actor: input.actor,
          branchId: input.branchId ?? null,
          companyPdfDocumentId: input.companyPdfDocumentId ?? null,
          now,
          offerId: input.offerId,
          reason: reason.length === 0 ? null : reason,
          responseDeadline,
          senderNote: input.senderNote ?? null,
        });

        yield* recordApplicationAudits(outcome.auditEvents, "reissue_offer");
        yield* queueOfferStudentNoticeFor({
          dedupeKey: `offer-issued:${outcome.offer.id}:${outcome.offer.versionNo}`,
          reason: "reissue_offer",
          target: outcome.noticeTarget,
          template: studentNoticeTemplates.offerIssued,
        });

        return {
          application: outcome.application,
          offer: outcome.offer,
          targetWarning: outcome.targetWarning,
        };
      })
    );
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

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );
    const reason = input.reason.trim();

    if (reason.length < reasonMinLength) {
      return yield* applicationValidationError("reason_too_short");
    }

    const repository = yield* OfferManagementPort;

    const now = yield* DateTime.nowAsDate;

    yield* inApplicationTransaction(
      "withdraw_offer",
      expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "withdraw_offer",
      })
    );

    return yield* inApplicationTransaction(
      "withdraw_offer",
      Effect.gen(function* withdrawOfferEffect() {
        const outcome = yield* repository.withdrawOffer({
          actor: input.actor,
          now,
          offerId: input.offerId,
          reason: reason.slice(0, reasonMaxLength),
        });

        yield* recordApplicationAudits(outcome.auditEvents, "withdraw_offer");
        yield* queueOfferStudentNoticeFor({
          dedupeKey: `offer-withdrawn:${outcome.offer.id}`,
          reason: "withdraw_offer",
          target: outcome.noticeTarget,
          template: studentNoticeTemplates.offerWithdrawn,
          variables: { reason: reason.slice(0, reasonMaxLength) },
        });

        return { application: outcome.application, offer: outcome.offer };
      })
    );
  }
);

const notifyPlacementCompanies = Effect.fn(
  "applications.notifyPlacementCompanies"
)(function* notifyPlacementCompanies(
  slugs: readonly string[],
  winner?: { applicationId: string; workLocation: string }
) {
  const repository = yield* OfferManagementPort;
  const recipients = yield* repository.placementRecipients(slugs);
  yield* Effect.forEach(
    recipients,
    (target) => {
      const accepted = winner?.applicationId === target.applicationId;

      return queueRepresentativeNotice({
        dedupeKey: `placement-response:${target.applicationId}:${
          target.recipient.userId
        }`,
        recipient: target.recipient,
        relatedId: target.applicationId,
        relatedType: "application",
        template: accepted
          ? representativeNoticeTemplates.placementConfirmed
          : representativeNoticeTemplates.unavailable,
        variables: accepted
          ? {
              student: target.student,
              role: target.role,
              location: winner.workLocation,
            }
          : {},
      }).pipe(
        Effect.mapError((cause) =>
          applicationDatabaseError("answer_offer", cause)
        )
      );
    },
    { discard: true }
  );
});

export const closeRecruitmentForPlacement = Effect.fn(
  "applications.closeRecruitmentForPlacement"
)(function* closeRecruitmentForPlacement(input: {
  studentId: bigint;
  now: Date;
}) {
  const repository = yield* OfferManagementPort;
  const closed = yield* repository.closeRecruitment(input);
  yield* notifyPlacementCompanies(closed.closedApplicationSlugs);
  yield* recordApplicationAudits(closed.auditEvents, "answer_offer");
  yield* queueInterviewCancellationNotices(
    closed.interviewNotices,
    "answer_offer"
  );

  return {
    closedApplicationSlugs: closed.closedApplicationSlugs,
    withdrawnOfferSlugs: closed.withdrawnOfferSlugs,
    closedApplicationCount: closed.closedApplicationSlugs.length,
    withdrawnOfferCount: closed.withdrawnOfferSlugs.length,
  };
});

export const respondToOffer = Effect.fn("applications.respondToOffer")(
  function* respondToOffer(input: {
    acknowledged?: boolean;
    actor: Actor;
    alternateBranchAcknowledged?: boolean;
    offerId: string;
    reason?: string | null;
    response: "accept" | "decline";
  }) {
    yield* authorizeApplication({
      action: "respond",
      actor: input.actor,
      resource: "offer",
      targetId: input.offerId,
      targetType: "offer",
    });

    if (input.response === "accept" && input.acknowledged !== true) {
      return yield* applicationValidationError(
        "offer_acceptance_acknowledgment_required"
      );
    }

    const reason = input.reason?.trim() ?? "";

    if (reason.length > reasonMaxLength) {
      return yield* applicationValidationError("reason_too_long");
    }

    const repository = yield* OfferManagementPort;

    const now = yield* DateTime.nowAsDate;

    yield* inApplicationTransaction(
      "answer_offer",
      expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "answer_offer",
      })
    );

    return yield* inApplicationTransaction(
      "answer_offer",
      Effect.gen(function* respondToOfferEffect() {
        if (input.response === "accept") {
          const gateFacts = yield* repository.getOfferGateFacts({
            offerId: input.offerId,
          });

          if (gateFacts !== null) {
            yield* requireOfferGate({
              companyId: gateFacts.companySlug,
              userId: gateFacts.offeredById,
            });
          }
        }

        const outcome = yield* repository.respondOffer({
          acknowledged: input.acknowledged === true,
          actor: input.actor,
          alternateBranchAcknowledged:
            input.alternateBranchAcknowledged === true,
          now,
          offerId: input.offerId,
          reason: reason.length === 0 ? null : reason,
          response: input.response,
        });

        if (outcome.placement !== null) {
          const { placement } = outcome;
          yield* createInternalPlacement(placement).pipe(
            Effect.flatMap((count) =>
              recordBranchConfirmation({ ...placement, count })
            ),
            Effect.mapError((cause) =>
              applicationDatabaseError("answer_offer", cause)
            )
          );
        }

        if (outcome.confirmation && outcome.noticeTarget) {
          const target = outcome.noticeTarget;
          const { confirmation } = outcome;
          yield* notifyPlacementCompanies(
            [
              confirmation.applicationId,
              ...confirmation.affectedApplications.map((row) => row.slug),
            ],
            confirmation
          );
          yield* queueStudentNotice({
            dedupeKey: `placement:${outcome.confirmation.placementId}`,
            recipient: {
              email: target.recipientEmail,
              userId: target.recipientUserId,
            },
            relatedId: outcome.confirmation.placementId,
            relatedType: "placement",
            template: studentNoticeTemplates.placementConfirmed,
            variables: { company: target.companyName },
          }).pipe(
            Effect.mapError((cause) =>
              applicationDatabaseError("answer_offer", cause)
            )
          );
        }

        yield* recordApplicationAudits(outcome.auditEvents, "answer_offer");
        yield* queueInterviewCancellationNotices(
          outcome.interviewNotices,
          "answer_offer"
        );

        return {
          application: outcome.application,
          confirmation: outcome.confirmation,
          offer: outcome.offer,
        };
      })
    );
  }
);

export const getApplicationOfferContext = Effect.fn(
  "applications.getApplicationOfferContext"
)(function* getApplicationOfferContext(input: {
  actor: Actor;
  applicationId: string;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "read",
    actor: input.actor,
    resource: "offer",
    targetId: input.applicationId,
    targetType: "application",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );
  const repository = yield* OfferManagementPort;

  return yield* inApplicationTransaction(
    "read_offer_context",
    Effect.gen(function* getApplicationOfferContextEffect() {
      const now = yield* DateTime.nowAsDate;

      yield* expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "read_offer_context",
      });

      return yield* repository.getApplicationOfferContext({
        actor: input.actor,
        applicationId: input.applicationId,
        now,
      });
    })
  );
});

export const getOfferCompanyPdf = Effect.fn("applications.getOfferCompanyPdf")(
  function* getOfferCompanyPdf(input: { actor: Actor; offerId: string }) {
    yield* authorizeApplication({
      action: "read",
      actor: input.actor,
      resource: "offer",
      targetId: input.offerId,
      targetType: "offer",
    });
    const repository = yield* OfferManagementPort;

    return yield* repository.getOfferCompanyPdf({
      actor: input.actor,
      offerId: input.offerId,
    });
  }
);

const conversationFailure = (cause: unknown) =>
  applicationDatabaseError("request_offer_extension", cause);

export const requestOfferExtension = Effect.fn(
  "applications.requestOfferExtension"
)(function* requestOfferExtension(input: {
  actor: Actor;
  offerId: string;
  reason?: string | null;
  requestedUntil: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "respond",
    actor: input.actor,
    resource: "offer",
    targetId: input.offerId,
    targetType: "offer",
  });
  const parsed = DateTime.make(input.requestedUntil);

  if (Option.isNone(parsed)) {
    return yield* applicationValidationError(
      "offer_extension_deadline_invalid"
    );
  }

  const reason = input.reason?.trim() ?? "";

  if (reason.length > reasonMaxLength) {
    return yield* applicationValidationError("reason_too_long");
  }

  const repository = yield* OfferManagementPort;

  const now = yield* DateTime.nowAsDate;

  yield* inApplicationTransaction(
    "request_offer_extension",
    expireDueOffersInTransaction({
      actorId: null,
      actorRole: "system",
      now,
      reason: "request_offer_extension",
    })
  );

  return yield* inApplicationTransaction(
    "request_offer_extension",
    Effect.gen(function* requestOfferExtensionEffect() {
      const outcome = yield* repository.requestOfferExtension({
        actor: input.actor,
        now,
        offerId: input.offerId,
        reason: reason.length === 0 ? null : reason,
        requestedUntil: DateTime.toDate(parsed.value),
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "request_offer_extension"
      );

      const started = yield* startOrResumeInboxThread({
        actor: input.actor,
        now,
        subjectSlug: outcome.application.applicationId,
        subjectType: "internship_application",
      }).pipe(Effect.mapError(conversationFailure));

      if (started.kind === "unavailable") {
        return yield* conversationFailure(started.reason);
      }

      const body =
        reason.length === 0
          ? `I request an extension for this internship offer until ${outcome.request.requestedUntil}.`
          : `I request an extension for this internship offer until ${outcome.request.requestedUntil}. Reason: ${reason}`;

      yield* sendInboxMessage({
        actor: input.actor,
        attachments: [],
        body,
        nonce: outcome.request.id,
        now,
        threadSlug: started.slug,
      }).pipe(Effect.mapError(conversationFailure));

      return {
        application: outcome.application,
        offer: outcome.offer,
        request: outcome.request,
      };
    })
  );
});

export const decideOfferExtension = Effect.fn(
  "applications.decideOfferExtension"
)(function* decideOfferExtension(input: {
  actor: Actor;
  approvedDeadline?: string | null;
  decision: "approve" | "deny";
  reason?: string | null;
  requestId: string;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "create",
    actor: input.actor,
    resource: "offer",
    targetId: input.requestId,
    targetType: "offer",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );
  const approvedText = input.approvedDeadline?.trim() ?? "";
  let approvedDeadline: Date | null = null;

  if (input.decision === "approve" && approvedText.length > 0) {
    const parsed = DateTime.make(approvedText);

    if (Option.isNone(parsed)) {
      return yield* applicationValidationError(
        "offer_extension_deadline_invalid"
      );
    }

    approvedDeadline = DateTime.toDate(parsed.value);
  }

  const reason = input.reason?.trim() ?? "";

  if (reason.length > reasonMaxLength) {
    return yield* applicationValidationError("reason_too_long");
  }

  const repository = yield* OfferManagementPort;

  const now = yield* DateTime.nowAsDate;

  yield* inApplicationTransaction(
    "decide_offer_extension",
    expireDueOffersInTransaction({
      actorId: null,
      actorRole: "system",
      now,
      reason: "decide_offer_extension",
    })
  );

  return yield* inApplicationTransaction(
    "decide_offer_extension",
    Effect.gen(function* decideOfferExtensionEffect() {
      const outcome = yield* repository.decideOfferExtension({
        actor: input.actor,
        approvedDeadline,
        decision: input.decision,
        now,
        reason: reason.length === 0 ? null : reason,
        requestId: input.requestId,
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "decide_offer_extension"
      );
      yield* queueOfferStudentNoticeFor({
        dedupeKey: `offer-extension:${outcome.request.id}:${input.decision}`,
        reason: "decide_offer_extension",
        target: outcome.noticeTarget,
        template:
          input.decision === "approve"
            ? studentNoticeTemplates.offerExtended
            : studentNoticeTemplates.offerExtensionDenied,
      });

      return {
        application: outcome.application,
        offer: outcome.offer,
        request: outcome.request,
      };
    })
  );
});

export const runOfferDeadlineJobs = Effect.fn(
  "applications.runOfferDeadlineJobs"
)(function* runOfferDeadlineJobs(input?: { now?: Date }) {
  const now = input?.now ?? (yield* DateTime.nowAsDate);
  const repository = yield* OfferManagementPort;

  const expired = yield* inApplicationTransaction(
    "expire_offers",
    expireDueOffersInTransaction({
      actorId: null,
      actorRole: "system",
      now,
      reason: "run_offer_deadline_jobs",
    })
  );

  const jobs = yield* inApplicationTransaction(
    "offer_reminders",
    repository.listDueOfferReminderJobs({ now })
  );

  let reminders = 0;

  for (const job of jobs) {
    const processed = yield* inApplicationTransaction(
      "offer_reminders",
      Effect.gen(function* processOfferReminderEffect() {
        const outcome = yield* repository.processOfferReminderJob({
          jobId: job.id,
          now,
        });

        if (outcome === null) {
          return false;
        }

        yield* queueOfferStudentNoticeFor({
          dedupeKey: `offer-reminder-notice:${outcome.offerSlug}:${outcome.deadline}:${outcome.kind}`,
          reason: "offer_reminders",
          target: {
            applicationSlug: outcome.applicationSlug,
            companyName: outcome.companyName,
            offerSlug: outcome.offerSlug,
            recipientEmail: outcome.recipientEmail,
            recipientUserId: outcome.recipientUserId,
            responseDeadline: outcome.deadline,
            role: outcome.role,
          },
          template: studentNoticeTemplates.offerReminder,
        });

        return true;
      })
    );

    if (processed) {
      reminders += 1;
    }
  }

  return { expired: expired.length, reminders };
});

export const expireOffers = Effect.fn("applications.expireOffers")(
  function* expireOffers(input: { actor: Actor; now?: string | null }) {
    if (input.actor.role !== "admin") {
      return yield* applicationForbiddenError("admin_sweep_only");
    }

    const now =
      input.now === null || input.now === undefined || input.now.length === 0
        ? DateTime.make(yield* DateTime.nowAsDate)
        : DateTime.make(input.now);

    if (Option.isNone(now)) {
      return yield* applicationValidationError("cutoff_time_invalid");
    }

    const cutoff = DateTime.toDate(now.value);

    const expired = yield* inApplicationTransaction(
      "expire_offers",
      expireDueOffersInTransaction({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        now: cutoff,
        reason: "expire_offers",
      })
    );

    const expiredRecords = expired ?? [];

    const offers = expiredRecords.map((record) => ({
      applicationId: record.applicationId,
      applicationStatus: record.applicationStatus,
      offerId: record.offerId,
      responseDeadline: record.responseDeadline,
    }));

    return { expired: offers.length, now: cutoff.toISOString(), offers };
  }
);

export const listApplications = Effect.fn("applications.listApplications")(
  function* listApplications(input: {
    actor: Actor;
    branchId?: string | undefined;
    outcome?: ApplicationOutcome | undefined;
    postingId?: string | undefined;
    read?: "read" | "unread" | undefined;
    search: string;
    status?: ApplicationStatus | undefined;
  }) {
    yield* authorizeApplication({
      action: "read",
      actor: input.actor,
      resource: "application",
      targetType: "application",
    });
    const repository = yield* ApplicationReviewPort;

    const query: Parameters<typeof repository.listApplications>[0] = {
      actor: input.actor,
      search: input.search.trim(),
    };

    if (input.status !== undefined) {
      query.status = input.status;
    }

    if (input.outcome !== undefined) {
      query.outcome = input.outcome;
    }

    if (input.postingId !== undefined && input.postingId.trim().length > 0) {
      query.postingId = input.postingId.trim();
    }

    if (input.branchId !== undefined && input.branchId.trim().length > 0) {
      query.branchId = input.branchId.trim();
    }

    if (input.read !== undefined) {
      query.read = input.read;
    }

    return yield* repository.listApplications(query);
  }
);

export const getApplication = Effect.fn("applications.getApplication")(
  function* getApplication(input: { actor: Actor; applicationId: string }) {
    const scope = companyScope(input.actor);

    const authorization = {
      action: "read" as const,
      actor: input.actor,
      resource: "application" as const,
      targetId: input.applicationId,
      targetType: "application",
    };

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );
    const repository = yield* ApplicationReviewPort;

    const application = yield* repository.getApplication({
      actor: input.actor,
      applicationId: input.applicationId,
    });

    if (!application) {
      return yield* applicationNotFoundError("application");
    }

    return application;
  }
);

const requireStudentAccount = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(applicationForbiddenError("student_account_only"));

export const listStudentApplications = Effect.fn(
  "applications.listStudentApplications"
)(function* listStudentApplications(input: { actor: Actor }) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetType: "application",
  });
  const repository = yield* StudentApplicationPort;

  return yield* inApplicationTransaction(
    "read_your_applications",
    Effect.gen(function* listStudentApplicationsEffect() {
      const now = yield* DateTime.nowAsDate;

      yield* expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "read_your_applications",
      });

      return yield* repository.listStudentApplications({ actor: input.actor });
    })
  );
});

export const getStudentApplicationsPage = Effect.fn(
  "applications.getStudentApplicationsPage"
)(function* getStudentApplicationsPage(input: {
  actor: Actor;
  page: number;
  size: number;
  tab: StudentApplicationTab;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetType: "application",
  });
  const applicationPort = yield* StudentApplicationPort;
  const submissionPort = yield* ApplicationSubmissionPort;
  const { tab } = input;

  return yield* inApplicationTransaction(
    "read_your_applications",
    Effect.gen(function* getStudentApplicationsPageEffect() {
      const now = yield* DateTime.nowAsDate;

      yield* expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "read_your_applications",
      });

      const applicationPage =
        yield* applicationPort.listStudentApplicationsPage({
          actor: input.actor,
          page: input.page,
          size: input.size,
          tab,
        });

      if (tab === "drafts") {
        const draftsPage =
          yield* submissionPort.listStudentApplicationDraftsPage({
            actor: input.actor,
            page: input.page,
            size: input.size,
          });

        return {
          counts: {
            ...applicationPage.counts,
            drafts: draftsPage.total,
          },
          drafts: draftsPage.items,
          items: [],
          page: draftsPage.page,
          pageCount: draftsPage.pageCount,
          size: draftsPage.size,
          tab,
          total: draftsPage.total,
        } satisfies StudentApplicationsPage;
      }

      const draftsCount = yield* submissionPort.countStudentApplicationDrafts({
        actor: input.actor,
      });

      return {
        counts: {
          ...applicationPage.counts,
          drafts: draftsCount,
        },
        drafts: [],
        items: applicationPage.items,
        page: applicationPage.page,
        pageCount: applicationPage.pageCount,
        size: applicationPage.size,
        tab,
        total: applicationPage.total,
      } satisfies StudentApplicationsPage;
    })
  );
});

export const getStudentPublicKey = Effect.fn(
  "applications.getStudentPublicKey"
)(function* getStudentPublicKey(input: { actor: Actor }) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetType: "application",
  });
  const repository = yield* StudentApplicationPort;

  return yield* repository.getStudentPublicKey({ actor: input.actor });
});

export const getStudentApplicationDetail = Effect.fn(
  "applications.getStudentApplicationDetail"
)(function* getStudentApplicationDetail(input: {
  actor: Actor;
  applicationId: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "application",
    targetId: input.applicationId,
    targetType: "application",
  });
  const repository = yield* StudentApplicationPort;

  return yield* inApplicationTransaction(
    "read_application",
    Effect.gen(function* getStudentApplicationDetailEffect() {
      const now = yield* DateTime.nowAsDate;

      yield* expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "read_application",
      });

      return yield* repository.getStudentApplicationDetail({
        actor: input.actor,
        applicationId: input.applicationId,
      });
    })
  );
});

export const getStudentApplyContext = Effect.fn(
  "applications.getStudentApplyContext"
)(function* getStudentApplyContext(input: { actor: Actor; postingId: string }) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "create",
    actor: input.actor,
    resource: "application",
    targetId: input.postingId,
    targetType: "application",
  });
  const repository = yield* ApplicationSubmissionPort;

  return yield* repository.getStudentApplyContext({
    actor: input.actor,
    postingId: input.postingId,
  });
});

export const listStudentDocuments = Effect.fn(
  "applications.listStudentDocuments"
)(function* listStudentDocuments(input: { actor: Actor }) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "document",
    targetType: "document",
  });
  const repository = yield* StudentDocumentPort;

  return yield* repository.listStudentDocuments({ actor: input.actor });
});

export const confirmInterviewAttendance = Effect.fn(
  "applications.confirmInterviewAttendance"
)(function* confirmInterviewAttendance(input: {
  actor: Actor;
  applicationId: string;
  interviewId?: string | null | undefined;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "interview",
    targetId: input.applicationId,
    targetType: "application",
  });
  const repository = yield* StudentApplicationPort;

  return yield* inApplicationTransaction(
    "confirm_interview",
    Effect.gen(function* confirmInterviewEffect() {
      const outcome = yield* repository.confirmInterview({
        actor: input.actor,
        applicationId: input.applicationId,
        interviewId: input.interviewId,
        now: yield* DateTime.nowAsDate,
      });

      yield* recordApplicationAudits(outcome.auditEvents, "confirm_interview");

      return outcome.application;
    })
  );
});

export const requestInterviewReschedule = Effect.fn(
  "applications.requestInterviewReschedule"
)(function* requestInterviewReschedule(input: {
  actor: Actor;
  applicationId: string;
  interviewId?: string | null | undefined;
  proposedDurationMinutes?: number | null | undefined;
  proposedStartsAt?: string | null | undefined;
  reason: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "interview",
    targetId: input.applicationId,
    targetType: "application",
  });
  const reason = input.reason.trim();

  if (reason.length < reasonMinLength) {
    return yield* applicationValidationError("reason_too_short");
  }

  if (reason.length > reasonMaxLength) {
    return yield* applicationValidationError("reason_too_long");
  }

  const proposedStartsAt =
    input.proposedStartsAt === undefined ||
    input.proposedStartsAt === null ||
    input.proposedStartsAt.trim().length === 0
      ? null
      : DateTime.make(input.proposedStartsAt);

  if (proposedStartsAt !== null && Option.isNone(proposedStartsAt)) {
    return yield* applicationValidationError(
      "interview_alternative_time_invalid"
    );
  }

  const repository = yield* StudentApplicationPort;

  return yield* inApplicationTransaction(
    "request_interview_time",
    Effect.gen(function* requestInterviewRescheduleEffect() {
      const now = yield* DateTime.nowAsDate;

      const outcome = yield* repository.requestInterviewReschedule({
        actor: input.actor,
        applicationId: input.applicationId,
        interviewId: input.interviewId,
        now,
        proposedDurationMinutes: input.proposedDurationMinutes,
        proposedStartsAt:
          proposedStartsAt === null
            ? null
            : DateTime.toDate(proposedStartsAt.value),
        reason,
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "request_interview_time"
      );
      yield* queueInterviewRescheduleRequestNotice(
        outcome.notice,
        "request_interview_time"
      );

      return outcome.application;
    })
  );
});

export const changeInterview = Effect.fn("applications.changeInterview")(
  function* changeInterview(input: {
    actor: Actor;
    durationMinutes?: number | null | undefined;
    instructions?: string | null | undefined;
    interviewId: string;
    location?: string | null | undefined;
    mode?: InterviewMode | undefined;
    phoneContact?: string | null | undefined;
    reason: string;
    scheduledAt?: string | null | undefined;
    title?: string | null | undefined;
    videoLink?: string | null | undefined;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "create",
      actor: input.actor,
      resource: "interview",
      targetId: input.interviewId,
      targetType: "application",
    };

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );

    const scheduledAt =
      input.scheduledAt === undefined ||
      input.scheduledAt === null ||
      input.scheduledAt.trim().length === 0
        ? null
        : DateTime.make(input.scheduledAt);

    if (scheduledAt !== null && Option.isNone(scheduledAt)) {
      return yield* applicationValidationError("interview_time_invalid");
    }

    const repository = yield* ApplicationReviewPort;
    const now = yield* DateTime.nowAsDate;

    return yield* inApplicationTransaction(
      "change_interview",
      Effect.gen(function* changeInterviewEffect() {
        const outcome = yield* repository.changeInterview({
          actor: input.actor,
          durationMinutes: input.durationMinutes,
          instructions: input.instructions,
          interviewId: input.interviewId,
          location: input.location,
          mode: input.mode,
          now,
          phoneContact: input.phoneContact,
          reason: input.reason,
          scheduledAt:
            scheduledAt === null
              ? undefined
              : DateTime.toDate(scheduledAt.value),
          title: input.title,
          videoLink: input.videoLink,
        });

        yield* recordApplicationAudits(outcome.auditEvents, "change_interview");
        yield* queueInterviewChangedNotices(outcome.notice, "change_interview");

        return {
          ...outcome.application,
          previousInterview: outcome.previousInterview,
        };
      })
    );
  }
);

export const approveInterviewReschedule = Effect.fn(
  "applications.approveInterviewReschedule"
)(function* approveInterviewReschedule(input: {
  actor: Actor;
  durationMinutes?: number | null | undefined;
  reason?: string | null | undefined;
  requestId: string;
  scheduledAt?: string | null | undefined;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "create",
    actor: input.actor,
    resource: "interview",
    targetId: input.requestId,
    targetType: "application",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );

  const scheduledAt =
    input.scheduledAt === undefined ||
    input.scheduledAt === null ||
    input.scheduledAt.trim().length === 0
      ? null
      : DateTime.make(input.scheduledAt);

  if (scheduledAt !== null && Option.isNone(scheduledAt)) {
    return yield* applicationValidationError("interview_time_invalid");
  }

  const repository = yield* ApplicationReviewPort;
  const now = yield* DateTime.nowAsDate;

  return yield* inApplicationTransaction(
    "decide_interview_reschedule",
    Effect.gen(function* approveRescheduleEffect() {
      const outcome = yield* repository.decideInterviewReschedule({
        actor: input.actor,
        decision: "approve",
        decisionReason: input.reason,
        durationMinutes: input.durationMinutes,
        now,
        requestId: input.requestId,
        scheduledAt:
          scheduledAt === null ? undefined : DateTime.toDate(scheduledAt.value),
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "decide_interview_reschedule"
      );
      yield* queueInterviewApprovedNotices(
        outcome.notice,
        "decide_interview_reschedule"
      );

      return outcome.application;
    })
  );
});

export const proposeInterviewAlternative = Effect.fn(
  "applications.proposeInterviewAlternative"
)(function* proposeInterviewAlternative(input: {
  actor: Actor;
  durationMinutes?: number | null | undefined;
  reason?: string | null | undefined;
  requestId: string;
  scheduledAt: string;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "create",
    actor: input.actor,
    resource: "interview",
    targetId: input.requestId,
    targetType: "application",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );
  const parsed = DateTime.make(input.scheduledAt);

  if (Option.isNone(parsed)) {
    return yield* applicationValidationError(
      "interview_alternative_time_invalid"
    );
  }

  const repository = yield* ApplicationReviewPort;
  const now = yield* DateTime.nowAsDate;

  return yield* inApplicationTransaction(
    "decide_interview_reschedule",
    Effect.gen(function* proposeAlternativeEffect() {
      const outcome = yield* repository.decideInterviewReschedule({
        actor: input.actor,
        decision: "alternative",
        decisionReason: input.reason,
        durationMinutes: input.durationMinutes,
        now,
        requestId: input.requestId,
        scheduledAt: DateTime.toDate(parsed.value),
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "decide_interview_reschedule"
      );
      yield* queueInterviewAlternativeNotices(
        outcome.notice,
        "decide_interview_reschedule"
      );

      return outcome.application;
    })
  );
});

export const declineInterviewReschedule = Effect.fn(
  "applications.declineInterviewReschedule"
)(function* declineInterviewReschedule(input: {
  actor: Actor;
  reason: string;
  requestId: string;
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "create",
    actor: input.actor,
    resource: "interview",
    targetId: input.requestId,
    targetType: "application",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );
  const reason = input.reason.trim();

  if (reason.length < reasonMinLength) {
    return yield* applicationValidationError("reason_too_short");
  }

  if (reason.length > reasonMaxLength) {
    return yield* applicationValidationError("reason_too_long");
  }

  const repository = yield* ApplicationReviewPort;
  const now = yield* DateTime.nowAsDate;

  return yield* inApplicationTransaction(
    "decide_interview_reschedule",
    Effect.gen(function* declineRescheduleEffect() {
      const outcome = yield* repository.decideInterviewReschedule({
        actor: input.actor,
        decision: "decline",
        decisionReason: reason,
        now,
        requestId: input.requestId,
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "decide_interview_reschedule"
      );
      yield* queueInterviewDeclinedNotices(
        outcome.notice,
        "decide_interview_reschedule"
      );

      return outcome.application;
    })
  );
});

export const recordInterviewAttendance = Effect.fn(
  "applications.recordInterviewAttendance"
)(function* recordInterviewAttendance(input: {
  actor: Actor;
  interviewId: string;
  note?: string | null | undefined;
  outcome: "completed" | "absent";
}) {
  const scope = companyScope(input.actor);

  const authorization: AuthorizeInput = {
    action: "create",
    actor: input.actor,
    resource: "interview",
    targetId: input.interviewId,
    targetType: "application",
  };

  yield* authorizeApplication(
    scope === null ? authorization : { ...authorization, scope }
  );
  const repository = yield* ApplicationReviewPort;
  const now = yield* DateTime.nowAsDate;

  return yield* inApplicationTransaction(
    "record_interview_attendance",
    Effect.gen(function* recordAttendanceEffect() {
      const outcome = yield* repository.recordInterviewAttendance({
        actor: input.actor,
        interviewId: input.interviewId,
        note: input.note,
        now,
        outcome: input.outcome,
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "record_interview_attendance"
      );

      return outcome.application;
    })
  );
});

export const cancelInterview = Effect.fn("applications.cancelInterview")(
  function* cancelInterview(input: {
    actor: Actor;
    interviewId: string;
    reason: string;
  }) {
    const scope = companyScope(input.actor);

    const authorization: AuthorizeInput = {
      action: "create",
      actor: input.actor,
      resource: "interview",
      targetId: input.interviewId,
      targetType: "application",
    };

    yield* authorizeApplication(
      scope === null ? authorization : { ...authorization, scope }
    );
    const reason = input.reason.trim();

    if (reason.length < reasonMinLength) {
      return yield* applicationValidationError("reason_too_short");
    }

    const repository = yield* ApplicationReviewPort;
    const now = yield* DateTime.nowAsDate;

    return yield* inApplicationTransaction(
      "cancel_interview",
      Effect.gen(function* cancelInterviewEffect() {
        const outcome = yield* repository.cancelInterview({
          actor: input.actor,
          interviewId: input.interviewId,
          now,
          reason,
        });

        yield* recordApplicationAudits(outcome.auditEvents, "cancel_interview");

        if (outcome.notice !== null) {
          yield* queueInterviewNoticePair({
            facts: outcome.notice,
            reason: "cancel_interview",
            representativeTemplate:
              representativeNoticeTemplates.interviewCancelled,
            studentTemplate: studentNoticeTemplates.interviewCancelled,
          });
        }

        return outcome.application;
      })
    );
  }
);

export const respondInterviewAlternative = Effect.fn(
  "applications.respondInterviewAlternative"
)(function* respondInterviewAlternative(input: {
  actor: Actor;
  decisionReason?: string | null | undefined;
  requestId: string;
  response: "accept" | "decline";
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "interview",
    targetId: input.requestId,
    targetType: "application",
  });
  const repository = yield* StudentApplicationPort;

  return yield* inApplicationTransaction(
    "decide_interview_reschedule",
    Effect.gen(function* respondAlternativeEffect() {
      const outcome = yield* repository.respondInterviewAlternative({
        actor: input.actor,
        decisionReason: input.decisionReason,
        now: yield* DateTime.nowAsDate,
        requestId: input.requestId,
        response: input.response,
      });

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "decide_interview_reschedule"
      );
      yield* input.response === "accept"
        ? queueInterviewChangedNotices(
            outcome.notice,
            "decide_interview_reschedule"
          )
        : queueInterviewDeclinedNotices(
            outcome.notice,
            "decide_interview_reschedule"
          );

      return outcome.application;
    })
  );
});

export const listStudentOffers = Effect.fn("applications.listStudentOffers")(
  function* listStudentOffers(input: { actor: Actor }) {
    yield* requireStudentAccount(input.actor);
    yield* authorizeApplication({
      action: "read",
      actor: input.actor,
      resource: "offer",
      targetType: "offer",
    });
    const repository = yield* StudentOfferPort;

    return yield* inApplicationTransaction(
      "read_your_offers",
      Effect.gen(function* listStudentOffersEffect() {
        const now = yield* DateTime.nowAsDate;

        yield* expireDueOffersInTransaction({
          actorId: null,
          actorRole: "system",
          now,
          reason: "read_your_offers",
        });

        return yield* repository.listStudentOffers({
          actor: input.actor,
        });
      })
    );
  }
);

export const getStudentOfferDetail = Effect.fn(
  "applications.getStudentOfferDetail"
)(function* getStudentOfferDetail(input: { actor: Actor; offerId: string }) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "offer",
    targetId: input.offerId,
    targetType: "offer",
  });
  const repository = yield* StudentOfferPort;
  const offerRepository = yield* OfferManagementPort;

  return yield* inApplicationTransaction(
    "read_offer",
    Effect.gen(function* getStudentOfferDetailEffect() {
      const now = yield* DateTime.nowAsDate;

      yield* expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "read_offer",
      });

      const detail = yield* repository.getStudentOfferDetail({
        actor: input.actor,
        now,
        offerId: input.offerId,
      });

      const gateFacts = yield* offerRepository.getOfferGateFacts({
        offerId: input.offerId,
      });

      if (gateFacts === null) {
        return detail;
      }

      const gateReason = yield* checkRecruitmentGate({
        companyId: gateFacts.companySlug,
        userId: gateFacts.offeredById,
      }).pipe(
        Effect.match({
          onFailure: (cause) =>
            cause._tag === "VerificationForbiddenError"
              ? gateConflictReasonFor(cause.reason)
              : null,
          onSuccess: () => null,
        })
      );

      if (gateReason === null) {
        return detail;
      }

      const blockedReasons = detail.preview.blockedReasons.includes(gateReason)
        ? detail.preview.blockedReasons
        : [...detail.preview.blockedReasons, gateReason];

      return {
        ...detail,
        preview: {
          ...detail.preview,
          blockedReasons,
          canAccept: false,
        },
      };
    })
  );
});

export const compareStudentOffers = Effect.fn(
  "applications.compareStudentOffers"
)(function* compareStudentOffers(input: { actor: Actor; offerIds: string[] }) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "read",
    actor: input.actor,
    resource: "offer",
    targetType: "offer",
  });

  if (input.offerIds.length > 3) {
    return yield* applicationValidationError("offer_compare_limit");
  }

  const repository = yield* StudentOfferPort;

  return yield* inApplicationTransaction(
    "compare_offers",
    Effect.gen(function* compareStudentOffersEffect() {
      const now = yield* DateTime.nowAsDate;

      yield* expireDueOffersInTransaction({
        actorId: null,
        actorRole: "system",
        now,
        reason: "compare_offers",
      });

      return yield* repository.compareStudentOffers({
        actor: input.actor,
        offerIds: input.offerIds,
      });
    })
  );
});

export const getStudentApplicationDocument = Effect.fn(
  "applications.getStudentApplicationDocument"
)(function* getStudentApplicationDocument(input: {
  actor: Actor;
  applicationId: string;
  documentId: string;
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
    action: "download",
    actor: input.actor,
    resource: "document",
    targetId: input.documentId,
    targetType: "document",
  });
  const repository = yield* StudentDocumentPort;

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
  type: "endorsement_letter" | "other" | "resume";
}) {
  yield* requireStudentAccount(input.actor);
  yield* authorizeApplication({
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
    return yield* applicationValidationError("upload_file_name_missing");
  }

  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return yield* applicationValidationError("upload_file_empty");
  }

  const maxBytes =
    input.type === "resume" ? resumeMaxBytes : endorsementMaxBytes;

  if (input.sizeBytes > maxBytes) {
    return yield* applicationValidationError(
      input.type === "resume" ? "resume_too_large" : "endorsement_too_large"
    );
  }

  const repository = yield* StudentDocumentPort;

  return yield* inApplicationTransaction(
    "record_uploaded_file",
    Effect.gen(function* recordStudentDocumentUploadEffect() {
      const outcome = yield* repository.recordStudentDocumentUpload(input);

      yield* recordApplicationAudits(
        outcome.auditEvents,
        "record_uploaded_file"
      );

      return { documentId: outcome.documentId, scanStatus: outcome.scanStatus };
    })
  );
});

export const applyPostingTakedown = Effect.fn(
  "applications.applyPostingTakedown"
)(function* applyPostingTakedown(input: {
  actorId: string;
  actorRole: string;
  now: Date;
  postingId: string;
}) {
  const repository = yield* PostingTakedownPort;

  return yield* inApplicationTransaction(
    "posting_takedown",
    Effect.gen(function* applyPostingTakedownTransaction() {
      const outcome = yield* repository.applyPostingTakedown(input);

      yield* recordApplicationAudits(outcome.auditEvents, "posting_takedown");

      for (const recipient of outcome.studentRecipients) {
        yield* queueStudentNotice({
          recipient,
          relatedId: outcome.postingSlug,
          relatedType: "posting",
          template: studentNoticeTemplates.postingTakenDown,
          variables: {},
        }).pipe(
          Effect.mapError((cause) =>
            applicationDatabaseError("posting_takedown", cause)
          )
        );
      }

      for (const cancelled of outcome.cancelledInterviews) {
        yield* queueStudentNotice({
          recipient: cancelled.student,
          relatedId: cancelled.applicationSlug,
          relatedType: "application",
          template: studentNoticeTemplates.interviewCancelled,
          variables: {
            company: cancelled.companyName,
            role: cancelled.role,
          },
        }).pipe(
          Effect.mapError((cause) =>
            applicationDatabaseError("posting_takedown", cause)
          )
        );

        for (const recipient of cancelled.representativeRecipients) {
          yield* queueRepresentativeNotice({
            recipient,
            relatedId: cancelled.applicationSlug,
            relatedType: "application",
            template: representativeNoticeTemplates.interviewCancelled,
            variables: { role: cancelled.role },
          }).pipe(
            Effect.mapError((cause) =>
              applicationDatabaseError("posting_takedown", cause)
            )
          );
        }
      }

      return {
        cancelledInterviews: outcome.cancelledInterviews.length,
        notifiedStudents: outcome.studentRecipients.length,
        remindersCancelled: outcome.remindersCancelled,
      };
    })
  );
});
