import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type { Actor } from "@core/shared/actor";
import {
  conflictError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";

import { reasonMaxLength, reasonMinLength } from "../domain/application-policy";
import {
  metadataOf,
  slugOrIdWhere,
  stringField,
  withdrawableApplicationStatuses,
  type TransactionClient,
} from "./student-shared";

const studentIdOf = (actor: Actor) => {
  if (actor.role !== "student") {
    throw notFoundError("Application not found.");
  }

  const studentId = toBigIntId(actor.userId);

  if (studentId === null) {
    throw notFoundError("Application not found.");
  }

  return studentId;
};

const requireActiveInterviewApplication = async (
  client: TransactionClient,
  input: { actor: Actor; applicationId: string }
) => {
  const studentId = studentIdOf(input.actor);
  const application = await client.application.findFirst({
    select: { id: true, slug: true, status: true, studentId: true },
    where: { ...slugOrIdWhere(input.applicationId), studentId },
  });

  if (application === null) {
    throw notFoundError("Application not found.");
  }

  if (!withdrawableApplicationStatuses.includes(application.status)) {
    throw conflictError("The application is no longer active.");
  }

  const interview = await client.auditLog.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { createdAt: true, id: true, newValues: true },
    where: {
      action: "application.interview",
      entitySlug: application.slug,
      entityType: "application",
    },
  });

  if (interview === null) {
    throw conflictError("No interview is scheduled for this application.");
  }

  return { application, interview, studentId };
};

export const confirmStudentInterview = async (
  db: Database,
  input: { actor: Actor; applicationId: string }
) =>
  await db.$transaction(async (tx) => {
    const { application, interview } = await requireActiveInterviewApplication(
      tx,
      input
    );
    const existing = await tx.auditLog.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
      where: {
        action: "application.interview_confirm",
        entitySlug: application.slug,
        entityType: "application",
      },
    });

    if (existing !== null && existing.id > interview.id) {
      throw conflictError("You already confirmed attendance for this interview.");
    }

    const metadata = metadataOf(interview.newValues);

    await appendAuditRow(tx, {
      action: "application.interview_confirm",
      actorId: input.actor.userId,
      actorRole: "student",
      metadata: {
        applicationId: application.slug,
        mode: stringField(metadata, "mode"),
        scheduledAt: stringField(metadata, "scheduledAt"),
      },
      outcome: "done",
      targetId: application.slug,
      targetType: "application",
    });
  });

export const requestStudentInterviewReschedule = async (
  db: Database,
  input: { actor: Actor; applicationId: string; reason: string }
) =>
  await db.$transaction(async (tx) => {
    const reason = input.reason.trim();

    if (reason.length < reasonMinLength) {
      throw validationError(
        `Write a reason with ${reasonMinLength} characters or more.`
      );
    }

    const trimmedReason = reason.slice(0, reasonMaxLength);
    const { application, interview } =
      await requireActiveInterviewApplication(tx, input);
    const existing = await tx.auditLog.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
      where: {
        action: "application.interview_reschedule_request",
        entitySlug: application.slug,
        entityType: "application",
      },
    });

    if (existing !== null && existing.id > interview.id) {
      throw conflictError(
        "A reschedule request is already waiting for the employer."
      );
    }

    const metadata = metadataOf(interview.newValues);

    await appendAuditRow(tx, {
      action: "application.interview_reschedule_request",
      actorId: input.actor.userId,
      actorRole: "student",
      metadata: {
        applicationId: application.slug,
        mode: stringField(metadata, "mode"),
        originalScheduledAt: stringField(metadata, "scheduledAt"),
        reason: trimmedReason,
      },
      outcome: "done",
      reason: trimmedReason,
      targetId: application.slug,
      targetType: "application",
    });
  });
