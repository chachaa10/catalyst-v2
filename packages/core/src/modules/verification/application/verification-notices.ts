import { createHash } from "node:crypto";

import {
  adminNoticeTemplates,
  queueAdminNotice,
  queueRepresentativeNotice,
  queueStudentNotice,
  representativeNoticeTemplates,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import { Effect } from "effect";

import type {
  VerificationNoticeEvent,
  VerificationNoticeKind,
  VerificationNoticeRecipient,
} from "./ports/verification-workflow-repository";
import type { VerificationDatabaseReason } from "./verification-errors";
import { verificationDatabaseError } from "./verification-errors";

const maxSlugLength = 160;

export interface VerificationNoticeInput {
  readonly body?: string;
  readonly companyName?: string;
  readonly dedupeKey?: string;
  readonly external?: boolean;
  readonly recipient: VerificationNoticeRecipient;
  readonly reference: string;
  readonly relatedId?: string | null;
  readonly relatedType?: string | null;
  readonly role?: string;
  readonly title?: string;
  readonly variables?: Record<string, string>;
}

export interface VerificationNoticeEventInput extends VerificationNoticeInput {
  readonly kind: VerificationNoticeKind;
}

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const boundedKey = (value: string) =>
  value.length <= maxSlugLength ? value : `verification-${digest(value)}`;

const eventOf = (input: VerificationNoticeEventInput) => {
  const title = input.title ?? `Verification request: ${input.reference}`;

  const body =
    input.body ??
    `Verification request ${input.reference} needs attention. Open Catalyst to read the details.`;

  const variables = {
    body,
    company: input.companyName ?? input.variables?.["company"] ?? "the company",
    reference: input.reference,
    role: input.role ?? input.variables?.["role"] ?? "the role",
    title,
    ...input.variables,
  };

  const dedupeKey = boundedKey(
    input.dedupeKey ??
      `verification-${input.kind}-${input.reference}-${input.recipient.id}-${digest(`${title}\n${body}`).slice(0, 24)}`
  );

  return {
    body,
    dedupeKey,
    external: input.external ?? false,
    kind: input.kind,
    recipient: input.recipient,
    relatedId:
      input.relatedId === undefined ? input.reference : input.relatedId,
    relatedType:
      input.relatedType === undefined
        ? "verification_request"
        : input.relatedType,
    title,
    variables,
  } satisfies VerificationNoticeEvent;
};

export const verificationNoticeEvent = (input: VerificationNoticeEventInput) =>
  eventOf(input);

export const assignedReviewNotice = (input: VerificationNoticeInput) =>
  eventOf({
    ...input,
    body:
      input.body ??
      `Verification request ${input.reference} is assigned for review. Open Catalyst to review it.`,
    kind: "assigned_review",
    title: input.title ?? input.reference,
  });

export const resubmissionNotice = (input: VerificationNoticeInput) =>
  eventOf({
    ...input,
    body:
      input.body ??
      `The applicant resubmitted verification request ${input.reference}. Open Catalyst to review the corrected submission.`,
    kind: "resubmission",
    title: input.title ?? input.reference,
  });

export const inactivityReminderNotice = (input: VerificationNoticeInput) =>
  eventOf({
    ...input,
    body:
      input.body ??
      `Verification request ${input.reference} still needs review before automatic release. Open Catalyst to review it.`,
    kind: "inactivity_reminder",
    title: input.title ?? input.reference,
  });

export const automaticReleaseNotice = (input: VerificationNoticeInput) =>
  eventOf({
    ...input,
    body:
      input.body ??
      `Verification request ${input.reference} returned to the unassigned queue after inactivity. Open Catalyst to review it.`,
    kind: "automatic_release",
    title: input.title ?? input.reference,
  });

export const decisionNotice = (input: VerificationNoticeInput) =>
  eventOf({
    ...input,
    body:
      input.body ??
      `Verification request ${input.reference} has a decision. Open Catalyst to read the decision and next steps.`,
    kind: "decision",
    title: input.title ?? input.reference,
  });

export const vacancyNotice = (input: VerificationNoticeInput) =>
  eventOf({
    ...input,
    body:
      input.body ??
      "A company for your application has a vacancy. Open Catalyst to review your application.",
    kind: "vacancy",
    title: input.title ?? "Company vacancy notice",
  });

export const interviewCancelledNotice = (input: VerificationNoticeInput) =>
  eventOf({
    ...input,
    body:
      input.body ??
      "The company cancelled an upcoming interview. Open Catalyst to review your application.",
    kind: "interview_cancelled",
    title: input.title ?? "Interview cancelled",
  });

const studentTemplateFor = (event: VerificationNoticeEvent) => {
  if (event.kind === "interview_cancelled") {
    return studentNoticeTemplates.interviewCancelled;
  }

  if (event.kind === "vacancy") {
    return studentNoticeTemplates.vacancyNotice;
  }

  if (event.external === true) {
    return studentNoticeTemplates.externalHostNotice;
  }

  if (event.kind === "decision") {
    return studentNoticeTemplates.verificationDecision;
  }

  if (event.kind === "resubmission") {
    return studentNoticeTemplates.verificationResubmission;
  }

  return studentNoticeTemplates.verificationNotice;
};

const representativeTemplateFor = (event: VerificationNoticeEvent) => {
  if (event.kind === "interview_cancelled") {
    return representativeNoticeTemplates.interviewCancelled;
  }

  if (event.kind === "decision") {
    return representativeNoticeTemplates.verificationDecision;
  }

  if (event.kind === "resubmission") {
    return representativeNoticeTemplates.verificationResubmission;
  }

  return representativeNoticeTemplates.verificationNotice;
};

const adminTemplateFor = (event: VerificationNoticeEvent) => {
  if (event.kind === "assigned_review") {
    return adminNoticeTemplates.verificationAssigned;
  }

  if (event.kind === "decision") {
    return adminNoticeTemplates.verificationDecision;
  }

  if (event.kind === "inactivity_reminder") {
    return adminNoticeTemplates.verificationReminder;
  }

  if (event.kind === "automatic_release") {
    return adminNoticeTemplates.verificationRelease;
  }

  if (event.kind === "resubmission") {
    return adminNoticeTemplates.verificationResubmission;
  }

  return adminNoticeTemplates.verificationNotice;
};

const variablesFor = (event: VerificationNoticeEvent) => ({
  body: event.body,
  company: event.variables?.["company"] ?? "the company",
  reference: event.relatedId ?? "",
  role: event.variables?.["role"] ?? "the role",
  title: event.title,
  ...event.variables,
});

const commonOf = (event: VerificationNoticeEvent) => {
  const base = {
    recipient: {
      email: event.recipient.email,
      userId: event.recipient.id,
    },
    relatedId: event.relatedId,
    relatedType: event.relatedType,
    variables: variablesFor(event),
  };

  return event.dedupeKey === undefined
    ? base
    : { ...base, dedupeKey: event.dedupeKey };
};

const queueOne = (event: VerificationNoticeEvent) => {
  const keyed = commonOf(event);
  const { role } = event.recipient;

  if (role === "student") {
    return queueStudentNotice({
      ...keyed,
      template: studentTemplateFor(event),
    });
  }

  if (role === "company_representative") {
    return queueRepresentativeNotice({
      ...keyed,
      template: representativeTemplateFor(event),
    });
  }

  return queueAdminNotice({
    ...keyed,
    template: adminTemplateFor(event),
  });
};

export const queueVerificationNotices = (
  events: readonly VerificationNoticeEvent[],
  reason: VerificationDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      queueOne(event).pipe(
        Effect.mapError((cause) => verificationDatabaseError(reason, cause))
      ),
    { discard: true }
  );

export const queueVerificationNotice = (
  event: VerificationNoticeEvent,
  reason: VerificationDatabaseReason
) => queueVerificationNotices([event], reason);
