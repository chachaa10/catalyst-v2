import { randomUUID } from "node:crypto";

import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/generated";
import type {
  CompanyStatus as DbCompanyStatus,
  EmployerClaimStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  adminNoticeEvent,
  adminNoticeTemplates,
  appendNoticeOutbox,
} from "@core/modules/notifications/notifications.public";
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
import { decodeRow } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import type {
  DatabaseClient,
  TransactionService,
} from "@core/shared/transaction";
import { Effect, Predicate } from "effect";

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
    select: { fullName: true },
    where: { status: "active" },
  },
  slug: true,
  status: true,
  statusReason: true,
  submittedById: true,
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

const toCompanyRow: (recordInput: CompanyRecord) => CompanyRow = (
  recordInput
) => {
  const record = decodeRow(companyRecordSchema, recordInput);

  return {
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
  };
};

const contactNameFor = (record: {
  companyRepresentatives: readonly { fullName: string }[];
}) => record.companyRepresentatives[0]?.fullName ?? "";

const toCompanyDetail: (recordInput: CompanyRecord) => CompanyDetail = (
  recordInput
) => {
  const record = decodeRow(companyRecordSchema, recordInput);

  return {
    ...toCompanyRow(record),
    address: record.address,
    contactEmail: record.contactEmail,
    contactName: contactNameFor(record),
    description: record.description,
    rejectionReason:
      companyStatusToDomain(record.status) === "rejected"
        ? record.statusReason
        : null,
    suspensionReason:
      companyStatusToDomain(record.status) === "suspended"
        ? record.statusReason
        : null,
    website: record.website,
  };
};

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

  if (viewer.role === "employer") {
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

  if (viewer.role === "company_manager" || viewer.role === "admin") {
    return {};
  }

  return { status: "verified" };
};

type ClaimRecord = Prisma.EmployerClaimGetPayload<{
  select: typeof claimSelect;
}>;

const toMembershipRow: (recordInput: ClaimRecord) => MembershipRow = (
  recordInput
) => {
  const record = decodeRow(claimRecordSchema, recordInput);

  return {
    companyName: record.company.registeredName,
    decidedAt: record.decidedAt?.toISOString() ?? null,
    id: record.slug,
    reason: record.reviewReason,
    requestedAt: record.createdAt.toISOString(),
    status: membershipStatusToDomain(record.status),
    userId: String(record.claimant.id),
    userName: record.claimant.name,
  };
};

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

  return decodeRow(claimCompanyRowSchema, company);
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

  return decodeRow(companyRecordSchema, company);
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
        decodeRow(idRowSchema, holder);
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
  const admins = (
    await tx.user.findMany({
      select: { email: true, id: true },
      where: { role: "admin", status: "active" },
    })
  ).map((row) => decodeRow(adminEmailRowSchema, row));

  await Promise.all(
    admins.map(async (admin) => {
      const event = adminNoticeEvent({
        recipient: { email: admin.email, userId: String(admin.id) },
        relatedId: input.claimSlug,
        relatedType: "membership",
        template: adminNoticeTemplates.membershipRequest,
        variables: {
          company: input.companyName,
          employer: input.actorName,
        },
      });

      await appendNoticeOutbox(tx, {
        availableAt: input.now,
        payload: event.payload,
      });
    })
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
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_companies"),
        try: async () => {
          const rows = (
            await db.company.findMany({
              select: { address: true, registeredName: true, slug: true },
              where: {
                address: { contains: input.address, mode: "insensitive" },
                archivedAt: null,
              },
            })
          ).map((row) => decodeRow(addressCompanyRowSchema, row));

          return rows.map((row) => ({
            address: row.address,
            id: row.slug,
            name: row.registeredName,
          }));
        },
      }),

    listCompanyPlacements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_placements"),
        try: async () => {
          const rows = (
            await db.placement.findMany({
              include: {
                company: { select: { registeredName: true } },
                enrollment: { select: { yearLevel: true } },
                program: { select: { abbreviation: true } },
                student: { select: { name: true } },
              },
              orderBy: { confirmedAt: "desc" },
              where: { company: { slug: input.companyId } },
            })
          ).map((row) => decodeRow(companyPlacementRowSchema, row));

          const search = input.search.trim().toLocaleLowerCase("en-PH");

          return rows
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
        },
      }),

    listOwnMemberships: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_memberships"),
        try: async () => {
          const userId = toBigIntId(input.userId);

          if (userId === null) {
            return [];
          }

          const rows = await db.employerClaim.findMany({
            orderBy: { createdAt: "desc" },
            select: claimSelect,
            where: { claimantId: userId },
          });

          return rows.map((row) => toMembershipRow(row));
        },
      }),

    membershipIsActive: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_membership"),
        try: async () => {
          const userId = toBigIntId(input.userId);

          if (userId === null) {
            return false;
          }

          const company = await db.company.findFirst({
            select: { employerUserId: true },
            where: { slug: input.companyId },
          });

          if (
            company !== null &&
            decodeRow(employerUserIdRowSchema, company).employerUserId ===
              userId
          ) {
            return true;
          }

          const claim = await db.employerClaim.findFirst({
            select: { id: true },
            where: {
              claimantId: userId,
              company: { slug: input.companyId },
              status: "approved",
            },
          });

          return claim !== null;
        },
      }),

    requestMembership: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "request_membership"),
        try: async () =>
          await runWithClient(db, async (tx) => {
            const company = await loadClaimCompany(tx, input.companyId);

            const claimantId = toBigIntId(input.actorId);

            const proofRow = await tx.file.findUnique({
              select: { id: true },
              where: { slug: input.proofFileId },
            });

            if (claimantId === null || proofRow === null) {
              throw organizationsValidationError("proof_file_missing");
            }

            const proof = decodeRow(idRowSchema, proofRow);

            const existing = await tx.employerClaim.findFirst({
              select: { id: true, slug: true, status: true },
              where: {
                claimantId,
                companyId: company.id,
                status: { in: ["pending", "needs_revision"] },
              },
            });

            if (existing !== null) {
              decodeRow(pendingClaimRowSchema, existing);
              throw organizationsConflictError("membership_claim_pending");
            }

            const active = await tx.employerClaim.findFirst({
              select: claimSelect,
              where: { claimantId, companyId: company.id, status: "approved" },
            });

            if (active !== null) {
              return toMembershipRow(active);
            }

            const claim = decodeRow(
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

            await appendAuditRow(tx, {
              action: "membership.request",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { companyId: company.slug },
              outcome: "done",
              targetId: claim.slug,
              targetType: "employer_claim",
            });

            await notifyMembershipAdmins(tx, {
              actorName: input.actorName,
              claimSlug: claim.slug,
              companyName: company.registeredName,
              now: input.now,
            });

            return toMembershipRow(claim);
          }),
      }),

    decideCompany: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "decide_company"),
        try: async () =>
          await runWithClient(db, async (tx) => {
            const company = await loadCompanyForDecision(tx, input.companyId);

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

            const companyData = companyDecisionData(
              status,
              input.reason,
              reviewerId
            );

            const updated = decodeRow(
              companyRecordSchema,
              await tx.company.update({
                data: companyData,
                select: companySelect,
                where: { id: company.id },
              })
            );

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
            await appendAuditRow(tx, {
              action: `company.${input.decision}`,
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { reason: input.reason },
              outcome: "done",
              targetId: company.slug,
              targetType: "company",
            });

            return toCompanyDetail(updated);
          }),
      }),

    decideMembership: (input) =>
      Effect.tryPromise({
        catch: membershipDecisionError,
        try: async () =>
          await runWithClient(db, async (tx) => {
            const claim = await tx.employerClaim.findFirst({
              select: { ...claimSelect, companyId: true },
              where: { slug: input.membershipId },
            });

            if (claim === null) {
              throw organizationsNotFoundError("membership");
            }

            const decodedClaim = decodeRow(claimWithCompanyIdSchema, claim);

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

            const updated = decodeRow(
              claimRecordSchema,
              await tx.employerClaim.findFirstOrThrow({
                select: claimSelect,
                where: { id: decodedClaim.id },
              })
            );

            await applyMembershipCompanyEffect(tx, {
              claimantId: decodedClaim.claimant.id,
              companyId: decodedClaim.companyId,
              status,
            });

            await appendAuditRow(tx, {
              action: `membership.${input.decision}`,
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { reason: input.reason },
              outcome: "done",
              targetId: decodedClaim.slug,
              targetType: "employer_claim",
            });

            return toMembershipRow(updated);
          }),
      }),

    getCompany: (id, viewer) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company"),
        try: async () => {
          const record = await db.company.findFirst({
            select: companySelect,
            where: { ...companyWhereFor(viewer), archivedAt: null, slug: id },
          });

          return record === null ? null : toCompanyDetail(record);
        },
      }),

    listCompanies: (query) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_companies"),
        try: async () => {
          const rows = await db.company.findMany({
            orderBy: { registeredName: "asc" },
            select: companySelect,
            where: companiesWhere(query),
          });

          return rows.map((row) => toCompanyRow(row));
        },
      }),

    listMemberships: (query) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_memberships"),
        try: async () => {
          const rows = await db.employerClaim.findMany({
            orderBy: { createdAt: "desc" },
            select: claimSelect,
            where: claimsWhere(query),
          });

          const search = query.search.trim().toLocaleLowerCase("en-PH");

          return rows
            .map((row) => toMembershipRow(row))
            .filter(
              (row) =>
                search.length === 0 ||
                row.companyName.toLocaleLowerCase("en-PH").includes(search) ||
                row.userName.toLocaleLowerCase("en-PH").includes(search)
            );
        },
      }),

    resubmitCompany: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "resubmit_company"),
        try: async () =>
          await runWithClient(db, async (tx) => {
            const company = await tx.company.findFirst({
              select: companySelect,
              where: { archivedAt: null, slug: input.companyId },
            });

            if (company === null) {
              throw organizationsNotFoundError("company");
            }

            const decodedCompany = decodeRow(companyRecordSchema, company);

            if (
              resubmitTransition(
                companyStatusToDomain(decodedCompany.status)
              ) === null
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

            await appendAuditRow(tx, {
              action: "company.resubmit",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              targetId: decodedCompany.slug,
              targetType: "company",
            });

            return toCompanyDetail(updated);
          }),
      }),

    signupEmployer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "create_company"),
        try: async () =>
          await runWithClient(db, async (tx) => {
            const actorId = toBigIntId(input.actorId);

            if (actorId === null) {
              throw organizationsValidationError("employer_account_invalid");
            }

            const accountRow = await tx.user.findUnique({
              select: { institutionId: true },
              where: { id: actorId },
            });

            const account =
              accountRow === null
                ? null
                : decodeRow(accountInstitutionRowSchema, accountRow);

            const fallbackInstitutionRow = await tx.institution.findFirst({
              select: { id: true },
              orderBy: { id: "asc" },
            });

            const fallbackInstitution =
              fallbackInstitutionRow === null
                ? null
                : decodeRow(institutionIdRowSchema, fallbackInstitutionRow);

            const institution =
              account?.institutionId ?? fallbackInstitution?.id;

            if (institution === undefined || institution === null) {
              throw organizationsDatabaseError("institution_missing");
            }

            const company = decodeRow(
              idSlugRowSchema,
              await tx.company.create({
                data: {
                  address: input.company.address,
                  contactEmail: input.company.contactEmail,
                  contactPhone: "",
                  description: input.company.description,
                  employerUserId: actorId,
                  industry: input.company.industry,
                  institutionId: institution,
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

            await tx.companyRepresentative.create({
              data: {
                companyId: company.id,
                email: input.company.contactEmail,
                fullName: input.company.contactName,
                slug: randomUUID(),
                userId: actorId,
              },
            });
            await appendAuditRow(tx, {
              action: "company.signup",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              targetId: company.slug,
              targetType: "company",
            });

            return { companyId: company.slug, membershipId: company.slug };
          }),
      }),

    registerEmployer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "create_company"),
        try: async () =>
          await runWithClient(db, async (tx) => {
            const actorId = toBigIntId(input.actorId);

            if (actorId === null) {
              throw organizationsValidationError("employer_account_invalid");
            }

            const accountRow = await tx.user.findUnique({
              select: { institutionId: true },
              where: { id: actorId },
            });

            if (accountRow === null) {
              throw organizationsValidationError("employer_account_invalid");
            }

            const account = decodeRow(accountInstitutionRowSchema, accountRow);

            const fallbackInstitutionRow = await tx.institution.findFirst({
              select: { id: true },
              orderBy: { id: "asc" },
            });

            const fallbackInstitution =
              fallbackInstitutionRow === null
                ? null
                : decodeRow(institutionIdRowSchema, fallbackInstitutionRow);

            const institution =
              account.institutionId ?? fallbackInstitution?.id;

            if (institution === undefined || institution === null) {
              throw organizationsDatabaseError("institution_missing");
            }

            const company = decodeRow(
              idSlugRowSchema,
              await tx.company.create({
                data: {
                  address: input.company.address,
                  contactEmail: input.company.contactEmail,
                  contactPhone: "",
                  description: input.company.description,
                  employerUserId: actorId,
                  industry: input.company.industry,
                  institutionId: institution,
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
              data: { role: DatabaseUserRole.employer },
              where: { id: actorId },
            });

            await appendAuditRow(tx, {
              action: "company.signup",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              targetId: company.slug,
              targetType: "company",
            });

            return { companyId: company.slug, membershipId: company.slug };
          }),
      }),
  }) satisfies OrganizationsRepositoryPort;

const runOnRepository = <A, E>(
  use: (
    repository: OrganizationsRepositoryPort
  ) => Effect.Effect<A, E, TransactionService>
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
