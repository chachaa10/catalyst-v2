import { randomUUID } from "node:crypto";

import {
  noticeContentOf,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";
import { Option, Schema } from "effect";

import { transaction } from "./queue";

export interface RepresentativeVacancyOutcome {
  readonly cancelledInterviews: number;
  readonly notifiedStudents: number;
  readonly remindersCancelled: number;
  readonly vacated: boolean;
}

const emptyOutcome = {
  cancelledInterviews: 0,
  notifiedStudents: 0,
  remindersCancelled: 0,
  vacated: false,
} satisfies RepresentativeVacancyOutcome;

const interviewMetadataSchema = Schema.Struct({
  mode: Schema.optional(Schema.String),
  scheduledAt: Schema.optional(Schema.String),
});

const queueStudentInterviewCancelled = async (
  db: DatabaseClient,
  input: {
    application: {
      slug: string;
      student: { email: string; id: bigint };
    };
    companyName: string;
    now: Date;
    role: string;
  }
) => {
  const variables = {
    company: input.companyName,
    role: input.role,
  };

  const content = noticeContentOf({
    template: studentNoticeTemplates.interviewCancelled,
    variables,
  });

  const notification = await db.notification.create({
    data: {
      body: content.body,
      notificationType: content.notificationType,
      recipientId: input.application.student.id,
      slug: randomUUID(),
      subjectSlug: input.application.slug,
      subjectType: "application",
      title: content.title,
    },
    select: { id: true, slug: true },
  });

  await db.job.create({
    data: {
      idempotencyKey: `notification:${notification.slug}`,
      jobType: "email_notification",
      nextAttemptAt: input.now,
      payload: {
        recipientEmail: input.application.student.email,
        template: studentNoticeTemplates.interviewCancelled,
        variables,
      },
      status: "pending",
      subjectId: notification.id,
      subjectSlug: notification.slug,
      subjectType: "notification",
    },
    select: { id: true },
  });
};

interface InterviewAuditRow {
  action: string;
  id: bigint;
  newValues: unknown;
}

const latestInterviewState = (rows: readonly InterviewAuditRow[]) => {
  const latest = rows.findLast((row) => row.action === "application.interview");

  if (latest === undefined) {
    return null;
  }

  const cancelled = rows.some(
    (row) => row.action === "application.interview_cancel" && row.id > latest.id
  );

  return cancelled ? null : latest;
};

interface CancelledInterviewPlan {
  application: {
    id: bigint;
    slug: string;
    student: { email: string; id: bigint };
    posting: { positionTitle: string };
  };
  mode: string;
  scheduledAt: string;
}

const cancellationPlanFor = (
  application: CancelledInterviewPlan["application"],
  latest: InterviewAuditRow | null,
  now: Date
) => {
  if (latest === null) {
    return null;
  }

  const decoded = Schema.decodeUnknownOption(interviewMetadataSchema)(
    latest.newValues
  );

  if (Option.isNone(decoded)) {
    return null;
  }

  const { scheduledAt } = decoded.value;

  if (scheduledAt === undefined || scheduledAt.length === 0) {
    return null;
  }

  const scheduledMs = Date.parse(scheduledAt);

  if (Number.isNaN(scheduledMs) || scheduledMs <= now.getTime()) {
    return null;
  }

  return {
    application,
    mode: decoded.value.mode ?? "onsite",
    scheduledAt,
  };
};

const cancelCompanyInterviews = async (
  db: DatabaseClient,
  input: {
    actorId: bigint | null;
    companyId: bigint;
    companyName: string;
    now: Date;
  }
) => {
  const applications = await db.application.findMany({
    orderBy: { id: "asc" },
    select: {
      id: true,
      slug: true,
      student: { select: { email: true, id: true } },
      posting: { select: { positionTitle: true } },
    },
    where: { posting: { companyId: input.companyId } },
  });

  if (applications.length === 0) {
    return { cancelledInterviews: 0, notifiedStudents: 0, reminderSlugs: [] };
  }

  const slugs = applications.map((application) => application.slug);

  const rows = await db.auditLog.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { action: true, entitySlug: true, id: true, newValues: true },
    where: {
      action: {
        in: ["application.interview", "application.interview_cancel"],
      },
      entitySlug: { in: slugs },
      entityType: "application",
    },
  });

  const bySlug = new Map<string, InterviewAuditRow[]>();

  for (const row of rows) {
    if (row.entitySlug === null) {
      continue;
    }

    const list = bySlug.get(row.entitySlug) ?? [];
    list.push(row);
    bySlug.set(row.entitySlug, list);
  }

  const plans = applications.flatMap((application) => {
    const plan = cancellationPlanFor(
      application,
      latestInterviewState(bySlug.get(application.slug) ?? []),
      input.now
    );

    return plan === null ? [] : [plan];
  });

  await Promise.all(
    plans.map(async (plan) => {
      await db.auditLog.create({
        data: {
          action: "application.interview_cancel",
          actorId: input.actorId,
          actorRole: input.actorId === null ? "system" : "admin",
          entitySlug: plan.application.slug,
          entityType: "application",
          newValues: {
            applicationId: plan.application.slug,
            cancelledAt: input.now.toISOString(),
            mode: plan.mode,
            outcome: "done",
            scheduledAt: plan.scheduledAt,
          },
          reason: "The company cannot continue recruitment.",
        },
      });

      await queueStudentInterviewCancelled(db, {
        application: {
          slug: plan.application.slug,
          student: {
            email: plan.application.student.email,
            id: plan.application.student.id,
          },
        },
        companyName: input.companyName,
        now: input.now,
        role: plan.application.posting.positionTitle,
      });
    })
  );

  return {
    cancelledInterviews: plans.length,
    notifiedStudents: plans.length,
    reminderSlugs: plans.map((plan) => plan.application.slug),
  };
};

const lockPendingReplacements = async (
  db: DatabaseClient,
  companyId: bigint
) => {
  const versions = await db.registrationVersion.findMany({
    orderBy: { reference: "asc" },
    select: { reference: true },
    where: { companyId, revision: 1 },
  });

  const references = versions.map((row) => row.reference);

  if (references.length === 0) {
    return [];
  }

  const pending = await db.verificationRequest.findMany({
    orderBy: { id: "asc" },
    select: { id: true, ownerId: true, reference: true },
    where: {
      completedAt: null,
      kind: "replacement",
      reference: { in: references },
    },
  });

  if (pending.length === 0) {
    return pending;
  }

  await Promise.all(
    pending.map(
      async (row) =>
        await db.$queryRaw`
        SELECT id FROM verification_requests
        WHERE id = ${row.id}
        ORDER BY id
        FOR UPDATE
      `
    )
  );

  return pending;
};

const withdrawPendingReplacements = async (
  db: DatabaseClient,
  input: {
    actorId: bigint | null;
    now: Date;
    pending: readonly {
      id: bigint;
      ownerId: bigint | null;
      reference: string;
    }[];
  }
) => {
  if (input.pending.length === 0) {
    return;
  }

  await db.verificationRequest.updateMany({
    data: {
      completedAt: input.now,
      status: "withdrawn",
      version: { increment: 1 },
    },
    where: {
      completedAt: null,
      id: { in: input.pending.map((row) => row.id) },
    },
  });

  await Promise.all(
    input.pending.map(
      async (row) =>
        await db.verificationEvent.create({
          data: {
            action: "withdraw",
            actorId: input.actorId,
            ownerId: row.ownerId,
            previousOwner: row.ownerId,
            reference: row.reference,
            text: "Representative vacancy withdrew the pending replacement.",
          },
        })
    )
  );
};

const vacate = async (
  db: DatabaseClient,
  input: {
    actorId: bigint | null;
    now: Date;
    reason: string;
    userId: bigint;
  }
) => {
  const candidate = await db.company.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
    where: {
      archivedAt: null,
      mergedIntoId: null,
      OR: [
        { employerUserId: input.userId },
        {
          companyRepresentatives: {
            some: {
              isAuthorizedRepresentative: true,
              status: "active",
              userId: input.userId,
            },
          },
        },
      ],
      status: { not: "draft" },
    },
  });

  if (candidate === null) {
    return emptyOutcome;
  }

  const pendingReplacements = await lockPendingReplacements(db, candidate.id);
  await db.$queryRaw`SELECT id FROM companies WHERE id = ${candidate.id} FOR UPDATE`;

  const company = await db.company.findUnique({
    select: {
      companyRepresentatives: {
        select: { id: true },
        where: {
          isAuthorizedRepresentative: true,
          status: "active",
          userId: input.userId,
        },
      },
      employerUserId: true,
      id: true,
      recordVersion: true,
      registeredName: true,
      status: true,
      vacantAt: true,
    },
    where: { id: candidate.id },
  });

  if (company === null) {
    return emptyOutcome;
  }

  const isCurrentRepresentative =
    company.employerUserId === input.userId ||
    company.companyRepresentatives.length > 0;

  if (!isCurrentRepresentative) {
    return emptyOutcome;
  }

  if (
    company.vacantAt !== null &&
    company.employerUserId === null &&
    company.companyRepresentatives.length === 0
  ) {
    return emptyOutcome;
  }

  await db.company.update({
    data: {
      employerUserId: null,
      recordVersion: { increment: 1 },
      vacantAt: input.now,
      vacancyReason: input.reason.trim().slice(0, 500),
    },
    where: { id: company.id },
  });

  await withdrawPendingReplacements(db, {
    actorId: input.actorId,
    now: input.now,
    pending: pendingReplacements,
  });

  await db.companyRepresentative.updateMany({
    data: {
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: input.now,
    },
    where: {
      companyId: company.id,
      OR: [
        { userId: input.userId },
        { isAuthorizedRepresentative: true, status: "active" },
      ],
      status: "active",
    },
  });

  await db.employerClaim.updateMany({
    data: { status: "cancelled" },
    where: { companyId: company.id, status: "approved" },
  });

  await db.session.deleteMany({
    where: {
      OR: [{ impersonatedById: input.userId }, { userId: input.userId }],
    },
  });

  await db.verification.deleteMany({
    where: { value: String(input.userId) },
  });

  await db.auditLog.create({
    data: {
      action: "company.representative_vacancy",
      actorId: input.actorId,
      actorRole: input.actorId === null ? "system" : "admin",
      entityId: company.id,
      entityType: "company",
      newValues: {
        employerUserId: null,
        outcome: "done",
        recruitment: "disabled",
        status: company.status,
        vacantAt: input.now.toISOString(),
      },
      previousValues: {
        employerUserId:
          company.employerUserId === null
            ? null
            : String(company.employerUserId),
        recordVersion: company.recordVersion,
        status: company.status,
      },
      reason: input.reason.trim().slice(0, 500),
    },
  });

  const interviews = await cancelCompanyInterviews(db, {
    actorId: input.actorId,
    companyId: company.id,
    companyName: company.registeredName,
    now: input.now,
  });

  const deletedReminders =
    interviews.reminderSlugs.length === 0
      ? { count: 0 }
      : await db.job.deleteMany({
          where: {
            OR: interviews.reminderSlugs.map((slug) => ({
              idempotencyKey: { startsWith: `interview-reminder:${slug}:` },
            })),
            status: { in: ["pending", "retry"] },
            subjectType: "application",
          },
        });

  return {
    cancelledInterviews: interviews.cancelledInterviews,
    notifiedStudents: interviews.notifiedStudents,
    remindersCancelled: deletedReminders.count,
    vacated: true,
  } satisfies RepresentativeVacancyOutcome;
};

export const vacateRepresentativeWith = async (
  db: DatabaseClient,
  input: {
    actorId: string;
    reason: string;
    userId: string;
  }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return emptyOutcome;
  }

  return await vacate(db, {
    actorId: toBigIntId(input.actorId),
    now: new Date(),
    reason: input.reason,
    userId,
  });
};

export const vacateRepresentative = (input: {
  actorId: string;
  reason: string;
  userId: string;
}) =>
  transaction(async (db) => {
    const outcome = await vacateRepresentativeWith(db, input);

    return outcome;
  });
