import {
  applicationConflictError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { ApplicationAuditEvent } from "@core/modules/applications/application/ports/applications-ports";
import {
  reasonMaxLength,
  reasonMinLength,
} from "@core/modules/applications/domain/application-policy";
import { canWithdrawApplicationStatus } from "@core/modules/applications/domain/application-rules";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Result } from "effect";

import {
  interviewApplicationRowSchema,
  interviewAuditRowSchema,
} from "./application-row-schemas";
import { metadataOf, stringField } from "./application-values";
import { slugOrIdWhere } from "./student-shared";
import type { TransactionClient } from "./student-shared";

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const studentIdOf = (actor: Actor) => {
  if (actor.role !== "student") {
    throw applicationNotFoundError("application");
  }

  const studentId = toBigIntId(actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("application");
  }

  return studentId;
};

const requireActiveInterviewApplication = async (
  client: TransactionClient,
  input: { actor: Actor; applicationId: string }
) => {
  const studentId = studentIdOf(input.actor);

  const applicationInput = await client.orm.public.Application.select(
    "id",
    "slug",
    "status",
    "studentId"
  )
    .where(slugOrIdWhere(input.applicationId))
    .where({ studentId })
    .first();

  if (applicationInput === null) {
    throw applicationNotFoundError("application");
  }

  const decodedApplication = decodeRowResult(
    interviewApplicationRowSchema,
    applicationInput
  );

  if (Result.isFailure(decodedApplication)) {
    return Result.fail(decodedApplication.failure);
  }

  const application = decodedApplication.success;

  if (!canWithdrawApplicationStatus(application.status)) {
    throw applicationConflictError("application_not_active");
  }

  const interviewInput = await client.orm.public.AuditLog.select(
    "createdAt",
    "id",
    "newValues"
  )
    .where({
      action: "application.interview",
      entitySlug: application.slug,
      entityType: "application",
    })
    .orderBy([(a) => a.createdAt.desc(), (a) => a.id.desc()])
    .first();

  if (interviewInput === null) {
    throw applicationConflictError("interview_not_scheduled");
  }

  const cancelInput = await client.orm.public.AuditLog.select("id")
    .where({
      action: "application.interview_cancel",
      entitySlug: application.slug,
      entityType: "application",
    })
    .orderBy([(a) => a.createdAt.desc(), (a) => a.id.desc()])
    .first();

  if (cancelInput !== null && cancelInput.id > interviewInput.id) {
    throw applicationConflictError("interview_cancelled");
  }

  return Result.map(
    decodeRowResult(interviewAuditRowSchema, interviewInput),
    (interview) => ({ application, interview, studentId })
  );
};

export const confirmStudentInterview = async (
  db: DatabaseClient,
  input: { actor: Actor; applicationId: string }
) =>
  await runWithClient(db, async (tx) => {
    const required = await requireActiveInterviewApplication(tx, input);

    if (Result.isFailure(required)) {
      return Result.fail(required.failure);
    }

    const { application, interview } = required.success;

    const existing = await tx.orm.public.AuditLog.select("id")
      .where({
        action: "application.interview_confirm",
        entitySlug: application.slug,
        entityType: "application",
      })
      .orderBy([(a) => a.createdAt.desc(), (a) => a.id.desc()])
      .first();

    if (existing !== null && existing.id > interview.id) {
      throw applicationConflictError("interview_attendance_already_confirmed");
    }

    const metadata = metadataOf(interview.newValues);

    return Result.succeed([
      {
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
      },
    ] satisfies ApplicationAuditEvent[]);
  });

export const requestStudentInterviewReschedule = async (
  db: DatabaseClient,
  input: { actor: Actor; applicationId: string; reason: string }
) =>
  await runWithClient(db, async (tx) => {
    const reason = input.reason.trim();

    if (reason.length < reasonMinLength) {
      throw applicationValidationError("reason_too_short");
    }

    const trimmedReason = reason.slice(0, reasonMaxLength);

    const required = await requireActiveInterviewApplication(tx, input);

    if (Result.isFailure(required)) {
      return Result.fail(required.failure);
    }

    const { application, interview } = required.success;

    const existing = await tx.orm.public.AuditLog.select("id")
      .where({
        action: "application.interview_reschedule_request",
        entitySlug: application.slug,
        entityType: "application",
      })
      .orderBy([(a) => a.createdAt.desc(), (a) => a.id.desc()])
      .first();

    if (existing !== null && existing.id > interview.id) {
      throw applicationConflictError("interview_reschedule_already_requested");
    }

    const metadata = metadataOf(interview.newValues);

    return Result.succeed([
      {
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
      },
    ] satisfies ApplicationAuditEvent[]);
  });
