import { Prisma } from "@catalyst-v2/db/generated";
import { cancelFutureInterviewsWithClient } from "@core/modules/applications/applications.public";
import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  noticeContentOf,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type {
  RepresentativeVacancyOutcome,
  VerificationNoticeEvent,
  WorkflowResult,
} from "@core/modules/verification/application/ports/verification-workflow-repository";
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";
import { Option, Result, Schema } from "effect";

const emptyOutcome = {
  auditEvents: [],
  noticeEvents: [],
  value: {
    cancelledInterviews: 0,
    notifiedStudents: 0,
    remindersCancelled: 0,
    vacated: false,
  },
} satisfies WorkflowResult<RepresentativeVacancyOutcome>;

const activeApplicationStatuses = new Set([
  "offered",
  "shortlisted",
  "submitted",
  "under_review",
  "interview",
]);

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
      status: true,
      student: { select: { email: true, id: true, role: true } },
      posting: { select: { positionTitle: true } },
    },
    where: { posting: { companyId: input.companyId } },
  });

  const cancelledResult = await cancelFutureInterviewsWithClient(db, {
    actorId: input.actorId === null ? null : String(input.actorId),
    actorRole: input.actorId === null ? "system" : "admin",
    companyId: input.companyId,
    kind: "vacancy",
    now: input.now,
    reason: "The company cannot continue recruitment.",
  });

  const cancelled = Result.isSuccess(cancelledResult)
    ? cancelledResult.success
    : {
        auditEvents: [],
        cancellations: [],
        cancelledCount: 0,
        remindersCancelled: 0,
      };

  const auditEvents: AuditInput[] = cancelled.auditEvents.map((event) => ({
    action: event.action,
    actorId: event.actorId,
    actorRole: event.actorRole,
    metadata: event.metadata ?? null,
    outcome: event.outcome,
    previousValues: {
      roundId: Option.getOrElse(
        Schema.decodeUnknownOption(Schema.String)(
          event.metadata?.["roundId"] ?? null
        ),
        () => ""
      ),
    },
    reason: event.reason ?? null,
    targetId: event.targetId ?? null,
    targetType: event.targetType,
  }));

  const noticeEvents: VerificationNoticeEvent[] = [];
  const notified = new Set<string>();

  for (const notice of cancelled.cancellations) {
    const content = noticeContentOf({
      template: studentNoticeTemplates.interviewCancelled,
      variables: {
        company: input.companyName,
        role: notice.role,
      },
    });

    notified.add(notice.student.userId);
    noticeEvents.push({
      body: content.body,
      dedupeKey: `vacancy-interview-${notice.applicationId}-${notice.roundId}-${notice.student.userId}`,
      kind: "interview_cancelled",
      recipient: {
        email: notice.student.email,
        id: notice.student.userId,
        role: "student",
      },
      relatedId: notice.applicationId,
      relatedType: "application",
      title: content.title,
      variables: {
        company: input.companyName,
        role: notice.role,
      },
    });

    for (const representative of notice.representatives) {
      const representativeContent = noticeContentOf({
        template: "representative_interview_cancelled",
        variables: {
          company: input.companyName,
          role: notice.role,
        },
      });

      noticeEvents.push({
        body: representativeContent.body,
        dedupeKey: `vacancy-interview-${notice.applicationId}-${notice.roundId}-${representative.userId}-representative`,
        kind: "interview_cancelled",
        recipient: {
          email: representative.email,
          id: representative.userId,
          role: "company_representative",
        },
        relatedId: notice.applicationId,
        relatedType: "application",
        title: representativeContent.title,
        variables: {
          company: input.companyName,
          role: notice.role,
        },
      });
    }
  }

  for (const application of applications) {
    const id = String(application.student.id);

    if (
      notified.has(id) ||
      !activeApplicationStatuses.has(application.status)
    ) {
      continue;
    }

    const title = `Recruitment paused: ${application.posting.positionTitle}`;
    const body = `Recruitment for ${application.posting.positionTitle} at ${input.companyName} is paused while the company appoints a new representative. Your application stays open. Open Catalyst to review your application.`;

    notified.add(id);
    noticeEvents.push({
      body,
      dedupeKey: `vacancy-application-${application.slug}-${id}`,
      recipient: {
        email: application.student.email,
        id,
        role: application.student.role,
      },
      relatedId: application.slug,
      relatedType: "application",
      title,
      variables: { body, title },
    });
  }

  return {
    auditEvents,
    cancelledInterviews: cancelled.cancelledCount,
    noticeEvents,
    remindersCancelled: cancelled.remindersCancelled,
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

  await db.$queryRaw`
    SELECT id FROM verification_requests
    WHERE id IN (${Prisma.join(pending.map((row) => row.id))})
    ORDER BY id
    FOR UPDATE
  `;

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
    const emptyAudits: AuditInput[] = [];

    return emptyAudits;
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
            newValues: {
              reason: "Representative vacancy",
              status: "withdrawn",
            },
            ownerId: row.ownerId,
            previousOwner: row.ownerId,
            previousValues: { status: "submitted" },
            reason: "Representative vacancy withdrew the pending replacement.",
            reference: row.reference,
            text: "Representative vacancy withdrew the pending replacement.",
          },
        })
    )
  );

  return input.pending.map(
    (row) =>
      ({
        action: "verification.replacement.withdraw",
        actorId: input.actorId === null ? null : String(input.actorId),
        actorRole: input.actorId === null ? "system" : "admin",
        metadata: { reference: row.reference, status: "withdrawn" },
        outcome: "done",
        previousValues: {
          ownerId: row.ownerId === null ? null : String(row.ownerId),
          status: "submitted",
        },
        reason: "Representative vacancy withdrew the pending replacement.",
        targetId: row.reference,
        targetType: "verification_request",
      }) satisfies AuditInput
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

  const reason = input.reason.trim().slice(0, 500);

  await db.company.update({
    data: {
      employerUserId: null,
      recordVersion: { increment: 1 },
      vacantAt: input.now,
      vacancyReason: reason,
    },
    where: { id: company.id },
  });

  const replacementAudits = await withdrawPendingReplacements(db, {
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

  const vacancyAudit: AuditInput = {
    action: "company.representative_vacancy",
    actorId: input.actorId === null ? null : String(input.actorId),
    actorRole: input.actorId === null ? "system" : "admin",
    metadata: {
      employerUserId: null,
      recruitment: "disabled",
      status: company.status,
      vacantAt: input.now.toISOString(),
    },
    outcome: "done",
    previousValues: {
      employerUserId:
        company.employerUserId === null ? null : String(company.employerUserId),
      recordVersion: company.recordVersion,
      status: company.status,
    },
    reason,
    targetId: String(company.id),
    targetType: "company",
  };

  const interviews = await cancelCompanyInterviews(db, {
    actorId: input.actorId,
    companyId: company.id,
    companyName: company.registeredName,
    now: input.now,
  });

  const deletedReminders = interviews.remindersCancelled;

  return {
    auditEvents: [
      vacancyAudit,
      ...replacementAudits,
      ...interviews.auditEvents,
    ],
    noticeEvents: interviews.noticeEvents,
    value: {
      cancelledInterviews: interviews.cancelledInterviews,
      notifiedStudents: interviews.noticeEvents.length,
      remindersCancelled: deletedReminders,
      vacated: true,
    },
  } satisfies WorkflowResult<RepresentativeVacancyOutcome>;
};

export const vacateRepresentativeWith = async (
  db: DatabaseClient,
  input: {
    actorId: string;
    now?: Date;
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
    now: input.now ?? new Date(),
    reason: input.reason,
    userId,
  });
};
