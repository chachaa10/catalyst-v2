import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  adminNoticeEvent,
  adminNoticeTemplates,
  appendNoticeOutbox,
} from "@core/modules/notifications/notifications.public";
import type {
  CompanyAccreditation,
  CompanyProfileInput,
  EmployerSignupResult,
  MoaDetail,
  OrganizationsRepository,
  CompanyViewer,
} from "@core/modules/organizations/application/ports/organizations-repository";
import {
  companyTransition,
  membershipTransition,
  moaTransition,
  resubmitTransition,
} from "@core/modules/organizations/domain/company-policy";
import type {
  CompanyDecision,
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
  MoaDecision,
  MoaStatus,
} from "@core/modules/organizations/domain/company-policy";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "@core/shared/errors";
import { freeKey, slugify } from "@core/shared/keys";
import { Effect } from "effect";

const companyCounts = {
  memberships: true,
  moas: true,
  placements: true,
  postings: true,
} as const;

const latestAccreditation = {
  orderBy: { decidedAt: "desc" },
  select: { accreditation: { select: { status: true } } },
  take: 1,
  where: { accreditation: { isNot: null } },
} as const;

const latestMoa = {
  orderBy: { endsAt: "desc" },
  select: { endsAt: true, status: true },
  take: 1,
} as const;

type TransactionClient = Prisma.TransactionClient;

interface MembershipRecord {
  decidedAt: Date | null;
  id: string;
  reason: string | null;
  requestedAt: Date;
  status: MembershipStatus;
  userId: string;
}

interface CompanyDecisionInput {
  actorId: string;
  actorRole: string;
  companyId: string;
  decision: CompanyDecision;
  reason: string;
}

interface MembershipDecisionInput {
  actorId: string;
  actorRole: string;
  decision: MembershipDecision;
  membershipId: string;
  reason: string;
}

interface MoaDecisionInput {
  actorId: string;
  actorRole: string;
  decision: MoaDecision;
  moaId: string;
  reason: string;
}

interface MembershipRequestInput {
  actorId: string;
  actorName: string;
  actorRole: string;
  companyId: string;
  now: Date;
}

interface CompanyRecord {
  _count: {
    memberships: number;
    moas: number;
    placements: number;
    postings: number;
  };
  address: string;
  contactEmail: string;
  contactName: string;
  description: string | null;
  id: string;
  industry: string;
  moas: { endsAt: Date; status: MoaStatus }[];
  name: string;
  rejectionReason: string | null;
  status: CompanyStatus;
  suspensionReason: string | null;
  verificationCases: {
    accreditation: { status: CompanyAccreditation } | null;
  }[];
  website: string | null;
}

const toCompanyRow = (row: CompanyRecord) => {
  const moa = row.moas[0] ?? null;
  const accreditation = row.verificationCases[0]?.accreditation ?? null;

  return {
    accreditation: accreditation ? accreditation.status : null,
    activePlacements: row._count.placements,
    id: row.id,
    industry: row.industry,
    members: row._count.memberships,
    moaEndsAt: moa ? moa.endsAt.toISOString() : null,
    moaStatus: moa ? moa.status : null,
    name: row.name,
    postings: row._count.postings,
    status: row.status,
  };
};

const toCompanyDetail = (row: CompanyRecord) => ({
  ...toCompanyRow(row),
  address: row.address,
  contactEmail: row.contactEmail,
  contactName: row.contactName,
  description: row.description,
  rejectionReason: row.rejectionReason,
  suspensionReason: row.suspensionReason,
  website: row.website,
});

const toMembershipRow = (
  row: MembershipRecord,
  companyName: string,
  userName: string
) => ({
  companyName,
  decidedAt: row.decidedAt?.toISOString() ?? null,
  id: row.id,
  reason: row.reason,
  requestedAt: row.requestedAt.toISOString(),
  status: row.status,
  userId: row.userId,
  userName,
});

const toMoaRow = (row: {
  approvedById: string | null;
  company: { name: string };
  companyId: string;
  endsAt: Date;
  id: string;
  startsAt: Date;
  status: MoaStatus;
}) => ({
  companyName: row.company.name,
  endsAt: row.endsAt.toISOString(),
  id: row.id,
  startsAt: row.startsAt.toISOString(),
  status: row.status,
  uploadedBy: row.approvedById ?? row.companyId,
});

const isUniqueViolation = (cause: unknown) =>
  cause instanceof Error && "code" in cause && cause.code === "P2002";

const isMembershipStatus = (value: string | null): value is MembershipStatus =>
  value === "pending" || value === "active" || value === "revoked";

const failWith = (failure: AppError) =>
  new Error(failure.message, { cause: failure });

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof Error && cause.cause instanceof AppError) {
    return cause.cause;
  }

  if (cause instanceof AppError) {
    return cause;
  }

  return databaseError(fallback);
};

const textOrNull = (value: string | null) =>
  value !== null && value !== "" && value.trim().length > 0
    ? value.trim()
    : null;

const profileData = (company: CompanyProfileInput) => ({
  address: company.address,
  contactEmail: company.contactEmail,
  contactName: company.contactName,
  description: textOrNull(company.description),
  industry: company.industry,
  name: company.name,
  website: textOrNull(company.website),
});

const nextCompanySlug = async (
  client: Pick<Database, "company">,
  name: string
) => {
  const base = slugify(name);

  const rows = await client.company.findMany({
    select: { slug: true },
    where: { slug: { startsWith: base } },
  });

  return freeKey(
    base,
    rows.map((row) => row.slug)
  );
};

const decisionData = (
  input: { actorId: string; decision: CompanyDecision; reason: string },
  status: CompanyStatus
) => {
  const data: Prisma.CompanyUpdateInput = { status };

  if (input.decision === "approve") {
    data.approvedAt = new Date();
    data.approvedById = input.actorId;
    data.rejectionReason = null;
  }

  if (input.decision === "reject") {
    data.rejectionReason = input.reason;
  }

  if (input.decision === "suspend") {
    data.suspendedAt = new Date();
    data.suspendedById = input.actorId;
    data.suspensionReason = input.reason;
  }

  if (input.decision === "reinstate") {
    data.approvedAt = new Date();
    data.approvedById = input.actorId;
    data.suspendedAt = null;
    data.suspendedById = null;
    data.suspensionReason = null;
  }

  return data;
};

const auditActionFor = (decision: CompanyDecision) =>
  decision === "suspend" || decision === "reinstate"
    ? `company.${decision}`
    : "company.decide";

const membershipRowFor = async (
  client: Pick<Database, "user">,
  row: {
    decidedAt: Date | null;
    id: string;
    reason: string | null;
    requestedAt: Date;
    status: MembershipStatus;
    userId: string;
  },
  companyName: string
) => {
  const user = await client.user.findUnique({
    select: { name: true },
    where: { id: row.userId },
  });

  return toMembershipRow(row, companyName, user?.name ?? "Unknown employer");
};

const companyScopeFor = (viewer: CompanyViewer) => {
  if (viewer.role === "student") {
    return {
      placements: { some: { profile: { userId: viewer.userId } } },
    } satisfies Prisma.CompanyWhereInput;
  }

  if (viewer.role === "adviser") {
    return {
      placements: { some: { adviserId: viewer.userId } },
    } satisfies Prisma.CompanyWhereInput;
  }

  if (viewer.role === "employer") {
    return {
      memberships: {
        some: { status: { in: ["active", "pending"] }, userId: viewer.userId },
      },
    } satisfies Prisma.CompanyWhereInput;
  }

  if (viewer.role === "auditor") {
    return {
      recruitmentReviewRequests: {
        some: {
          conflicts: { none: { auditorId: viewer.userId } },
          OR: [
            { auditorId: viewer.userId },
            { auditorId: null, closedAt: null },
          ],
        },
      },
    } satisfies Prisma.CompanyWhereInput;
  }

  return {} satisfies Prisma.CompanyWhereInput;
};

const membershipFields = {
  decidedAt: true,
  id: true,
  reason: true,
  requestedAt: true,
  status: true,
  userId: true,
} as const;

const requestableCompany = async (tx: TransactionClient, companyId: string) => {
  const company = await tx.company.findUnique({
    select: { id: true, name: true, status: true },
    where: { id: companyId },
  });

  if (!company) {
    throw failWith(notFoundError("Company not found."));
  }

  if (company.status === "suspended") {
    throw failWith(
      conflictError(
        "The school suspended this company. A membership waits until it returns."
      )
    );
  }

  return company;
};

const existingMembership = async (
  tx: TransactionClient,
  companyId: string,
  userId: string
) =>
  await tx.companyMembership.findUnique({
    select: membershipFields,
    where: { companyId_userId: { companyId, userId } },
  });

const pendingMembershipConflict = () =>
  failWith(
    conflictError(
      "A membership request for this company already waits for the Admin."
    )
  );

const openPendingMembership = async (
  tx: TransactionClient,
  existing: MembershipRecord | null,
  companyId: string,
  input: MembershipRequestInput
) =>
  existing
    ? await tx.companyMembership.update({
        data: {
          decidedAt: null,
          decidedById: null,
          reason: null,
          requestedAt: input.now,
          status: "pending",
        },
        select: membershipFields,
        where: { id: existing.id },
      })
    : await tx.companyMembership.create({
        data: {
          companyId,
          requestedAt: input.now,
          status: "pending",
          userId: input.actorId,
        },
        select: membershipFields,
      });

const requestAuditAction = (existing: MembershipRecord | null) =>
  existing ? "membership.rerequest" : "membership.request";

const decidableMembership = async (
  tx: TransactionClient,
  membershipId: string,
  decision: MembershipDecision
) => {
  const current = await tx.companyMembership.findUnique({
    include: { company: { select: { name: true } } },
    where: { id: membershipId },
  });

  if (!current) {
    throw failWith(notFoundError("Membership not found."));
  }

  const status = membershipTransition(current.status, decision);

  if (!isMembershipStatus(status)) {
    throw failWith(conflictError("This decision does not fit the status."));
  }

  const result = { current, status } satisfies {
    current: typeof current;
    status: MembershipStatus;
  };

  return result;
};

const moaUpdateData = (input: MoaDecisionInput) => ({
  approvedAt: input.decision === "approve" ? new Date() : null,
  approvedById: input.decision === "approve" ? input.actorId : null,
  rejectionReason: input.decision === "reject" ? input.reason : null,
});

const placementWhere = (input: { companyId: string; search: string }) => {
  const where: Prisma.PlacementWhereInput = { companyId: input.companyId };
  const search = input.search.trim();

  if (search.length > 0) {
    where.studentName = { contains: search, mode: "insensitive" };
  }

  return where;
};

const companyWhere = (query: {
  companyId?: string;
  search: string;
  status?: CompanyStatus;
}) => {
  const where: Prisma.CompanyWhereInput = {};
  const search = query.search.trim();

  if (query.companyId !== undefined && query.companyId !== "") {
    where.id = query.companyId;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (search.length > 0) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { industry: { contains: search, mode: "insensitive" } },
    ];
  }

  return where;
};

const membershipWhere = (query: {
  companyId?: string;
  search: string;
  status?: MembershipStatus;
}) => {
  const where: Prisma.CompanyMembershipWhereInput = {};
  const search = query.search.trim();

  if (query.companyId !== undefined && query.companyId !== "") {
    where.companyId = query.companyId;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (search.length > 0) {
    where.OR = [
      { company: { name: { contains: search, mode: "insensitive" } } },
      { userId: { contains: search, mode: "insensitive" } },
    ];
  }

  return where;
};

const moaWhere = (query: { search: string; status?: MoaStatus }) => {
  const where: Prisma.MOAWhereInput = {};
  const search = query.search.trim();

  if (query.status) {
    where.status = query.status;
  }

  if (search.length > 0) {
    where.OR = [
      { company: { name: { contains: search, mode: "insensitive" } } },
      { approvedById: { contains: search, mode: "insensitive" } },
    ];
  }

  return where;
};

export const createPrismaOrganizationsRepository = (db: Database) =>
  ({
    actorIsActiveEmployer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the account."),
        try: async () => {
          const assignment = await db.userRoleAssignment.findFirst({
            select: { id: true },
            where: {
              revokedAt: null,
              role: "EMPLOYER",
              user: { deactivatedAt: null },
              userId: input.userId,
            },
          });

          return assignment !== null;
        },
      }),

    findCompaniesByAddress: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the companies."),
        try: async () =>
          await db.company.findMany({
            select: { address: true, id: true, name: true },
            where: {
              address: { equals: input.address.trim(), mode: "insensitive" },
            },
          }),
      }),

    listCompanyPlacements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the placements."),
        try: async () => {
          const rows = await db.placement.findMany({
            orderBy: [{ startsAt: "desc" }],
            select: {
              companyName: true,
              endsAt: true,
              id: true,
              program: { select: { code: true } },
              profile: { select: { yearLevel: true } },
              startsAt: true,
              status: true,
              studentName: true,
              supervisorName: true,
            },
            take: 200,
            where: placementWhere(input),
          });

          return rows.map((row) => ({
            companyName: row.companyName,
            endsAt: row.endsAt.toISOString(),
            id: row.id,
            programCode: row.program.code,
            startedAt: row.startsAt.toISOString(),
            status: row.status,
            studentName: row.studentName,
            supervisorName: row.supervisorName,
            yearLevel: row.profile.yearLevel,
          }));
        },
      }),

    listOwnMemberships: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the memberships."),
        try: async () => {
          const rows = await db.companyMembership.findMany({
            include: { company: { select: { name: true } } },
            orderBy: { requestedAt: "desc" },
            where: { userId: input.userId },
          });

          return await Promise.all(
            rows.map(
              async (row) => await membershipRowFor(db, row, row.company.name)
            )
          );
        },
      }),

    membershipIsActive: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the membership."),
        try: async () => {
          const row = await db.companyMembership.findFirst({
            select: { id: true },
            where: {
              companyId: input.companyId,
              status: "active",
              userId: input.userId,
            },
          });

          return row !== null;
        },
      }),

    requestMembership: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not request the membership."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await requestableCompany(tx, input.companyId);

            const existing = await existingMembership(
              tx,
              company.id,
              input.actorId
            );

            if (existing?.status === "active") {
              return await membershipRowFor(tx, existing, company.name);
            }

            if (existing?.status === "pending") {
              throw pendingMembershipConflict();
            }

            const row = await openPendingMembership(
              tx,
              existing,
              company.id,
              input
            );

            await appendAuditRow(tx, {
              action: requestAuditAction(existing),
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { companyId: company.id },
              outcome: "done",
              targetId: row.id,
              targetType: "membership",
            });

            const admins = await tx.userRoleAssignment.findMany({
              select: { user: { select: { email: true, id: true } } },
              where: { role: "ADMIN", status: "ACTIVE" },
            });

            await Promise.all(
              admins.map(async (admin) => {
                const event = adminNoticeEvent({
                  recipient: { email: admin.user.email, userId: admin.user.id },
                  relatedId: row.id,
                  relatedType: "membership",
                  template: adminNoticeTemplates.membershipRequest,
                  variables: {
                    company: company.name,
                    employer: input.actorName,
                  },
                });

                return await appendNoticeOutbox(tx, {
                  availableAt: input.now,
                  payload: event.payload,
                });
              })
            );

            return await membershipRowFor(tx, row, company.name);
          }),
      }),

    decideCompany: (input: CompanyDecisionInput) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not update the company."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.company.findUnique({
              where: { id: input.companyId },
            });

            if (!current) {
              throw failWith(notFoundError("Company not found."));
            }

            const status = companyTransition(current.status, input.decision);

            if (!status) {
              throw failWith(
                conflictError("This decision does not fit the status.")
              );
            }

            const updated = await tx.company.update({
              data: decisionData(input, status),
              include: {
                _count: { select: companyCounts },
                moas: latestMoa,
                verificationCases: latestAccreditation,
              },
              where: { id: input.companyId },
            });

            await appendAuditRow(tx, {
              action: auditActionFor(input.decision),
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: input.reason,
              targetId: updated.id,
              targetType: "company",
            });

            return toCompanyDetail(updated);
          }),
      }),

    decideMembership: (input: MembershipDecisionInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          isUniqueViolation(cause)
            ? conflictError("The employer holds an active membership.")
            : asAppError(cause, "Could not update the membership."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const { current, status } = await decidableMembership(
              tx,
              input.membershipId,
              input.decision
            );

            if (status === "active") {
              const active = await tx.companyMembership.findFirst({
                where: {
                  NOT: { id: input.membershipId },
                  status: "active",
                  userId: current.userId,
                },
              });

              if (active) {
                throw failWith(
                  conflictError("The employer holds an active membership.")
                );
              }
            }

            const updated = await tx.companyMembership.update({
              data: {
                decidedAt: new Date(),
                decidedById: input.actorId,
                reason: textOrNull(input.reason),
                status,
              },
              where: { id: input.membershipId },
            });

            await appendAuditRow(tx, {
              action: "membership.decide",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: input.reason,
              targetId: updated.id,
              targetType: "membership",
            });

            const user = await tx.user.findUnique({
              select: { name: true },
              where: { id: updated.userId },
            });

            return toMembershipRow(
              updated,
              current.company.name,
              user?.name ?? "Unknown employer"
            );
          }),
      }),

    decideMoa: (input: MoaDecisionInput) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not update the MOA."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.mOA.findUnique({
              include: { company: { select: { name: true } } },
              where: { id: input.moaId },
            });

            if (!current) {
              throw failWith(notFoundError("MOA not found."));
            }

            const status = moaTransition(current.status, input.decision);

            if (!status) {
              throw failWith(
                conflictError("This decision does not fit the status.")
              );
            }

            const updated = await tx.mOA.update({
              data: {
                ...moaUpdateData(input),
                status,
              },
              include: { company: { select: { name: true } } },
              where: { id: input.moaId },
            });

            await appendAuditRow(tx, {
              action: "moa.decide",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: input.reason,
              targetId: updated.id,
              targetType: "moa",
            });

            return {
              ...toMoaRow(updated),
              companyId: updated.companyId,
              rejectionReason: updated.rejectionReason,
            } satisfies MoaDetail;
          }),
      }),

    getCompany: (id: string, viewer: CompanyViewer) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the company."),
        try: async () =>
          await db.company.findFirst({
            include: {
              _count: { select: companyCounts },
              moas: latestMoa,
              verificationCases: latestAccreditation,
            },
            where: { ...companyScopeFor(viewer), id },
          }),
      }).pipe(
        Effect.map((row) => (row === null ? null : toCompanyDetail(row)))
      ),

    getMoa: (id: string) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the MOA."),
        try: async () =>
          await db.mOA.findUnique({
            include: { company: { select: { name: true } } },
            where: { id },
          }),
      }).pipe(
        Effect.map((row) =>
          row === null
            ? null
            : {
                ...toMoaRow(row),
                companyId: row.companyId,
                rejectionReason: row.rejectionReason,
              }
        )
      ),

    listCompanies: (query: {
      companyId?: string;
      search: string;
      status?: CompanyStatus;
    }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read companies."),
        try: async () =>
          await db.company.findMany({
            include: {
              _count: { select: companyCounts },
              moas: latestMoa,
              verificationCases: latestAccreditation,
            },
            orderBy: { name: "asc" },
            take: 100,
            where: companyWhere(query),
          }),
      }).pipe(Effect.map((rows) => rows.map(toCompanyRow))),

    listMemberships: (query: {
      companyId?: string;
      search: string;
      status?: MembershipStatus;
    }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read memberships."),
        try: async () => {
          const rows = await db.companyMembership.findMany({
            include: { company: { select: { name: true } } },
            orderBy: { requestedAt: "desc" },
            take: 100,
            where: membershipWhere(query),
          });

          const userIds = [...new Set(rows.map((row) => row.userId))];

          const users =
            userIds.length === 0
              ? []
              : await db.user.findMany({
                  select: { id: true, name: true },
                  where: { id: { in: userIds } },
                });

          const names = new Map(users.map((user) => [user.id, user.name]));

          return rows.map((row) =>
            toMembershipRow(
              row,
              row.company.name,
              names.get(row.userId) ?? "Unknown employer"
            )
          );
        },
      }),

    listMoas: (query: { search: string; status?: MoaStatus }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read MOAs."),
        try: async () =>
          await db.mOA.findMany({
            include: { company: { select: { name: true } } },
            orderBy: { endsAt: "asc" },
            take: 100,
            where: moaWhere(query),
          }),
      }).pipe(Effect.map((rows) => rows.map(toMoaRow))),

    resubmitCompany: (input: {
      actorId: string;
      actorRole: string;
      company: CompanyProfileInput;
      companyId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) =>
          isUniqueViolation(cause)
            ? conflictError(
                "A company with this name and address already exists."
              )
            : asAppError(cause, "Could not submit the company."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.company.findUnique({
              where: { id: input.companyId },
            });

            if (!current) {
              throw failWith(notFoundError("Company not found."));
            }

            const status = resubmitTransition(current.status);

            if (!status) {
              throw failWith(
                conflictError("Only a rejected company can resubmit.")
              );
            }

            const updated = await tx.company.update({
              data: { ...profileData(input.company), status },
              include: {
                _count: { select: companyCounts },
                moas: latestMoa,
                verificationCases: latestAccreditation,
              },
              where: { id: input.companyId },
            });

            await appendAuditRow(tx, {
              action: "company.resubmit",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: null,
              targetId: updated.id,
              targetType: "company",
            });

            return toCompanyDetail(updated);
          }),
      }),

    signupEmployer: (input: {
      actorId: string;
      actorRole: string;
      company: CompanyProfileInput;
    }) =>
      Effect.tryPromise({
        catch: (cause) =>
          isUniqueViolation(cause)
            ? conflictError(
                "A company with this name and address already exists."
              )
            : asAppError(cause, "Could not create the company."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const slug = await nextCompanySlug(tx, input.company.name);

            const company = await tx.company.create({
              data: {
                ...profileData(input.company),
                createdById: input.actorId,
                slug,
                status: "pending",
              },
            });

            const membership = await tx.companyMembership.create({
              data: {
                companyId: company.id,
                status: "pending",
                userId: input.actorId,
              },
            });

            await appendAuditRow(tx, {
              action: "company.create",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: null,
              targetId: company.id,
              targetType: "company",
            });
            await appendAuditRow(tx, {
              action: "membership.create",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: null,
              targetId: membership.id,
              targetType: "membership",
            });

            return {
              companyId: company.id,
              membershipId: membership.id,
            } satisfies EmployerSignupResult;
          }),
      }),
  }) satisfies Parameters<typeof OrganizationsRepository.of>[0];
