import type { DatabaseClient } from "@catalyst-v2/db";
import { and, or } from "@prisma/orm-postgres/orm-client";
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
import { verificationForbiddenError } from "@core/modules/verification/application/verification-errors";
import { toBigIntId } from "@core/shared/keys";
import { Option, Result, Schema } from "effect";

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
    actorRole: string;
    companyId: bigint;
    companyName: string;
    now: Date;
  }
) => {
  const applications = await db.orm.public.Application
    .select("id", "slug", "status")
    .include("student", (s) => s.select("email", "id", "role"))
    .include("posting", (p) => p.select("positionTitle"))
    .where((a) => a.posting.some((p) => p.companyId.eq(input.companyId)))
    .orderBy((a) => a.id.asc())
    .all();

  const cancelledResult = await cancelFutureInterviewsWithClient(db, {
    actorId: input.actorId === null ? null : String(input.actorId),
    actorRole: input.actorId === null ? "system" : input.actorRole,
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
    if (application.student === null || application.posting === null) {
      continue;
    }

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
  const versions = await db.orm.public.RegistrationVersion
    .select("reference")
    .where({ companyId, revision: 1 })
    .orderBy((v) => v.reference.asc())
    .all();

  const references = versions.map((row) => row.reference);

  if (references.length === 0) {
    return [];
  }

  const pending = await db.orm.public.VerificationRequest
    .select("id", "ownerId", "reference")
    .where({ completedAt: null, kind: "replacement" })
    .where((r) => r.reference.in(references))
    .orderBy((r) => r.id.asc())
    .all();

  if (pending.length === 0) {
    return pending;
  }

  await db.orm.public.VerificationRequest
    .where((r) => r.id.in(pending.map((row) => row.id)))
    .orderBy((r) => r.id.asc())
    .forUpdate()
    .all();

  return pending;
};

const withdrawPendingReplacements = async (
  db: DatabaseClient,
  input: {
    actorId: bigint | null;
    actorRole: string;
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

  await db.orm.public.VerificationRequest
    .where({ completedAt: null })
    .where((r) => r.id.in(input.pending.map((row) => row.id)))
    .updateAll((x, { fns }) => ({
      completedAt: input.now,
      status: "withdrawn",
      version: fns.raw`${x.version} + 1`.returns('pg/int4@1'),
    }));

  await Promise.all(
    input.pending.map(
      async (row) =>
        await db.orm.public.VerificationEvent.create({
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
        })
    )
  );

  return input.pending.map(
    (row) =>
      ({
        action: "verification.replacement.withdraw",
        actorId: input.actorId === null ? null : String(input.actorId),
        actorRole: input.actorId === null ? "system" : input.actorRole,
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

const candidateCompanyFor = async (
  db: DatabaseClient,
  input: {
    companyId: string | null;
    institutionId: string | null;
    userId: bigint;
  }
) => {
  const candidate = await db.orm.public.Company
    .select("id")
    .where({ archivedAt: null, mergedIntoId: null })
    .with((q) => {
      const companyId = input.companyId;

      if (companyId === null) {
        return false;
      }

      const numeric = toBigIntId(companyId);

      return numeric === null
        ? q.where((c) => c.slug.eq(companyId))
        : q.where((c) => or(c.id.eq(numeric), c.slug.eq(companyId)));
    })
    .with((q) => {
      const institutionId = input.institutionId;

      if (institutionId === null) {
        return false;
      }

      const numeric = toBigIntId(institutionId);

      return numeric === null
        ? q.where((c) =>
            c.institution.some((institution) =>
              institution.slug.eq(institutionId)
            )
          )
        : q.where((c) => c.institutionId.eq(numeric));
    })
    .where((c) =>
      and(
        c.status.neq("draft"),
        or(
          c.employerUserId.eq(input.userId),
          c.companyRepresentatives.some({ userId: input.userId })
        )
      )
    )
    .orderBy((c) => c.id.asc())
    .first();

  if (candidate === null) {
    throw verificationForbiddenError("representative_vacant");
  }

  return candidate;
};

const currentRepresentativeFor = async (
  db: DatabaseClient,
  companyId: bigint,
  userId: bigint
) => {
  const company = await db.orm.public.Company
    .select(
      "employerUserId",
      "id",
      "recordVersion",
      "registeredName",
      "status",
      "vacantAt"
    )
    .include("companyRepresentatives", (r) =>
      r
        .select("id", "isAuthorizedRepresentative", "status", "userId")
        .where((representative) =>
          or(
            representative.userId.eq(userId),
            and(
              representative.isAuthorizedRepresentative.eq(true),
              representative.status.eq("active")
            )
          )
        )
    )
    .where({ id: companyId })
    .first();

  if (company === null) {
    throw verificationForbiddenError("representative_vacant");
  }

  return company;
};

const hasSuccessorRepresentative = (
  company: {
    companyRepresentatives: readonly {
      isAuthorizedRepresentative: boolean;
      status: string;
      userId: bigint | null;
    }[];
    employerUserId: bigint | null;
  },
  userId: bigint
) => {
  if (company.employerUserId !== null && company.employerUserId !== userId) {
    return true;
  }

  return company.companyRepresentatives.some(
    (row) =>
      row.userId !== userId &&
      row.isAuthorizedRepresentative &&
      row.status === "active"
  );
};

const replacementRevocationOutcome = {
  auditEvents: [],
  noticeEvents: [],
  value: {
    cancelledInterviews: 0,
    notifiedStudents: 0,
    remindersCancelled: 0,
    vacated: false,
  },
} satisfies WorkflowResult<RepresentativeVacancyOutcome>;

const vacate = async (
  db: DatabaseClient,
  input: {
    actorId: bigint | null;
    actorRole: string;
    companyId: string | null;
    institutionId: string | null;
    now: Date;
    reason: string;
    userId: bigint;
  }
) => {
  const candidate = await candidateCompanyFor(db, input);
  const pendingReplacements = await lockPendingReplacements(db, candidate.id);

  await db.orm.public.Company.where({ id: candidate.id }).forUpdate().all();

  const company = await currentRepresentativeFor(
    db,
    candidate.id,
    input.userId
  );

  const targetRows = company.companyRepresentatives.filter(
    (row) => row.userId === input.userId
  );

  const isCurrentRepresentative =
    company.employerUserId === input.userId ||
    targetRows.some(
      (row) => row.isAuthorizedRepresentative && row.status === "active"
    );

  if (!isCurrentRepresentative) {
    if (
      targetRows.length > 0 &&
      hasSuccessorRepresentative(company, input.userId)
    ) {
      return replacementRevocationOutcome;
    }

    throw verificationForbiddenError("representative_vacant");
  }

  if (
    company.vacantAt !== null &&
    company.employerUserId === null &&
    company.companyRepresentatives.length === 0
  ) {
    throw verificationForbiddenError("representative_vacant");
  }

  const reason = input.reason.trim().slice(0, 500);

  await db.orm.public.Company.where({ id: company.id }).updateFirst(
    (c, { fns }) => ({
      employerUserId: null,
      recordVersion: fns.raw`${c.recordVersion} + 1`.returns('pg/int4@1'),
      vacantAt: input.now,
      vacancyReason: reason,
    })
  );

  const replacementAudits = await withdrawPendingReplacements(db, {
    actorId: input.actorId,
    actorRole: input.actorRole,
    now: input.now,
    pending: pendingReplacements,
  });

  await db.orm.public.CompanyRepresentative
    .where({ companyId: company.id, status: "active" })
    .where((r) =>
      or(
        r.userId.eq(input.userId),
        and(r.isAuthorizedRepresentative.eq(true), r.status.eq("active"))
      )
    )
    .updateAll({
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: input.now,
    });

  await db.orm.public.EmployerClaim
    .where({ companyId: company.id, status: "approved" })
    .updateAll({ status: "cancelled" });

  const vacancyAudit: AuditInput = {
    action: "company.representative_vacancy",
    actorId: input.actorId === null ? null : String(input.actorId),
    actorRole: input.actorId === null ? "system" : input.actorRole,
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
    actorRole: input.actorRole,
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
    actorRole: string;
    companyId: string | null;
    institutionId: string | null;
    now?: Date;
    reason: string;
    userId: string;
  }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    throw verificationForbiddenError("representative_vacant");
  }

  return await vacate(db, {
    actorId: toBigIntId(input.actorId),
    actorRole: input.actorRole,
    companyId: input.companyId,
    institutionId: input.institutionId,
    now: input.now ?? new Date(),
    reason: input.reason,
    userId,
  });
};
