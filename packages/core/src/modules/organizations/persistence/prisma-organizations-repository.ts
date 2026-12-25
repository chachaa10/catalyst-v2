import { randomUUID } from "node:crypto";

import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/generated";
import type {
  CompanyStatus as DbCompanyStatus,
  EmployerClaimStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { adminNoticeTemplates } from "@core/modules/notifications/notifications.public";
import type { OrganizationsDatabaseReason } from "@core/modules/organizations/application/organizations-errors";
import {
  isOrganizationsError,
  organizationsConflictError,
  organizationsDatabaseError,
  organizationsNotFoundError,
  organizationsValidationError,
} from "@core/modules/organizations/application/organizations-errors";
import type {
  CompanyAccreditation,
  CompanyDetail,
  CompanyRow,
  MembershipRow,
  NoticeEvent,
  OrganizationsRepositoryPort,
} from "@core/modules/organizations/application/ports/organizations-repository";
import type {
  CompanyDecision,
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
} from "@core/modules/organizations/domain/company-policy";
import {
  companyTransition,
  membershipTransition,
  resubmitTransition,
} from "@core/modules/organizations/domain/company-policy";
import { slugify, toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, pipe, Predicate, Result } from "effect";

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

const decisionFor = (decision: CompanyDecision) => {
  if (decision === "approve") {
    return "approved";
  }

  if (decision === "reject") {
    return "rejected";
  }

  if (decision === "suspend") {
    return "suspended";
  }

  return "reactivated";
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

const requireAccountId = (
  userId: string,
  reason: "employer_account_invalid" | "reviewer_account_invalid"
) => {
  const id = toBigIntId(userId);

  if (id === null) {
    throw organizationsValidationError(reason);
  }

  return id;
};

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

const loadCompanyForDecision = async (
  tx: DatabaseClient,
  companyId: string
) => {
  const company = await tx.company.findFirst({
    select: companySelect,
    where: { archivedAt: null, slug: companyId },
  });

  if (company === null) {
    throw organizationsNotFoundError("company");
  }

  return decodeRowResult(companyRecordSchema, company);
};

const databaseStatusForDecision: (
  to: Exclude<CompanyStatus, "pending">
) => DbCompanyStatus = (to) => (to === "approved" ? "verified" : to);

const companyDecisionData = (
  status: DbCompanyStatus,
  reason: string,
  reviewerId: bigint
) => {
  const data = {
    status,
    statusReason: reason.length > 0 ? reason : null,
  };

  if (status === "suspended") {
    return { ...data, suspendedAt: new Date() };
  }

  if (status === "verified") {
    return { ...data, verifiedAt: new Date(), verifiedById: reviewerId };
  }

  return data;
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

const decideCompanyInTransaction = async (
  tx: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["decideCompany"]>[0]
) => {
  const companyResult = await loadCompanyForDecision(tx, input.companyId);

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;

  const from = companyStatusToDomain(company.status);
  const to = companyTransition(from, input.decision);

  if (to === null) {
    throw organizationsConflictError("company_decision_invalid");
  }

  const status = databaseStatusForDecision(to);

  const reviewerId = requireAccountId(
    input.actorId,
    "reviewer_account_invalid"
  );

  const companyData = companyDecisionData(status, input.reason, reviewerId);

  const updatedResult = decodeRowResult(
    companyRecordSchema,
    await tx.company.update({
      data: companyData,
      select: companySelect,
      where: { id: company.id },
    })
  );

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  await tx.companyVerificationReview.create({
    data: {
      companyId: company.id,
      decision: decisionFor(input.decision),
      newStatus: status,
      previousStatus: company.status,
      reason: input.reason.length > 0 ? input.reason : null,
      reviewerId,
      slug: randomUUID(),
    },
  });

  const auditEvents: AuditInput[] = [
    {
      action: `company.${input.decision}`,
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { reason: input.reason },
      outcome: "done",
      targetId: company.slug,
      targetType: "company",
    },
  ];

  return Result.map(toCompanyDetail(updated), (detail) => ({
    auditEvents,
    company: detail,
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

    decideCompany: (input) =>
      dbResultCall(
        "decide_company",
        async () =>
          await runWithClient(
            db,
            async (tx) => await decideCompanyInTransaction(tx, input)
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
          where: companiesWhere(query),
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
    decideCompany: (input) =>
      runOnRepository((repo) => repo.decideCompany(input)),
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
