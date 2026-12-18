import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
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
} from "@core/modules/notifications/notifications.public";
import { appendNoticeOutbox } from "@core/modules/notifications/persistence/prisma-notice-outbox";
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
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { slugify, toBigIntId } from "@core/shared/keys";
import { Effect, Predicate } from "effect";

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

const toCompanyRow: (record: CompanyRecord) => CompanyRow = (record) => ({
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
});

const contactNameFor = (record: CompanyRecord) =>
  record.companyRepresentatives[0]?.fullName ?? "";

const toCompanyDetail: (record: CompanyRecord) => CompanyDetail = (record) => ({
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
});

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

const toMembershipRow: (record: ClaimRecord) => MembershipRow = (record) => ({
  companyName: record.company.registeredName,
  decidedAt: record.decidedAt?.toISOString() ?? null,
  id: record.slug,
  reason: record.reviewReason,
  requestedAt: record.createdAt.toISOString(),
  status: membershipStatusToDomain(record.status),
  userId: String(record.claimant.id),
  userName: record.claimant.name,
});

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

const requireAccountId = (userId: string, message: string) => {
  const id = toBigIntId(userId);

  if (id === null) {
    throw validationError(message);
  }

  return id;
};

const loadClaimCompany = async (
  tx: Prisma.TransactionClient,
  companyId: string
) => {
  const company = await tx.company.findFirst({
    select: { id: true, registeredName: true, slug: true },
    where: { archivedAt: null, slug: companyId },
  });

  if (company === null) {
    throw new Error("Company not found");
  }

  return company;
};

const loadCompanyForDecision = async (
  tx: Prisma.TransactionClient,
  companyId: string
) => {
  const company = await tx.company.findFirst({
    select: companySelect,
    where: { archivedAt: null, slug: companyId },
  });

  if (company === null) {
    throw notFoundError("Company not found.");
  }

  return company;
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
  if (cause instanceof AppError) {
    return cause;
  }

  if (hasPrismaCode(cause, "P2002")) {
    return conflictError(
      "This employer already belongs to another company in this institution."
    );
  }

  return databaseError("Could not decide the membership.");
};

const applyMembershipCompanyEffect = async (
  tx: Prisma.TransactionClient,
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
        throw conflictError(
          "This employer already belongs to another company in this institution."
        );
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
  tx: Prisma.TransactionClient,
  input: {
    actorName: string;
    claimSlug: string;
    companyName: string;
    now: Date;
  }
) => {
  const admins = await tx.user.findMany({
    select: { email: true, id: true },
    where: { role: "admin", status: "active" },
  });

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

export const createPrismaOrganizationsRepository = (db: Database) =>
  ({
    actorIsActiveEmployer: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the account."),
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
        catch: () => databaseError("Could not read the companies."),
        try: async () => {
          const rows = await db.company.findMany({
            select: { address: true, registeredName: true, slug: true },
            where: {
              address: { contains: input.address, mode: "insensitive" },
              archivedAt: null,
            },
          });

          return rows.map((row) => ({
            address: row.address,
            id: row.slug,
            name: row.registeredName,
          }));
        },
      }),

    listCompanyPlacements: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the placements."),
        try: async () => {
          const rows = await db.placement.findMany({
            include: {
              company: { select: { registeredName: true } },
              enrollment: { select: { yearLevel: true } },
              program: { select: { abbreviation: true } },
              student: { select: { name: true } },
            },
            orderBy: { confirmedAt: "desc" },
            where: { company: { slug: input.companyId } },
          });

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
        catch: () => databaseError("Could not read the memberships."),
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

          return rows.map(toMembershipRow);
        },
      }),

    membershipIsActive: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the membership."),
        try: async () => {
          const userId = toBigIntId(input.userId);

          if (userId === null) {
            return false;
          }

          const company = await db.company.findFirst({
            select: { employerUserId: true },
            where: { slug: input.companyId },
          });

          if (company?.employerUserId === userId) {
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
        catch: () => databaseError("Could not request the membership."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await loadClaimCompany(tx, input.companyId);

            const claimantId = toBigIntId(input.actorId);

            const proof = await tx.file.findUnique({
              select: { id: true },
              where: { slug: input.proofFileId },
            });

            if (claimantId === null || proof === null) {
              throw new Error("Attach proof of authority for this company.");
            }

            const existing = await tx.employerClaim.findFirst({
              select: { id: true, slug: true, status: true },
              where: {
                claimantId,
                companyId: company.id,
                status: { in: ["pending", "needs_revision"] },
              },
            });

            if (existing !== null) {
              throw new Error("A claim for this company is already pending.");
            }

            const active = await tx.employerClaim.findFirst({
              select: claimSelect,
              where: { claimantId, companyId: company.id, status: "approved" },
            });

            if (active !== null) {
              return toMembershipRow(active);
            }

            const claim = await tx.employerClaim.create({
              data: {
                claimantId,
                companyId: company.id,
                proofFileId: proof.id,
                slug: randomUUID(),
                status: "pending",
              },
              select: claimSelect,
            });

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
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not decide the company."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await loadCompanyForDecision(tx, input.companyId);

            const from = companyStatusToDomain(company.status);
            const to = companyTransition(from, input.decision);

            if (to === null) {
              throw conflictError("This company cannot take that decision.");
            }

            const status = databaseStatusForDecision(to);

            const reviewerId = requireAccountId(
              input.actorId,
              "The reviewer account is invalid."
            );

            const companyData = companyDecisionData(
              status,
              input.reason,
              reviewerId
            );

            const updated = await tx.company.update({
              data: companyData,
              select: companySelect,
              where: { id: company.id },
            });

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
          await db.$transaction(async (tx) => {
            const claim = await tx.employerClaim.findFirst({
              select: { ...claimSelect, companyId: true },
              where: { slug: input.membershipId },
            });

            if (claim === null) {
              throw notFoundError("Membership not found.");
            }

            const from = membershipStatusToDomain(claim.status);
            const to = membershipTransition(from, input.decision);

            if (to === null) {
              throw conflictError("This membership cannot take that decision.");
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
              where: { id: claim.id },
            });

            const updated = await tx.employerClaim.findFirstOrThrow({
              select: claimSelect,
              where: { id: claim.id },
            });

            await applyMembershipCompanyEffect(tx, {
              claimantId: claim.claimant.id,
              companyId: claim.companyId,
              status,
            });

            await appendAuditRow(tx, {
              action: `membership.${input.decision}`,
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { reason: input.reason },
              outcome: "done",
              targetId: claim.slug,
              targetType: "employer_claim",
            });

            return toMembershipRow(updated);
          }),
      }),

    getCompany: (id, viewer) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the company."),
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
        catch: () => databaseError("Could not read the companies."),
        try: async () => {
          const rows = await db.company.findMany({
            orderBy: { registeredName: "asc" },
            select: companySelect,
            where: companiesWhere(query),
          });

          return rows.map(toCompanyRow);
        },
      }),

    listMemberships: (query) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the memberships."),
        try: async () => {
          const rows = await db.employerClaim.findMany({
            orderBy: { createdAt: "desc" },
            select: claimSelect,
            where: claimsWhere(query),
          });

          const search = query.search.trim().toLocaleLowerCase("en-PH");

          return rows
            .map(toMembershipRow)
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
        catch: () => databaseError("Could not resubmit the company."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await tx.company.findFirst({
              select: companySelect,
              where: { archivedAt: null, slug: input.companyId },
            });

            if (company === null) {
              throw notFoundError("Company not found.");
            }

            if (
              resubmitTransition(companyStatusToDomain(company.status)) === null
            ) {
              throw conflictError(
                "Only a rejected company can be resubmitted."
              );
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
              where: { id: company.id },
            });

            await appendAuditRow(tx, {
              action: "company.resubmit",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              targetId: company.slug,
              targetType: "company",
            });

            return toCompanyDetail(updated);
          }),
      }),

    signupEmployer: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not create the company."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const actorId = toBigIntId(input.actorId);

            if (actorId === null) {
              throw validationError("The employer account is invalid.");
            }

            const account = await tx.user.findUnique({
              select: { institutionId: true },
              where: { id: actorId },
            });

            const fallbackInstitution = await tx.institution.findFirst({
              select: { id: true },
              orderBy: { id: "asc" },
            });

            const institution =
              account?.institutionId ?? fallbackInstitution?.id;

            if (institution === undefined || institution === null) {
              throw databaseError(
                "No institution is available for the company."
              );
            }

            const company = await tx.company.create({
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
            });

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
        catch: (error) =>
          error instanceof AppError
            ? error
            : databaseError("Could not create the company."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const actorId = toBigIntId(input.actorId);

            if (actorId === null) {
              throw validationError("The employer account is invalid.");
            }

            const account = await tx.user.findUnique({
              select: { institutionId: true },
              where: { id: actorId },
            });

            if (account === null) {
              throw validationError("The employer account is invalid.");
            }

            const fallbackInstitution = await tx.institution.findFirst({
              select: { id: true },
              orderBy: { id: "asc" },
            });

            const institution =
              account.institutionId ?? fallbackInstitution?.id;

            if (institution === undefined || institution === null) {
              throw databaseError(
                "No institution is available for the company."
              );
            }

            const company = await tx.company.create({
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
            });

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
