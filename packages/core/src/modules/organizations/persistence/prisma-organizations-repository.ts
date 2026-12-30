import { randomUUID } from "node:crypto";

import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/generated";
import type {
  CompanyStatus as DbCompanyStatus,
  EmployerClaimStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { activePostingTakedownStatuses } from "@core/modules/internships/internships.public";
import { adminNoticeTemplates } from "@core/modules/notifications/notifications.public";
import {
  isOrganizationsError,
  organizationsConflictError,
  organizationsDatabaseError,
  organizationsForbiddenError,
  organizationsNotFoundError,
  organizationsValidationError,
} from "@core/modules/organizations/application/organizations-errors";
import type {
  OrganizationsDatabaseReason,
  OrganizationsError,
} from "@core/modules/organizations/application/organizations-errors";
import type {
  CompanyAccreditation,
  CompanyArchiveOutcome,
  CompanyDetail,
  CompanyRestoreOutcome,
  CompanyRow,
  MembershipRow,
  NoticeEvent,
  OrganizationsRepositoryPort,
} from "@core/modules/organizations/application/ports/organizations-repository";
import type {
  CompanyLifecycleState,
  RestorationEvidenceGap,
} from "@core/modules/organizations/domain/company-lifecycle";
import {
  archiveBlockersFor,
  companyLifecycleStateLabels,
  lifecycleStateOf,
  restorationEvidenceGaps,
  restorationPlanFor,
} from "@core/modules/organizations/domain/company-lifecycle";
import type {
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
} from "@core/modules/organizations/domain/company-policy";
import {
  membershipTransition,
  resubmitTransition,
} from "@core/modules/organizations/domain/company-policy";
import {
  companyEvidenceRestrictedAt,
  evidenceToday,
} from "@core/modules/verification/verification.public";
import { slugify, toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Option, pipe, Predicate, Result, Schema } from "effect";

import {
  accountInstitutionRowSchema,
  addressCompanyRowSchema,
  adminEmailRowSchema,
  claimCompanyRowSchema,
  claimRecordSchema,
  claimWithCompanyIdSchema,
  companyPlacementRowSchema,
  companyRecordSchema,
  employerUserIdRowSchema,
  idRowSchema,
  idSlugRowSchema,
  institutionIdRowSchema,
  pendingClaimRowSchema,
} from "./organizations-row-schemas";

const companyStatusToDomain: (status: string) => CompanyStatus = (status) => {
  if (status === "verified") {
    return "approved";
  }

  if (status === "rejected") {
    return "rejected";
  }

  if (status === "suspended") {
    return "suspended";
  }

  return "pending";
};

const companyStatusToDatabase: (status: CompanyStatus) => DbCompanyStatus[] = (
  status
) => {
  if (status === "approved") {
    return ["verified"];
  }

  if (status === "rejected") {
    return ["rejected"];
  }

  if (status === "suspended") {
    return ["suspended"];
  }

  return ["draft", "pending_verification"];
};

const membershipStatusToDomain: (status: string) => MembershipStatus = (
  status
) => {
  if (status === "approved") {
    return "active";
  }

  if (status === "rejected" || status === "cancelled") {
    return "revoked";
  }

  return "pending";
};

const membershipStatusToDatabase: (
  status: MembershipStatus
) => EmployerClaimStatus[] = (status) => {
  if (status === "active") {
    return ["approved"];
  }

  if (status === "revoked") {
    return ["rejected", "cancelled"];
  }

  return ["pending", "needs_revision"];
};

type CompanyRecord = Prisma.CompanyGetPayload<{ select: typeof companySelect }>;

const companySelect = {
  _count: { select: { placements: true, postings: true } },
  address: true,
  contactEmail: true,
  contactPhone: true,
  description: true,
  employerUserId: true,
  id: true,
  industry: true,
  registeredName: true,
  companyRepresentatives: {
    select: {
      email: true,
      fullName: true,
      isAuthorizedRepresentative: true,
      userId: true,
    },
    where: { status: "active" },
  },
  slug: true,
  status: true,
  statusReason: true,
  submittedById: true,
  vacantAt: true,
  vacancyReason: true,
  verifiedById: true,
  website: true,
} as const;

const accreditationFor: (status: string) => CompanyAccreditation | null = (
  status
) => {
  if (status === "verified") {
    return "active";
  }

  if (status === "pending_verification" || status === "draft") {
    return "pending";
  }

  return null;
};

const toCompanyRow = (recordInput: CompanyRecord) =>
  Result.map(
    decodeRowResult(companyRecordSchema, recordInput),
    (record) =>
      ({
        accreditation: accreditationFor(record.status),
        activePlacements: record._count.placements,
        id: record.slug,
        industry: record.industry,
        members:
          record.companyRepresentatives.length +
          (record.employerUserId === null ? 0 : 1),
        name: record.registeredName,
        postings: record._count.postings,
        status: companyStatusToDomain(record.status),
      }) satisfies CompanyRow
  );

const contactNameFor = (record: {
  companyRepresentatives: readonly { fullName: string }[];
}) => record.companyRepresentatives[0]?.fullName ?? "";

const toCompanyDetail = (recordInput: CompanyRecord) =>
  Result.flatMap(decodeRowResult(companyRecordSchema, recordInput), (record) =>
    Result.map(toCompanyRow(record), (row) => {
      const representative =
        record.companyRepresentatives.find(
          (item) => item.isAuthorizedRepresentative && item.userId !== null
        ) ?? null;

      return {
        ...row,
        address: record.address,
        contactEmail: record.contactEmail,
        contactName: contactNameFor(record),
        description: record.description,
        rejectionReason:
          companyStatusToDomain(record.status) === "rejected"
            ? record.statusReason
            : null,
        representativeEmail: representative?.email ?? null,
        representativeName: representative?.fullName ?? null,
        representativeUserId:
          representative?.userId === null ||
          representative?.userId === undefined
            ? null
            : String(representative.userId),
        suspensionReason:
          companyStatusToDomain(record.status) === "suspended"
            ? record.statusReason
            : null,
        vacantAt: record.vacantAt?.toISOString() ?? null,
        vacancyReason: record.vacancyReason,
        website: record.website,
      } satisfies CompanyDetail;
    })
  );

const internalCompanySelect = {
  ...companySelect,
  _count: {
    select: {
      placements: { where: { source: "internal", externalRequestId: null } },
      postings: true,
    },
  },
} as const;

const companyWhereFor: (viewer: {
  role: string;
  userId: string;
}) => Prisma.CompanyWhereInput = (viewer) => {
  const userId = toBigIntId(viewer.userId);

  if (viewer.role === "student") {
    return {
      placements: { some: { studentId: userId ?? -1n } },
      status: "verified" as const,
    };
  }

  if (viewer.role === "adviser") {
    return { placements: { some: { adviserId: userId ?? -1n } } };
  }

  if (viewer.role === "company_representative") {
    return {
      OR: [
        { employerUserId: userId ?? -1n },
        {
          employerClaims: {
            some: { claimantId: userId ?? -1n, status: "approved" },
          },
        },
        {
          companyRepresentatives: {
            some: { status: "active", userId: userId ?? -1n },
          },
        },
      ],
    };
  }

  if (viewer.role === "auditor" || viewer.role === "admin") {
    return {};
  }

  return { status: "verified" };
};

type ClaimRecord = Prisma.EmployerClaimGetPayload<{
  select: typeof claimSelect;
}>;

const toMembershipRow = (recordInput: ClaimRecord) =>
  Result.map(
    decodeRowResult(claimRecordSchema, recordInput),
    (record) =>
      ({
        companyName: record.company.registeredName,
        decidedAt: record.decidedAt?.toISOString() ?? null,
        id: record.slug,
        reason: record.reviewReason,
        requestedAt: record.createdAt.toISOString(),
        status: membershipStatusToDomain(record.status),
        userId: String(record.claimant.id),
        userName: record.claimant.name,
      }) satisfies MembershipRow
  );

const claimSelect = {
  claimant: { select: { id: true, name: true } },
  company: { select: { registeredName: true } },
  createdAt: true,
  decidedAt: true,
  id: true,
  reviewReason: true,
  slug: true,
  status: true,
} as const;

const companySlug = (name: string) =>
  `${slugify(name, 32)}-${randomUUID().slice(0, 8)}`;

const asOrganizationsError = (
  cause: unknown,
  reason: OrganizationsDatabaseReason
) => {
  if (isOrganizationsError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isOrganizationsError(cause.cause)) {
    return cause.cause;
  }

  return organizationsDatabaseError(reason, cause);
};

const decode = <A>(
  reason: OrganizationsDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asOrganizationsError(cause, reason));

const dbResultCall = <A>(
  reason: OrganizationsDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asOrganizationsError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const employerActorIdFor = (actorId: string) => {
  const parsed = toBigIntId(actorId);

  if (parsed === null) {
    throw organizationsValidationError("employer_account_invalid");
  }

  return parsed;
};

const employerInstitutionFor = async (
  tx: DatabaseClient,
  accountRow: { institutionId: bigint | null } | null
) => {
  const account =
    accountRow === null
      ? Result.succeed(null)
      : decodeRowResult(accountInstitutionRowSchema, accountRow);

  const fallbackInstitutionRow = await tx.institution.findFirst({
    select: { id: true },
    orderBy: { id: "asc" },
  });

  const fallbackInstitution =
    fallbackInstitutionRow === null
      ? Result.succeed(null)
      : decodeRowResult(institutionIdRowSchema, fallbackInstitutionRow);

  const decoded = Result.all({ account, fallback: fallbackInstitution });

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const institution =
    decoded.success.account?.institutionId ?? decoded.success.fallback?.id;

  if (institution === undefined || institution === null) {
    throw organizationsDatabaseError("institution_missing");
  }

  return Result.succeed(institution);
};

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const loadClaimCompany = async (tx: DatabaseClient, companyId: string) => {
  const company = await tx.company.findFirst({
    select: { id: true, registeredName: true, slug: true },
    where: { archivedAt: null, slug: companyId },
  });

  if (company === null) {
    throw organizationsNotFoundError("company");
  }

  return decodeRowResult(claimCompanyRowSchema, company);
};

const membershipDecisionStatus = (
  to: MembershipStatus,
  decision: MembershipDecision
) => {
  if (to === "active") {
    return "approved";
  }

  if (decision === "revoke") {
    return "cancelled";
  }

  return "rejected";
};

const hasPrismaCode = (cause: unknown, code: string) =>
  Predicate.isObject(cause) && "code" in cause && cause["code"] === code;

const membershipDecisionError = (cause: unknown) => {
  if (isOrganizationsError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isOrganizationsError(cause.cause)) {
    return cause.cause;
  }

  if (hasPrismaCode(cause, "P2002")) {
    return organizationsConflictError("employer_holds_another_company");
  }

  return organizationsDatabaseError("decide_membership", cause);
};

const applyMembershipCompanyEffect = async (
  tx: DatabaseClient,
  input: {
    claimantId: bigint;
    companyId: bigint;
    status: EmployerClaimStatus;
  }
) => {
  if (input.status === "approved") {
    const company = await tx.company.findUnique({
      select: { institutionId: true },
      where: { id: input.companyId },
    });

    if (company !== null) {
      const holder = await tx.company.findFirst({
        select: { id: true },
        where: {
          employerUserId: input.claimantId,
          id: { not: input.companyId },
          institutionId: company.institutionId,
        },
      });

      if (holder !== null) {
        const decoded = decodeRowResult(idRowSchema, holder);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        throw organizationsConflictError("employer_holds_another_company");
      }
    }

    await tx.company.update({
      data: { employerUserId: input.claimantId },
      where: { id: input.companyId },
    });
  }

  if (input.status === "cancelled") {
    await tx.company.updateMany({
      data: { employerUserId: null },
      where: {
        employerUserId: input.claimantId,
        id: input.companyId,
      },
    });
  }

  return Result.succeed(undefined);
};

const notifyMembershipAdmins = async (
  tx: DatabaseClient,
  input: {
    actorName: string;
    claimSlug: string;
    companyName: string;
    now: Date;
  }
) => {
  const adminRows = await tx.user.findMany({
    select: { email: true, id: true },
    where: { role: "admin", status: "active" },
  });

  const admins = Result.all(
    adminRows.map((row) => decodeRowResult(adminEmailRowSchema, row))
  );

  if (Result.isFailure(admins)) {
    return Result.fail(admins.failure);
  }

  return Result.succeed(
    admins.success.map(
      (admin) =>
        ({
          availableAt: input.now,
          recipient: { email: admin.email, userId: String(admin.id) },
          relatedId: input.claimSlug,
          relatedType: "membership",
          template: adminNoticeTemplates.membershipRequest,
          variables: {
            company: input.companyName,
            employer: input.actorName,
          },
        }) satisfies NoticeEvent
    )
  );
};

const companiesWhere = (query: {
  companyId?: string;
  search: string;
  status?: CompanyStatus;
}) => {
  const where: Prisma.CompanyWhereInput = { archivedAt: null };

  if (query.companyId !== undefined) {
    where.slug = query.companyId;
  }

  if (query.search.trim().length > 0) {
    where.registeredName = {
      contains: query.search.trim(),
      mode: "insensitive",
    };
  }

  if (query.status !== undefined) {
    where.status = { in: companyStatusToDatabase(query.status) };
  }

  return where;
};

const claimsWhere = (query: {
  companyId?: string;
  status?: MembershipStatus;
}) => {
  const where: Prisma.EmployerClaimWhereInput = {};

  if (query.companyId !== undefined) {
    where.company = { slug: query.companyId };
  }

  if (query.status !== undefined) {
    where.status = { in: membershipStatusToDatabase(query.status) };
  }

  return where;
};

const requestMembershipInTransaction = async (
  tx: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["requestMembership"]>[0]
) => {
  const companyResult = await loadClaimCompany(tx, input.companyId);

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;
  const claimantId = toBigIntId(input.actorId);

  const proofRow = await tx.file.findUnique({
    select: { id: true },
    where: { slug: input.proofFileId },
  });

  if (claimantId === null || proofRow === null) {
    throw organizationsValidationError("proof_file_missing");
  }

  const proofResult = decodeRowResult(idRowSchema, proofRow);

  if (Result.isFailure(proofResult)) {
    return Result.fail(proofResult.failure);
  }

  const proof = proofResult.success;

  const existing = await tx.employerClaim.findFirst({
    select: { id: true, slug: true, status: true },
    where: {
      claimantId,
      companyId: company.id,
      status: { in: ["pending", "needs_revision"] },
    },
  });

  if (existing !== null) {
    const pending = decodeRowResult(pendingClaimRowSchema, existing);

    if (Result.isFailure(pending)) {
      return Result.fail(pending.failure);
    }

    throw organizationsConflictError("membership_claim_pending");
  }

  const active = await tx.employerClaim.findFirst({
    select: claimSelect,
    where: { claimantId, companyId: company.id, status: "approved" },
  });

  if (active !== null) {
    return Result.map(toMembershipRow(active), (membership) => ({
      auditEvents: [],
      membership,
      noticeEvents: [],
    }));
  }

  const claimResult = decodeRowResult(
    claimRecordSchema,
    await tx.employerClaim.create({
      data: {
        claimantId,
        companyId: company.id,
        proofFileId: proof.id,
        slug: randomUUID(),
        status: "pending",
      },
      select: claimSelect,
    })
  );

  if (Result.isFailure(claimResult)) {
    return Result.fail(claimResult.failure);
  }

  const claim = claimResult.success;

  const auditEvents: AuditInput[] = [
    {
      action: "membership.request",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { companyId: company.slug },
      outcome: "done",
      targetId: claim.slug,
      targetType: "employer_claim",
    },
  ];

  const notified = await notifyMembershipAdmins(tx, {
    actorName: input.actorName,
    claimSlug: claim.slug,
    companyName: company.registeredName,
    now: input.now,
  });

  if (Result.isFailure(notified)) {
    return Result.fail(notified.failure);
  }

  return Result.map(toMembershipRow(claim), (membership) => ({
    auditEvents,
    membership,
    noticeEvents: notified.success satisfies NoticeEvent[],
  }));
};

const decideMembershipInTransaction = async (
  tx: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["decideMembership"]>[0]
) => {
  const claim = await tx.employerClaim.findFirst({
    select: { ...claimSelect, companyId: true },
    where: { slug: input.membershipId },
  });

  if (claim === null) {
    throw organizationsNotFoundError("membership");
  }

  const decodedClaimResult = decodeRowResult(claimWithCompanyIdSchema, claim);

  if (Result.isFailure(decodedClaimResult)) {
    return Result.fail(decodedClaimResult.failure);
  }

  const decodedClaim = decodedClaimResult.success;

  const from = membershipStatusToDomain(decodedClaim.status);
  const to = membershipTransition(from, input.decision);

  if (to === null) {
    throw organizationsConflictError("membership_decision_invalid");
  }

  const status = membershipDecisionStatus(to, input.decision);

  const actorId = toBigIntId(input.actorId);
  await tx.employerClaim.update({
    data: {
      decidedAt: new Date(),
      reviewReason: input.reason.length > 0 ? input.reason : null,
      reviewerId: actorId,
      status,
    },
    where: { id: decodedClaim.id },
  });

  const updatedResult = decodeRowResult(
    claimRecordSchema,
    await tx.employerClaim.findFirstOrThrow({
      select: claimSelect,
      where: { id: decodedClaim.id },
    })
  );

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  const applied = await applyMembershipCompanyEffect(tx, {
    claimantId: decodedClaim.claimant.id,
    companyId: decodedClaim.companyId,
    status,
  });

  if (Result.isFailure(applied)) {
    return Result.fail(applied.failure);
  }

  const auditEvents: AuditInput[] = [
    {
      action: `membership.${input.decision}`,
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { reason: input.reason },
      outcome: "done",
      targetId: decodedClaim.slug,
      targetType: "employer_claim",
    },
  ];

  return Result.map(toMembershipRow(updated), (membership) => ({
    auditEvents,
    membership,
  }));
};

const lifecycleCompanySelect = {
  archivedAt: true,
  archivedById: true,
  archivedFromStatus: true,
  archiveReason: true,
  employerUserId: true,
  id: true,
  industry: true,
  institutionId: true,
  recordVersion: true,
  registeredName: true,
  restorationPending: true,
  slug: true,
  status: true,
  statusReason: true,
  suspendedAt: true,
  verifiedAt: true,
  verifiedById: true,
} satisfies Prisma.CompanySelect;

type LifecycleCompany = Prisma.CompanyGetPayload<{
  select: typeof lifecycleCompanySelect;
}>;

const lifecycleUnresolvedApplicationStatuses = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
] as const;

const lifecycleOngoingPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const lifecycleOngoingRequestStatuses = [
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
] as const;

const lifecycleActiveRequestStatuses = [
  "submitted",
  "reviewing",
  "revision",
  "resubmitted",
] as const;

const lifecycleCompanyWhere = (ref: string, institutionId: string | null) => {
  const numeric = toBigIntId(ref);

  const byId: Prisma.CompanyWhereInput =
    numeric === null ? { slug: ref } : { OR: [{ slug: ref }, { id: numeric }] };

  const notDraft: Prisma.CompanyWhereInput = {
    status: { not: "draft" },
  };

  if (institutionId === null) {
    return { AND: [byId, notDraft] };
  }

  const institution = toBigIntId(institutionId);

  const institutionWhere: Prisma.CompanyWhereInput =
    institution === null
      ? { institution: { slug: institutionId } }
      : { institutionId: institution };

  return { AND: [byId, institutionWhere, notDraft] };
};

const companyRuleMatchesOrganization = (
  organizationTypes: string,
  organization: string
) => {
  const types = organizationTypes
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);

  const target = organization.trim().toLowerCase();

  return (
    types.length === 0 ||
    types.includes("*") ||
    types.includes("all") ||
    types.includes(target)
  );
};

const versionPayloadSchema = Schema.fromJsonString(
  Schema.Struct({
    organizationType: Schema.optional(Schema.String),
  })
);

const organizationTypeFromPayload = (value: string) => {
  const parsed = Schema.decodeOption(versionPayloadSchema)(value);

  if (Option.isNone(parsed)) {
    return "";
  }

  return parsed.value.organizationType?.trim() ?? "";
};

const organizationTypeForCompany = async (
  db: DatabaseClient,
  companyId: bigint
) => {
  const versions = await db.registrationVersion.findMany({
    orderBy: { id: "desc" },
    select: { payload: true, reference: true },
    take: 40,
    where: { companyId },
  });

  for (const version of versions) {
    const organizationType = organizationTypeFromPayload(version.payload);

    if (organizationType.length > 0) {
      return organizationType;
    }
  }

  const references = versions.map((version) => version.reference);

  if (references.length === 0) {
    return "";
  }

  const requests = await db.verificationRequest.findMany({
    orderBy: { id: "desc" },
    select: { organizationType: true },
    take: 20,
    where: {
      organizationType: { not: "" },
      reference: { in: references },
    },
  });

  return requests[0]?.organizationType.trim() ?? "";
};

const laterDate = (
  current: Date | null,
  candidate: Date | null | undefined
) => {
  if (candidate === null || candidate === undefined) {
    return current;
  }

  if (current === null || candidate.getTime() > current.getTime()) {
    return candidate;
  }

  return current;
};

const recruitmentActivityFor = async (
  db: DatabaseClient,
  companyIds: readonly bigint[]
) => {
  const activity = new Map<bigint, Date>();

  if (companyIds.length === 0) {
    return activity;
  }

  const bump = (companyId: bigint, dates: readonly (Date | null)[]) => {
    let current = activity.get(companyId) ?? null;

    for (const date of dates) {
      current = laterDate(current, date);
    }

    if (current !== null) {
      activity.set(companyId, current);
    }
  };

  const [postings, applications, offers, placements, externalRequests] =
    await Promise.all([
      db.posting.findMany({
        select: {
          closedAt: true,
          companyId: true,
          createdAt: true,
          publishedAt: true,
          updatedAt: true,
        },
        where: { companyId: { in: [...companyIds] } },
      }),
      db.application.findMany({
        select: {
          appliedAt: true,
          decidedAt: true,
          posting: { select: { companyId: true } },
          updatedAt: true,
        },
        where: { posting: { companyId: { in: [...companyIds] } } },
      }),
      db.offer.findMany({
        select: {
          application: {
            select: { posting: { select: { companyId: true } } },
          },
          createdAt: true,
          respondedAt: true,
          updatedAt: true,
        },
        where: {
          application: { posting: { companyId: { in: [...companyIds] } } },
        },
      }),
      db.placement.findMany({
        select: {
          companyId: true,
          completedAt: true,
          confirmedAt: true,
          deployedAt: true,
          endedAt: true,
          updatedAt: true,
        },
        where: { companyId: { in: [...companyIds] } },
      }),
      db.externalPlacementRequest.findMany({
        select: {
          companyId: true,
          decidedAt: true,
          submittedAt: true,
          updatedAt: true,
        },
        where: { companyId: { in: [...companyIds] } },
      }),
    ]);

  for (const posting of postings) {
    bump(posting.companyId, [
      posting.createdAt,
      posting.updatedAt,
      posting.publishedAt,
      posting.closedAt,
    ]);
  }

  for (const application of applications) {
    bump(application.posting.companyId, [
      application.appliedAt,
      application.decidedAt,
      application.updatedAt,
    ]);
  }

  for (const offer of offers) {
    bump(offer.application.posting.companyId, [
      offer.createdAt,
      offer.respondedAt,
      offer.updatedAt,
    ]);
  }

  for (const placement of placements) {
    bump(placement.companyId, [
      placement.confirmedAt,
      placement.deployedAt,
      placement.completedAt,
      placement.endedAt,
      placement.updatedAt,
    ]);
  }

  for (const request of externalRequests) {
    bump(request.companyId, [
      request.submittedAt,
      request.decidedAt,
      request.updatedAt,
    ]);
  }

  return activity;
};

const blockerFactsForCompany = async (
  db: DatabaseClient,
  company: LifecycleCompany
) => {
  const references = await db.registrationVersion.findMany({
    distinct: ["reference"],
    select: { reference: true },
    where: { companyId: company.id },
  });

  const knownReferences = references.map((row) => row.reference);

  const [
    activePostings,
    unresolvedApplications,
    unresolvedOffers,
    ongoingInternalPlacements,
    ongoingExternalPlacements,
    externalRequests,
    activeRequests,
  ] = await Promise.all([
    db.posting.count({
      where: {
        archivedAt: null,
        companyId: company.id,
        status: "published",
      },
    }),
    db.application.count({
      where: {
        OR: [
          { status: { in: [...lifecycleUnresolvedApplicationStatuses] } },
          { placement: { is: null }, status: "offer_accepted" },
        ],
        posting: { companyId: company.id },
      },
    }),
    db.offer.count({
      where: {
        application: { posting: { companyId: company.id } },
        status: "pending",
      },
    }),
    db.placement.count({
      where: {
        companyId: company.id,
        source: "internal",
        status: { in: [...lifecycleOngoingPlacementStatuses] },
      },
    }),
    db.placement.count({
      where: {
        companyId: company.id,
        source: "external",
        status: { in: [...lifecycleOngoingPlacementStatuses] },
      },
    }),
    db.externalPlacementRequest.count({
      where: {
        companyId: company.id,
        status: { in: [...lifecycleOngoingRequestStatuses] },
      },
    }),
    db.verificationRequest.findMany({
      select: { kind: true },
      where: {
        completedAt: null,
        OR: [
          ...(knownReferences.length === 0
            ? []
            : [{ reference: { in: knownReferences } }]),
          {
            companyName: company.registeredName,
            institutionId: company.institutionId,
          },
        ],
        status: { in: [...lifecycleActiveRequestStatuses] },
      },
    }),
  ]);

  const pendingReplacementRequests = activeRequests.filter(
    (request) => request.kind === "replacement"
  ).length;

  const pendingVerificationRequests =
    activeRequests.filter((request) => request.kind !== "replacement").length +
    (company.status === "pending_verification" ? 1 : 0);

  return {
    activePostings,
    ongoingExternalPlacements: ongoingExternalPlacements + externalRequests,
    ongoingInternalPlacements,
    pendingReplacementRequests,
    pendingVerificationRequests,
    unresolvedApplications,
    unresolvedOffers,
  };
};

const evidenceRulesForCompany = async (
  db: DatabaseClient,
  company: LifecycleCompany,
  obligations: readonly {
    name: string;
  }[]
) => {
  const [rules, organizationType] = await Promise.all([
    db.evidenceRule.findMany({
      orderBy: [{ name: "asc" }, { version: "desc" }],
      where: { institutionId: company.institutionId },
    }),
    organizationTypeForCompany(db, company.id),
  ]);

  const latestByName = new Map<string, (typeof rules)[number]>();

  for (const rule of rules) {
    if (!latestByName.has(rule.name)) {
      latestByName.set(rule.name, rule);
    }
  }

  const obligationNames = new Set(obligations.map((item) => item.name));

  return [...latestByName.values()].filter((rule) => {
    if (
      !companyRuleMatchesOrganization(rule.organizationTypes, organizationType)
    ) {
      return false;
    }

    return (
      rule.applicability === "existing_company" ||
      rule.applicability === "all" ||
      obligationNames.has(rule.name)
    );
  });
};

const restorationEvidenceState = async (
  db: DatabaseClient,
  company: LifecycleCompany,
  today: Date
) => {
  const obligations = await db.evidenceObligation.findMany({
    orderBy: { name: "asc" },
    select: {
      corrections: true,
      extensionStart: true,
      expiry: true,
      id: true,
      name: true,
      pending: true,
      reference: true,
      required: true,
      ruleId: true,
      submitted: true,
      version: true,
    },
    where: { companyId: company.id },
  });

  const rules = await evidenceRulesForCompany(db, company, obligations);

  const gaps = restorationEvidenceGaps({
    obligations: obligations.map((obligation) => ({
      expiry: obligation.expiry,
      id: String(obligation.id),
      name: obligation.name,
      required: obligation.required,
      ruleId: String(obligation.ruleId),
      submitted: obligation.submitted,
    })),
    rules: rules.map((rule) => ({
      applicability: rule.applicability,
      id: String(rule.id),
      name: rule.name,
      organizationTypes: rule.organizationTypes,
      required: rule.required,
      trackExpiry: rule.trackExpiry,
      version: rule.version,
    })),
    today,
  });

  return {
    evidenceRestricted: companyEvidenceRestrictedAt(
      obligations.map((obligation) => ({
        corrections: obligation.corrections,
        extensionStart: obligation.extensionStart,
        expiry: obligation.expiry,
        pending: obligation.pending,
        required: obligation.required,
        submitted: obligation.submitted,
      })),
      evidenceToday(today)
    ),
    gaps,
    obligations,
    rules,
  };
};

type RestorationEvidenceState = Awaited<
  ReturnType<typeof restorationEvidenceState>
>;

const historyValueSchema = Schema.Struct({
  decision: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  toStatus: Schema.optional(Schema.String),
});

const historyValueOf = (value: Prisma.JsonValue | null) => {
  const parsed = Schema.decodeUnknownOption(historyValueSchema)(value);

  if (Option.isNone(parsed)) {
    return null;
  }

  return (
    parsed.value.toStatus ??
    parsed.value.status ??
    parsed.value.decision ??
    null
  );
};

const historyRowOf = (row: {
  action: string;
  actor: { name: string } | null;
  actorRole: string | null;
  createdAt: Date;
  id: bigint;
  newValues: Prisma.JsonValue | null;
  reason: string | null;
}) => ({
  action: row.action,
  actorName: row.actor?.name ?? null,
  actorRole: row.actorRole,
  createdAt: row.createdAt.toISOString(),
  id: String(row.id),
  reason: row.reason,
  value: historyValueOf(row.newValues),
});

const readCompanyLifecycle = async (
  db: DatabaseClient,
  input: {
    companyId: string;
    institutionId: string | null;
    today: Date;
  }
) => {
  const company = await db.company.findFirst({
    select: lifecycleCompanySelect,
    where: lifecycleCompanyWhere(input.companyId, input.institutionId),
  });

  if (company === null) {
    return null;
  }

  const [blockers, activity, evidence, archivedBy, history, postingTakedowns] =
    await Promise.all([
      blockerFactsForCompany(db, company).then(archiveBlockersFor),
      recruitmentActivityFor(db, [company.id]),
      restorationEvidenceState(db, company, input.today),
      company.archivedById === null
        ? Promise.resolve(null)
        : db.user.findUnique({
            select: { name: true },
            where: { id: company.archivedById },
          }),
      db.auditLog.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          action: true,
          actor: { select: { name: true } },
          actorRole: true,
          createdAt: true,
          id: true,
          newValues: true,
          reason: true,
        },
        take: 100,
        where: {
          entityType: "company",
          OR: [{ entityId: company.id }, { entitySlug: company.slug }],
        },
      }),
      db.posting.count({
        where: {
          companyId: company.id,
          takedownStatus: { in: [...activePostingTakedownStatuses] },
        },
      }),
    ]);

  const lifecycleStatus = lifecycleStateOf({
    archivedAt: company.archivedAt,
    status: company.status,
  });

  const archived = lifecycleStatus === "archived";

  const previousStatus =
    company.archivedFromStatus ??
    (company.verifiedAt === null ? null : "verified");

  const restorationGaps =
    archived && previousStatus === "verified" ? evidence.gaps : [];

  return {
    archiveReason: company.archiveReason,
    archivedAt: company.archivedAt?.toISOString() ?? null,
    archivedByName: archivedBy?.name ?? null,
    archivedFromStatus: company.archivedFromStatus ?? previousStatus,
    blockers,
    evidenceGaps: restorationGaps,
    evidenceRestricted: evidence.evidenceRestricted,
    history: history.map(historyRowOf),
    id: company.slug,
    industry: company.industry,
    lastRecruitmentActivityAt: activity.get(company.id)?.toISOString() ?? null,
    name: company.registeredName,
    postingTakedowns,
    restorationPending: company.restorationPending,
    status: lifecycleStatus,
    statusReason: company.statusReason,
    suspended: company.suspendedAt !== null || company.status === "suspended",
    verifiedAt: company.verifiedAt?.toISOString() ?? null,
  };
};

const lockCompanyForLifecycle: (
  db: DatabaseClient,
  input: { companyId: string; institutionId: string | null }
) => Promise<Result.Result<LifecycleCompany, OrganizationsError>> = async (
  db,
  input
) => {
  const lookup = await db.company.findFirst({
    select: { id: true },
    where: lifecycleCompanyWhere(input.companyId, input.institutionId),
  });

  if (lookup === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  await db.$queryRaw`SELECT id FROM companies WHERE id = ${lookup.id} FOR UPDATE`;

  const company = await db.company.findUnique({
    select: lifecycleCompanySelect,
    where: { id: lookup.id },
  });

  if (company === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  return Result.succeed(company);
};

const restoreEvidenceRecipient = async (
  db: DatabaseClient,
  company: LifecycleCompany
) => {
  if (company.employerUserId !== null) {
    const owner = await db.user.findFirst({
      select: { id: true },
      where: {
        archivedAt: null,
        banned: false,
        id: company.employerUserId,
        status: "active",
      },
    });

    if (owner !== null) {
      return owner.id;
    }
  }

  const representative = await db.companyRepresentative.findFirst({
    orderBy: { createdAt: "asc" },
    select: { userId: true },
    where: {
      companyId: company.id,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: { not: null },
    },
  });

  return representative?.userId ?? null;
};

const requestRestorationEvidence = async (
  db: DatabaseClient,
  company: LifecycleCompany,
  gaps: readonly RestorationEvidenceGap[],
  rules: readonly {
    alternatives: string;
    applicability: string;
    correctionInstructions: string;
    formats: string;
    id: bigint;
    instructions: string;
    maxKb: number;
    name: string;
    organizationTypes: string;
    required: boolean;
    trackExpiry: boolean;
    version: number;
  }[],
  obligations: readonly {
    expiry: Date | null;
    id: bigint;
    name: string;
    required: boolean;
    submitted: Date | null;
    version: number;
  }[],
  today: Date
) => {
  const recipient = await restoreEvidenceRecipient(db, company);

  const obligationByName = new Map(
    obligations.map((obligation) => [obligation.name, obligation])
  );

  const effectiveToday = evidenceToday(today);

  await Promise.all(
    gaps.map(async (gap) => {
      const rule = rules.find((item) => String(item.id) === gap.ruleId);

      if (rule === undefined) {
        return;
      }

      if (gap.obligationId === null) {
        await db.evidenceObligation.create({
          data: {
            companyId: company.id,
            name: rule.name,
            required: rule.required,
            ruleId: rule.id,
          },
          select: { id: true },
        });
      } else if (gap.reason === "outdated") {
        const existing = obligationByName.get(gap.name);

        const keepExpired =
          existing?.expiry !== null &&
          existing?.expiry !== undefined &&
          existing.expiry.getTime() < effectiveToday.getTime();

        await db.evidenceObligation.update({
          data: {
            corrections: 0,
            extensionStart: null,
            expiry: keepExpired ? (existing?.expiry ?? null) : null,
            feedback: null,
            pending: false,
            reference: null,
            required: rule.required,
            ruleId: rule.id,
            submitted: keepExpired ? (existing?.submitted ?? null) : null,
            version: { increment: 1 },
          },
          where: { id: BigInt(gap.obligationId) },
        });
      }

      if (recipient === null) {
        return;
      }

      const title =
        `Company evidence requested: ${rule.name} version ${rule.version}`.slice(
          0,
          200
        );

      const body = [
        rule.instructions,
        `Allowed formats: ${rule.formats}. Maximum size: ${rule.maxKb} KB.`,
        rule.correctionInstructions,
        `${gap.name}: ${gap.reason} evidence is needed after restoration.`,
      ].join("\n");

      const slug =
        `restore-evidence-${company.id}-${rule.id}-${recipient}`.slice(0, 160);

      await db.notification.upsert({
        create: {
          body,
          notificationType: "company_verification",
          recipientId: recipient,
          slug,
          subjectId: company.id,
          subjectSlug: company.slug,
          subjectType: "company",
          title,
        },
        update: { body, title },
        where: { slug },
      });
    })
  );
};

const archiveCompanyRecord: (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["archiveCompany"]>[0]
) => Promise<Result.Result<CompanyArchiveOutcome, OrganizationsError>> = async (
  db,
  input
) => {
  const companyResult = await lockCompanyForLifecycle(db, {
    companyId: input.companyId,
    institutionId: input.institutionId,
  });

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;

  if (company.archivedAt !== null || company.status === "archived") {
    return Result.fail(organizationsConflictError("company_already_archived"));
  }

  const blockers = archiveBlockersFor(
    await blockerFactsForCompany(db, company)
  );

  if (blockers.length > 0) {
    return Result.fail(organizationsConflictError("company_archival_blocked"));
  }

  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    return Result.fail(
      organizationsValidationError("reviewer_account_invalid")
    );
  }

  const updated = await db.company.updateMany({
    data: {
      archivedAt: input.now,
      archivedById: actorId,
      archivedFromStatus: company.status,
      archiveReason: input.reason,
      recordVersion: { increment: 1 },
      restorationPending: false,
      status: "archived",
    },
    where: {
      archivedAt: null,
      id: company.id,
      recordVersion: company.recordVersion,
      status: { not: "archived" },
    },
  });

  if (updated.count !== 1) {
    return Result.fail(organizationsConflictError("company_archival_blocked"));
  }

  const detail = await readCompanyLifecycle(db, {
    companyId: company.slug,
    institutionId: input.institutionId,
    today: input.today,
  });

  if (detail === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  const auditEvents: AuditInput[] = [
    {
      action: "company.archive",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        fromStatus: company.status,
        reason: input.reason,
        status: companyLifecycleStateLabels.archived,
        toStatus: "archived",
      },
      outcome: "done" as const,
      reason: input.reason,
      targetId: company.slug,
      targetType: "company" as const,
    },
  ];

  return Result.succeed({ auditEvents, company: detail });
};

const databaseStatusForLifecycle = (status: string) => {
  if (status === "verified") {
    return "verified" as const;
  }

  if (status === "needs_revision") {
    return "needs_revision" as const;
  }

  if (status === "rejected") {
    return "rejected" as const;
  }

  if (status === "suspended") {
    return "suspended" as const;
  }

  if (status === "archived") {
    return "archived" as const;
  }

  if (status === "draft") {
    return "draft" as const;
  }

  return "pending_verification" as const;
};

const restoreCompanyRecord: (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["restoreCompany"]>[0]
) => Promise<Result.Result<CompanyRestoreOutcome, OrganizationsError>> = async (
  db,
  input
) => {
  const companyResult = await lockCompanyForLifecycle(db, {
    companyId: input.companyId,
    institutionId: input.institutionId,
  });

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;

  if (company.archivedAt === null && company.status !== "archived") {
    return Result.fail(organizationsConflictError("company_not_archived"));
  }

  const previousStatus =
    company.archivedFromStatus ??
    (company.verifiedAt === null ? "rejected" : "verified");

  const evidence: RestorationEvidenceState =
    previousStatus === "verified"
      ? await restorationEvidenceState(db, company, input.today)
      : { evidenceRestricted: false, gaps: [], obligations: [], rules: [] };

  const plan = restorationPlanFor({
    evidenceGaps: evidence.gaps,
    previousStatus,
  });

  if (plan.outcome === "request_evidence") {
    await requestRestorationEvidence(
      db,
      company,
      evidence.gaps,
      evidence.rules,
      evidence.obligations,
      input.today
    );
  }

  const updated = await db.company.updateMany({
    data: {
      archivedAt: null,
      archivedById: null,
      archivedFromStatus: null,
      archiveReason: null,
      recordVersion: { increment: 1 },
      restorationPending: plan.restorationPending,
      status: databaseStatusForLifecycle(plan.status),
    },
    where: {
      id: company.id,
      recordVersion: company.recordVersion,
    },
  });

  if (updated.count !== 1) {
    return Result.fail(organizationsConflictError("company_archival_blocked"));
  }

  const detail = await readCompanyLifecycle(db, {
    companyId: company.slug,
    institutionId: input.institutionId,
    today: input.today,
  });

  if (detail === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  const auditEvents: AuditInput[] = [
    {
      action: "company.restore",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        approvalReused: plan.approvalReused,
        fromStatus: "archived",
        previousStatus,
        reason: input.reason,
        requestedEvidence: evidence.gaps.map((gap) => ({
          name: gap.name,
          reason: gap.reason,
        })),
        toStatus: plan.status,
      },
      outcome: "done" as const,
      reason: input.reason,
      targetId: company.slug,
      targetType: "company" as const,
    },
  ];

  return Result.succeed({
    approvalReused: plan.approvalReused,
    auditEvents,
    company: detail,
    requestedEvidence: evidence.gaps,
  });
};

const completeEvidenceRestorationRecord = async (
  db: DatabaseClient,
  input: Parameters<
    OrganizationsRepositoryPort["completeEvidenceRestoration"]
  >[0]
) => {
  const companyId = toBigIntId(input.companyId);

  if (companyId === null) {
    return { auditEvents: [], completed: false } satisfies {
      auditEvents: AuditInput[];
      completed: boolean;
    };
  }

  const company = await db.company.findUnique({
    select: {
      id: true,
      recordVersion: true,
      restorationPending: true,
      slug: true,
      status: true,
    },
    where: { id: companyId },
  });

  if (
    company === null ||
    !company.restorationPending ||
    company.status !== "needs_revision"
  ) {
    return { auditEvents: [], completed: false } satisfies {
      auditEvents: AuditInput[];
      completed: boolean;
    };
  }

  const updated = await db.company.updateMany({
    data: {
      recordVersion: { increment: 1 },
      restorationPending: false,
      status: "verified",
    },
    where: {
      id: company.id,
      recordVersion: company.recordVersion,
      restorationPending: true,
      status: "needs_revision",
    },
  });

  if (updated.count !== 1) {
    return { auditEvents: [], completed: false } satisfies {
      auditEvents: AuditInput[];
      completed: boolean;
    };
  }

  return {
    auditEvents: [
      {
        action: "company.restore.complete",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          approvalReused: true,
          companyId: String(company.id),
          status: "verified",
        },
        outcome: "done",
        previousValues: {
          restorationPending: true,
          status: "needs_revision",
        },
        reason: "Restoration evidence approved",
        targetId: company.slug,
        targetType: "company",
      },
    ] satisfies AuditInput[],
    completed: true,
  };
};

const lifecycleWhereFor = (status: CompanyLifecycleState) => {
  if (status === "archived") {
    return {
      OR: [{ archivedAt: { not: null } }, { status: "archived" }],
    } satisfies Prisma.CompanyWhereInput;
  }

  if (status === "verified") {
    return {
      archivedAt: null,
      status: { in: ["verified", "suspended"] },
    } satisfies Prisma.CompanyWhereInput;
  }

  if (status === "pending_verification") {
    return {
      archivedAt: null,
      status: "pending_verification",
    } satisfies Prisma.CompanyWhereInput;
  }

  return { archivedAt: null, status } satisfies Prisma.CompanyWhereInput;
};

const listCompanyLifecycleRows = async (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["listCompanyLifecycle"]>[0]
) => {
  const where: Prisma.CompanyWhereInput = { status: { not: "draft" } };

  if (input.status !== undefined) {
    Object.assign(where, lifecycleWhereFor(input.status));
  }

  if (input.institutionId !== null) {
    const institution = toBigIntId(input.institutionId);

    if (institution === null) {
      where.institution = { slug: input.institutionId };
    } else {
      where.institutionId = institution;
    }
  }

  if (input.search.trim().length > 0) {
    where.registeredName = {
      contains: input.search.trim(),
      mode: "insensitive",
    };
  }

  const companies = await db.company.findMany({
    orderBy: { registeredName: "asc" },
    select: {
      archivedAt: true,
      archiveReason: true,
      id: true,
      registeredName: true,
      slug: true,
      status: true,
      statusReason: true,
      verifiedAt: true,
    },
    where,
  });

  const activity = await recruitmentActivityFor(
    db,
    companies.map((company) => company.id)
  );

  return companies.map((company) => ({
    archiveReason: company.archiveReason,
    archivedAt: company.archivedAt?.toISOString() ?? null,
    id: company.slug,
    lastRecruitmentActivityAt: activity.get(company.id)?.toISOString() ?? null,
    name: company.registeredName,
    status: lifecycleStateOf({
      archivedAt: company.archivedAt,
      status: company.status,
    }),
    statusReason: company.statusReason,
    verifiedAt: company.verifiedAt?.toISOString() ?? null,
  }));
};

type CompanyProfileUpdateInput = Parameters<
  OrganizationsRepositoryPort["updateCompanyProfile"]
>[0];

interface CompanyProfileValues {
  contactEmail: string;
  contactPhone: string;
  description: string | null;
  logoFileId: string | null;
  website: string | null;
}

const profileValuesOf = (record: {
  contactEmail: string;
  contactPhone: string;
  description: string | null;
  logoFileId: bigint | null;
  website: string | null;
}) => ({
  contactEmail: record.contactEmail,
  contactPhone: record.contactPhone,
  description: record.description,
  logoFileId: record.logoFileId === null ? null : String(record.logoFileId),
  website: record.website,
});

const nextProfileValues = (
  previous: CompanyProfileValues,
  profile: CompanyProfileUpdateInput["profile"]
) => {
  const next = { ...previous };

  if (profile.contactEmail !== undefined) {
    next.contactEmail = profile.contactEmail;
  }

  if (profile.contactPhone !== undefined) {
    next.contactPhone = profile.contactPhone;
  }

  if (profile.description !== undefined) {
    next.description = profile.description;
  }

  if (profile.logoFileId !== undefined) {
    next.logoFileId = profile.logoFileId;
  }

  if (profile.website !== undefined) {
    next.website = profile.website;
  }

  return next;
};

const profileLogoId: (
  value: string | null | undefined
) => Effect.Effect<bigint | null | undefined, OrganizationsError> = (value) => {
  if (value === undefined) {
    return Effect.undefined;
  }

  if (value === null) {
    return Effect.succeed(null);
  }

  const parsed = toBigIntId(value);

  if (parsed === null) {
    return Effect.fail(organizationsValidationError("profile_invalid"));
  }

  return Effect.succeed(parsed);
};

const profileUpdateData = (
  profile: CompanyProfileUpdateInput["profile"],
  logoFileId: bigint | null | undefined
) => {
  const data: Prisma.CompanyUncheckedUpdateInput = {
    recordVersion: { increment: 1 },
  };

  if (profile.contactEmail !== undefined) {
    data.contactEmail = profile.contactEmail;
  }

  if (profile.contactPhone !== undefined) {
    data.contactPhone = profile.contactPhone;
  }

  if (profile.description !== undefined) {
    data.description =
      profile.description.length === 0 ? null : profile.description;
  }

  if (logoFileId !== undefined) {
    data.logoFileId = logoFileId;
  }

  if (profile.website !== undefined) {
    data.website = profile.website.length === 0 ? null : profile.website;
  }

  return data;
};

const createOrganizationsRepositoryFor = (db: DatabaseClient) =>
  ({
    actorIsActiveEmployer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_account"),
        try: async () => {
          const userId = toBigIntId(input.userId);

          if (userId === null) {
            return false;
          }

          const user = await db.user.findUnique({
            select: { id: true },
            where: { id: userId },
          });

          return user !== null;
        },
      }),

    getRepresentativeCompanyProfile: (input) =>
      Effect.gen(function* getRepresentativeCompanyProfileEffect() {
        const userId = toBigIntId(input.actorId);

        if (userId === null) {
          return null;
        }

        const record = yield* Effect.tryPromise({
          catch: (cause) => asOrganizationsError(cause, "read_company"),
          try: async () =>
            await db.company.findFirst({
              select: {
                contactEmail: true,
                contactPhone: true,
                description: true,
                id: true,
                logoFile: { select: { slug: true } },
                registeredName: true,
                slug: true,
                website: true,
              },
              where: {
                AND: [
                  { archivedAt: null, status: { not: "draft" } },
                  {
                    OR: [
                      { employerUserId: userId },
                      {
                        companyRepresentatives: {
                          some: {
                            isAuthorizedRepresentative: true,
                            status: "active",
                            userId,
                          },
                        },
                      },
                    ],
                  },
                ],
              },
            }),
        });

        return record === null
          ? null
          : {
              companyId: record.slug,
              contactEmail: record.contactEmail,
              contactPhone: record.contactPhone,
              description: record.description,
              logoFileSlug: record.logoFile?.slug ?? null,
              name: record.registeredName,
              website: record.website,
            };
      }),

    updateCompanyProfile: (input) =>
      Effect.gen(function* updateCompanyProfileEffect() {
        const userId = toBigIntId(input.actorId);

        if (userId === null) {
          return yield* organizationsValidationError(
            "employer_account_invalid"
          );
        }

        const numericId = toBigIntId(input.companyId);

        const refWhere: Prisma.CompanyWhereInput =
          numericId === null
            ? { slug: input.companyId }
            : { OR: [{ slug: input.companyId }, { id: numericId }] };

        const record = yield* Effect.tryPromise({
          catch: (cause) =>
            asOrganizationsError(cause, "update_company_profile"),
          try: async () =>
            await db.company.findFirst({
              select: { ...companySelect, logoFileId: true },
              where: {
                AND: [
                  refWhere,
                  {
                    archivedAt: null,
                    OR: [
                      { employerUserId: userId },
                      {
                        companyRepresentatives: {
                          some: {
                            isAuthorizedRepresentative: true,
                            status: "active",
                            userId,
                          },
                        },
                      },
                    ],
                  },
                ],
              },
            }),
        });

        if (record === null) {
          return yield* organizationsForbiddenError(
            "active_representative_required"
          );
        }

        const previousValues = profileValuesOf(record);
        const nextValues = nextProfileValues(previousValues, input.profile);
        const logoFileId = yield* profileLogoId(input.profile.logoFileId);

        const updated = yield* Effect.tryPromise({
          catch: (cause) =>
            asOrganizationsError(cause, "update_company_profile"),
          try: async () =>
            await db.company.update({
              data: profileUpdateData(input.profile, logoFileId),
              select: companySelect,
              where: { id: record.id },
            }),
        });

        const detail = yield* liftRowResult(toCompanyDetail(updated), (cause) =>
          asOrganizationsError(cause, "update_company_profile")
        );

        return {
          auditEvents: [
            {
              action: "company.profile.update",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: nextValues,
              outcome: "done" as const,
              previousValues,
              reason: null,
              targetId: record.slug,
              targetType: "company" as const,
            },
          ] satisfies AuditInput[],
          company: detail,
        };
      }),

    archiveCompany: (input) =>
      Effect.gen(function* archiveCompanyEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) => asOrganizationsError(cause, "archive_company"),
          try: async () => await archiveCompanyRecord(db, input),
        });

        if (Result.isFailure(result)) {
          return yield* result.failure;
        }

        return result.success;
      }),

    getCompanyLifecycle: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => await readCompanyLifecycle(db, input),
      }),

    companyReportFacts: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => {
          const id = toBigIntId(input.actorId);

          if (id === null) {
            return null;
          }

          const institutionId = toBigIntId(input.institution);

          const auditor = await db.user.findFirst({
            where: {
              id,
              role: "auditor",
              status: "active",
              archivedAt: null,
              institution:
                institutionId === null
                  ? { slug: input.institution }
                  : { id: institutionId },
            },
            select: { institutionId: true },
          });

          if (auditor === null || auditor.institutionId === null) {
            return null;
          }

          const { today } = input;

          const coverageDate = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Manila",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(today);

          const rows = await db.company.findMany({
            where: {
              institutionId: auditor.institutionId,
              status: { not: "draft" },
              mergedIntoId: null,
              registeredName: { contains: input.search, mode: "insensitive" },
              industry: { contains: input.industry, mode: "insensitive" },
              address: { contains: input.location, mode: "insensitive" },
            },
            orderBy: [{ registeredName: "asc" }, { id: "asc" }],
            select: {
              registeredName: true,
              industry: true,
              address: true,
              source: true,
              status: true,
              _count: {
                select: {
                  companyRepresentatives: {
                    where: {
                      status: "active",
                      validFrom: { lte: today },
                      OR: [{ validTo: null }, { validTo: { gte: today } }],
                    },
                  },
                },
              },
              companyVerificationReviews: { select: { decision: true } },
              companyDocuments: {
                where: { status: { not: "superseded" } },
                select: { status: true },
              },
              postings: {
                where: { status: { not: "draft" } },
                select: {
                  status: true,
                  applications: { select: { status: true } },
                },
              },
              moaSharedAgreements: {
                select: {
                  isActive: true,
                  coveredFrom: true,
                  coveredUntil: true,
                  notarized: true,
                },
              },
            },
          });

          return rows.map((row) => {
            const applications = row.postings.flatMap((p) => p.applications);

            return {
              name: row.registeredName,
              industry: row.industry,
              location: row.address,
              source: row.source,
              status: row.status,
              representatives: row._count.companyRepresentatives,
              reviews: row.companyVerificationReviews.length,
              approved: row.companyVerificationReviews.filter(
                (r) => r.decision === "approved"
              ).length,
              postings: row.postings.length,
              published: row.postings.filter((p) => p.status === "published")
                .length,
              applications: applications.length,
              accepted: applications.filter(
                (r) => r.status === "offer_accepted"
              ).length,
              documents: row.companyDocuments.length,
              compliant: row.companyDocuments.filter(
                (d) => d.status === "accepted"
              ).length,
              agreements: row.moaSharedAgreements.length,
              current: row.moaSharedAgreements.filter(
                (m) =>
                  m.isActive &&
                  m.notarized &&
                  m.coveredFrom.toISOString().slice(0, 10) <= coverageDate &&
                  (!m.coveredUntil ||
                    m.coveredUntil.toISOString().slice(0, 10) >= coverageDate)
              ).length,
            };
          });
        },
      }),
    listCompanyLifecycle: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => await listCompanyLifecycleRows(db, input),
      }),

    restoreCompany: (input) =>
      Effect.gen(function* restoreCompanyEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) => asOrganizationsError(cause, "restore_company"),
          try: async () => await restoreCompanyRecord(db, input),
        });

        if (Result.isFailure(result)) {
          return yield* result.failure;
        }

        return result.success;
      }),

    completeEvidenceRestoration: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asOrganizationsError(cause, "complete_evidence_restoration"),
        try: async () => await completeEvidenceRestorationRecord(db, input),
      }),

    findCompaniesByAddress: (input) =>
      dbResultCall("read_companies", async () => {
        const rawRows = await db.company.findMany({
          select: { address: true, registeredName: true, slug: true },
          where: {
            address: { contains: input.address, mode: "insensitive" },
            archivedAt: null,
          },
        });

        const rows = Result.all(
          rawRows.map((row) => decodeRowResult(addressCompanyRowSchema, row))
        );

        return pipe(
          rows,
          Result.map((values) =>
            values.map((row) => ({
              address: row.address,
              id: row.slug,
              name: row.registeredName,
            }))
          )
        );
      }),

    listCompanyPlacements: (input) =>
      dbResultCall("read_placements", async () => {
        const rawRows = await db.placement.findMany({
          include: {
            company: { select: { registeredName: true } },
            enrollment: { select: { yearLevel: true } },
            program: { select: { abbreviation: true } },
            student: { select: { name: true } },
          },
          orderBy: { confirmedAt: "desc" },
          where: {
            company: { slug: input.companyId },
            source: "internal",
            externalRequestId: null,
          },
        });

        const rows = Result.all(
          rawRows.map((row) => decodeRowResult(companyPlacementRowSchema, row))
        );

        return pipe(
          rows,
          Result.map((values) => {
            const search = input.search.trim().toLocaleLowerCase("en-PH");

            return values
              .map((row) => ({
                companyName: row.company.registeredName,
                endsAt: (
                  row.officialCompletionDate ??
                  row.completedAt ??
                  row.endedAt ??
                  row.confirmedAt
                ).toISOString(),
                id: row.slug,
                programCode: row.program.abbreviation,
                startedAt: (
                  row.officialStartDate ?? row.confirmedAt
                ).toISOString(),
                status: row.status,
                studentName: row.student.name,
                supervisorName: row.supervisorName,
                yearLevel: row.enrollment?.yearLevel ?? 0,
              }))
              .filter(
                (row) =>
                  search.length === 0 ||
                  row.studentName.toLocaleLowerCase("en-PH").includes(search)
              );
          })
        );
      }),

    listOwnMemberships: (input) =>
      dbResultCall("read_memberships", async () => {
        const userId = toBigIntId(input.userId);

        if (userId === null) {
          return Result.succeed([]);
        }

        const rows = await db.employerClaim.findMany({
          orderBy: { createdAt: "desc" },
          select: claimSelect,
          where: { claimantId: userId },
        });

        return Result.all(rows.map(toMembershipRow));
      }),

    membershipIsActive: (input) =>
      dbResultCall("read_membership", async () => {
        const userId = toBigIntId(input.userId);

        if (userId === null) {
          return Result.succeed(false);
        }

        const company = await db.company.findFirst({
          select: { employerUserId: true },
          where: { slug: input.companyId },
        });

        if (company !== null) {
          const decoded = decodeRowResult(employerUserIdRowSchema, company);

          if (Result.isFailure(decoded)) {
            return Result.fail(decoded.failure);
          }

          if (decoded.success.employerUserId === userId) {
            return Result.succeed(true);
          }
        }

        const claim = await db.employerClaim.findFirst({
          select: { id: true },
          where: {
            claimantId: userId,
            company: { slug: input.companyId },
            status: "approved",
          },
        });

        return Result.succeed(claim !== null);
      }),

    requestMembership: (input) =>
      dbResultCall(
        "request_membership",
        async () =>
          await runWithClient(
            db,
            async (tx) => await requestMembershipInTransaction(tx, input)
          )
      ),

    decideMembership: (input) =>
      Effect.gen(function* decideMembershipEffect() {
        const result = yield* Effect.tryPromise({
          catch: membershipDecisionError,
          try: async () =>
            await runWithClient(
              db,
              async (tx) => await decideMembershipInTransaction(tx, input)
            ),
        });

        return yield* decode("decide_membership", result);
      }),

    getCompany: (id, viewer) =>
      dbResultCall("read_company", async () => {
        const record = await db.company.findFirst({
          select:
            viewer.role === "company_representative"
              ? internalCompanySelect
              : companySelect,
          where: { ...companyWhereFor(viewer), archivedAt: null, slug: id },
        });

        if (record === null) {
          return Result.succeed(null);
        }

        return toCompanyDetail(record);
      }),

    listCompanies: (query) =>
      dbResultCall("read_companies", async () => {
        const rows = await db.company.findMany({
          orderBy: { registeredName: "asc" },
          select:
            query.companyId === undefined
              ? companySelect
              : internalCompanySelect,
          where: {
            AND: [companiesWhere(query), companyWhereFor(query.viewer)],
          },
        });

        return Result.all(rows.map((row) => toCompanyRow(row)));
      }),

    listMemberships: (query) =>
      dbResultCall("read_memberships", async () => {
        const rows = await db.employerClaim.findMany({
          orderBy: { createdAt: "desc" },
          select: claimSelect,
          where: claimsWhere(query),
        });

        const decoded = Result.all(rows.map((row) => toMembershipRow(row)));

        return pipe(
          decoded,
          Result.map((values) => {
            const search = query.search.trim().toLocaleLowerCase("en-PH");

            return values.filter(
              (row) =>
                search.length === 0 ||
                row.companyName.toLocaleLowerCase("en-PH").includes(search) ||
                row.userName.toLocaleLowerCase("en-PH").includes(search)
            );
          })
        );
      }),

    resubmitCompany: (input) =>
      dbResultCall(
        "resubmit_company",
        async () =>
          await runWithClient(db, async (tx) => {
            const company = await tx.company.findFirst({
              select: companySelect,
              where: { archivedAt: null, slug: input.companyId },
            });

            if (company === null) {
              throw organizationsNotFoundError("company");
            }

            const decodedResult = decodeRowResult(companyRecordSchema, company);

            if (Result.isFailure(decodedResult)) {
              return Result.fail(decodedResult.failure);
            }

            const decodedCompany = decodedResult.success;

            if (
              resubmitTransition(
                companyStatusToDomain(decodedCompany.status)
              ) === null ||
              (await tx.registrationVersion.findFirst({
                where: { companyId: decodedCompany.id },
                select: { id: true },
              }))
            ) {
              throw organizationsConflictError("company_not_rejected");
            }

            const updated = await tx.company.update({
              data: {
                address: input.company.address,
                contactEmail: input.company.contactEmail,
                description: input.company.description,
                industry: input.company.industry,
                registeredName: input.company.name,
                status: "pending_verification",
                statusReason: null,
                website: input.company.website,
              },
              select: companySelect,
              where: { id: decodedCompany.id },
            });

            const auditEvents: AuditInput[] = [
              {
                action: "company.resubmit",
                actorId: input.actorId,
                actorRole: input.actorRole,
                outcome: "done",
                targetId: decodedCompany.slug,
                targetType: "company",
              },
            ];

            return Result.map(toCompanyDetail(updated), (detail) => ({
              auditEvents,
              company: detail,
            }));
          })
      ),

    signupEmployer: (input) =>
      dbResultCall(
        "create_company",
        async () =>
          await runWithClient(db, async (tx) => {
            const actorId = employerActorIdFor(input.actorId);

            const accountRow = await tx.user.findUnique({
              select: { institutionId: true },
              where: { id: actorId },
            });

            const institutionResult = await employerInstitutionFor(
              tx,
              accountRow
            );

            if (Result.isFailure(institutionResult)) {
              return Result.fail(institutionResult.failure);
            }

            const companyResult = decodeRowResult(
              idSlugRowSchema,
              await tx.company.create({
                data: {
                  address: input.company.address,
                  contactEmail: input.company.contactEmail,
                  contactPhone: "",
                  description: input.company.description,
                  employerUserId: actorId,
                  industry: input.company.industry,
                  institutionId: institutionResult.success,
                  registeredName: input.company.name,
                  slug: companySlug(input.company.name),
                  source: "employer_registered",
                  status: "draft",
                  submittedById: actorId,
                  website: input.company.website,
                },
                select: { id: true, slug: true },
              })
            );

            if (Result.isFailure(companyResult)) {
              return Result.fail(companyResult.failure);
            }

            const company = companyResult.success;

            await tx.companyRepresentative.create({
              data: {
                companyId: company.id,
                email: input.company.contactEmail,
                fullName: input.company.contactName,
                slug: randomUUID(),
                userId: actorId,
              },
            });

            return Result.succeed({
              auditEvents: [
                {
                  action: "company.signup",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  outcome: "done",
                  targetId: company.slug,
                  targetType: "company",
                },
              ] satisfies AuditInput[],
              companyId: company.slug,
              membershipId: company.slug,
            });
          })
      ),

    registerEmployer: (input) =>
      dbResultCall(
        "create_company",
        async () =>
          await runWithClient(db, async (tx) => {
            const actorId = employerActorIdFor(input.actorId);

            const accountRow = await tx.user.findUnique({
              select: { institutionId: true },
              where: {
                id: actorId,
                role: { in: ["student", "company_representative"] },
              },
            });

            if (accountRow === null) {
              throw organizationsValidationError("employer_account_invalid");
            }

            const institutionResult = await employerInstitutionFor(
              tx,
              accountRow
            );

            if (Result.isFailure(institutionResult)) {
              return Result.fail(institutionResult.failure);
            }

            const companyResult = decodeRowResult(
              idSlugRowSchema,
              await tx.company.create({
                data: {
                  address: input.company.address,
                  contactEmail: input.company.contactEmail,
                  contactPhone: "",
                  description: input.company.description,
                  employerUserId: actorId,
                  industry: input.company.industry,
                  institutionId: institutionResult.success,
                  registeredName: input.company.name,
                  slug: companySlug(input.company.name),
                  source: "employer_registered",
                  status: "draft",
                  submittedById: actorId,
                  website: input.company.website,
                },
                select: { id: true, slug: true },
              })
            );

            if (Result.isFailure(companyResult)) {
              return Result.fail(companyResult.failure);
            }

            const company = companyResult.success;

            await tx.companyRepresentative.create({
              data: {
                companyId: company.id,
                email: input.company.contactEmail,
                fullName: input.company.contactName,
                slug: randomUUID(),
                userId: actorId,
              },
            });

            await tx.user.update({
              data: {
                role: DatabaseUserRole.company_representative,
                institutionId: institutionResult.success,
              },
              where: { id: actorId },
            });

            return Result.succeed({
              auditEvents: [
                {
                  action: "company.signup",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  outcome: "done",
                  targetId: company.slug,
                  targetType: "company",
                },
              ] satisfies AuditInput[],
              companyId: company.slug,
              membershipId: company.slug,
            });
          })
      ),
  }) satisfies OrganizationsRepositoryPort;

const runOnRepository = <A, E>(
  use: (repository: OrganizationsRepositoryPort) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createOrganizationsRepositoryFor(db)));

export const createPrismaOrganizationsRepository = () => {
  const repository: OrganizationsRepositoryPort = {
    actorIsActiveEmployer: (input) =>
      runOnRepository((repo) => repo.actorIsActiveEmployer(input)),
    archiveCompany: (input) =>
      runOnRepository((repo) => repo.archiveCompany(input)),
    getRepresentativeCompanyProfile: (input) =>
      runOnRepository((repo) => repo.getRepresentativeCompanyProfile(input)),
    updateCompanyProfile: (input) =>
      runOnRepository((repo) => repo.updateCompanyProfile(input)),
    getCompanyLifecycle: (input) =>
      runOnRepository((repo) => repo.getCompanyLifecycle(input)),
    companyReportFacts: (input) =>
      runOnRepository((repo) => repo.companyReportFacts(input)),
    listCompanyLifecycle: (input) =>
      runOnRepository((repo) => repo.listCompanyLifecycle(input)),
    restoreCompany: (input) =>
      runOnRepository((repo) => repo.restoreCompany(input)),
    completeEvidenceRestoration: (input) =>
      runOnRepository((repo) => repo.completeEvidenceRestoration(input)),
    decideMembership: (input) =>
      runOnRepository((repo) => repo.decideMembership(input)),
    findCompaniesByAddress: (input) =>
      runOnRepository((repo) => repo.findCompaniesByAddress(input)),
    getCompany: (id, viewer) =>
      runOnRepository((repo) => repo.getCompany(id, viewer)),
    listCompanies: (query) =>
      runOnRepository((repo) => repo.listCompanies(query)),
    listCompanyPlacements: (input) =>
      runOnRepository((repo) => repo.listCompanyPlacements(input)),
    listMemberships: (query) =>
      runOnRepository((repo) => repo.listMemberships(query)),
    listOwnMemberships: (input) =>
      runOnRepository((repo) => repo.listOwnMemberships(input)),
    membershipIsActive: (input) =>
      runOnRepository((repo) => repo.membershipIsActive(input)),
    registerEmployer: (input) =>
      runOnRepository((repo) => repo.registerEmployer(input)),
    requestMembership: (input) =>
      runOnRepository((repo) => repo.requestMembership(input)),
    resubmitCompany: (input) =>
      runOnRepository((repo) => repo.resubmitCompany(input)),
    signupEmployer: (input) =>
      runOnRepository((repo) => repo.signupEmployer(input)),
  };

  return repository;
};
