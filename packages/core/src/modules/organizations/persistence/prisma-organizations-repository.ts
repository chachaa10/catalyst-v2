import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import { appendAuditRow } from "../../audit/audit.public";
import type {
  CompanyAccreditation,
  CompanyDetail,
  CompanyProfileInput,
  CompanyRow,
  EmployerSignupResult,
  MembershipRow,
  MoaDetail,
  MoaRow,
  OrganizationsRepositoryShape,
} from "../application/ports/organizations-repository";
import {
  companyTransition,
  membershipTransition,
  moaTransition,
  resubmitTransition,
} from "../domain/company-policy";
import type {
  CompanyDecision,
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
  MoaDecision,
  MoaStatus,
} from "../domain/company-policy";

const companyCounts = {
  memberships: true,
  moas: true,
  placements: true,
  postings: true,
} as const;

/** The accreditation of the latest decided case gives the company row its state. */
const latestAccreditation = {
  orderBy: { decidedAt: "desc" },
  select: { accreditation: { select: { status: true } } },
  take: 1,
  where: { accreditation: { isNot: null } },
} as const;

/** The latest MOA gives the company row its MOA state and end date. */
const latestMoa = {
  orderBy: { endsAt: "desc" },
  select: { endsAt: true, status: true },
  take: 1,
} as const;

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
  moas: { endsAt: Date; status: string }[];
  name: string;
  rejectionReason: string | null;
  status: string;
  suspensionReason: string | null;
  verificationCases: {
    accreditation: { status: string } | null;
  }[];
  website: string | null;
}

const toCompanyRow = (row: CompanyRecord): CompanyRow => {
  const moa = row.moas[0] ?? null;
  const accreditation = row.verificationCases[0]?.accreditation ?? null;
  return {
    accreditation: accreditation
      ? (accreditation.status as CompanyAccreditation)
      : null,
    activePlacements: row._count.placements,
    id: row.id,
    industry: row.industry,
    members: row._count.memberships,
    moaEndsAt: moa ? moa.endsAt.toISOString() : null,
    moaStatus: moa ? (moa.status as MoaStatus) : null,
    name: row.name,
    postings: row._count.postings,
    status: row.status as CompanyStatus,
  };
};

const toCompanyDetail = (row: CompanyRecord): CompanyDetail => ({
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
  row: {
    decidedAt: Date | null;
    id: string;
    reason: string | null;
    requestedAt: Date;
    status: string;
    userId: string;
  },
  companyName: string,
  userName: string
): MembershipRow => ({
  companyName,
  decidedAt: row.decidedAt?.toISOString() ?? null,
  id: row.id,
  reason: row.reason,
  requestedAt: row.requestedAt.toISOString(),
  status: row.status as MembershipStatus,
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
  status: string;
}): MoaRow => ({
  companyName: row.company.name,
  endsAt: row.endsAt.toISOString(),
  id: row.id,
  startsAt: row.startsAt.toISOString(),
  status: row.status as MoaStatus,
  uploadedBy: row.approvedById ?? row.companyId,
});

const isUniqueViolation = (cause: unknown): boolean =>
  cause instanceof Error && (cause as { code?: string }).code === "P2002";

/** A thrown AppError keeps its code. Any other cause is a database failure. */
const asAppError = (cause: unknown, fallback: string): AppError =>
  cause instanceof AppError ? cause : databaseError(fallback);

const textOrNull = (value: string | null): string | null =>
  value && value.trim().length > 0 ? value.trim() : null;

const profileData = (company: CompanyProfileInput) => ({
  address: company.address,
  contactEmail: company.contactEmail,
  contactName: company.contactName,
  description: textOrNull(company.description),
  industry: company.industry,
  name: company.name,
  website: textOrNull(company.website),
});

const decisionData = (
  input: { actorId: string; decision: CompanyDecision; reason: string },
  status: CompanyStatus
): Record<string, unknown> => {
  const data: Record<string, unknown> = { status };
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

const auditActionFor = (decision: CompanyDecision): string =>
  decision === "suspend" || decision === "reinstate"
    ? `company.${decision}`
    : "company.decide";

export const createPrismaOrganizationsRepository = (
  db: Database
): OrganizationsRepositoryShape => ({
  decideCompany: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    decision: CompanyDecision;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not update the company."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.company.findUnique({
            where: { id: input.companyId },
          });
          if (!current) {
            throw notFoundError("Company not found.");
          }
          const status = companyTransition(
            current.status as CompanyStatus,
            input.decision
          );
          if (!status) {
            throw conflictError("This decision does not fit the status.");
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

  decideMembership: (input: {
    actorId: string;
    actorRole: string;
    decision: MembershipDecision;
    membershipId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) =>
        isUniqueViolation(cause)
          ? conflictError("The employer holds an active membership.")
          : asAppError(cause, "Could not update the membership."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.companyMembership.findUnique({
            include: { company: { select: { name: true } } },
            where: { id: input.membershipId },
          });
          if (!current) {
            throw notFoundError("Membership not found.");
          }
          const status = membershipTransition(
            current.status as MembershipStatus,
            input.decision
          );
          if (!status) {
            throw conflictError("This decision does not fit the status.");
          }
          if (status === "active") {
            const active = await tx.companyMembership.findFirst({
              where: {
                NOT: { id: input.membershipId },
                status: "active",
                userId: current.userId,
              },
            });
            if (active) {
              throw conflictError("The employer holds an active membership.");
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
            user?.name ?? updated.userId
          );
        }),
    }),

  decideMoa: (input: {
    actorId: string;
    actorRole: string;
    decision: MoaDecision;
    moaId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not update the MOA."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.mOA.findUnique({
            include: { company: { select: { name: true } } },
            where: { id: input.moaId },
          });
          if (!current) {
            throw notFoundError("MOA not found.");
          }
          const status = moaTransition(
            current.status as MoaStatus,
            input.decision
          );
          if (!status) {
            throw conflictError("This decision does not fit the status.");
          }
          const updated = await tx.mOA.update({
            data: {
              approvedAt: input.decision === "approve" ? new Date() : null,
              approvedById: input.decision === "approve" ? input.actorId : null,
              rejectionReason:
                input.decision === "reject" ? input.reason : null,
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

  getCompany: (id: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the company."),
      try: () =>
        db.company.findUnique({
          include: {
            _count: { select: companyCounts },
            moas: latestMoa,
            verificationCases: latestAccreditation,
          },
          where: { id },
        }),
    }).pipe(Effect.map((row) => (row === null ? null : toCompanyDetail(row)))),

  getMoa: (id: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the MOA."),
      try: () =>
        db.mOA.findUnique({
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
  }) => {
    const search = query.search.trim();
    return Effect.tryPromise({
      catch: () => databaseError("Could not read companies."),
      try: () =>
        db.company.findMany({
          include: {
            _count: { select: companyCounts },
            moas: latestMoa,
            verificationCases: latestAccreditation,
          },
          orderBy: { name: "asc" },
          take: 100,
          where: {
            ...(query.companyId ? { id: query.companyId } : {}),
            ...(query.status ? { status: query.status } : {}),
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: "insensitive" } },
                    { industry: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
        }),
    }).pipe(Effect.map((rows) => rows.map(toCompanyRow)));
  },

  listMemberships: (query: {
    companyId?: string;
    search: string;
    status?: MembershipStatus;
  }) => {
    const search = query.search.trim();
    return Effect.tryPromise({
      catch: () => databaseError("Could not read memberships."),
      try: async () => {
        const rows = await db.companyMembership.findMany({
          include: { company: { select: { name: true } } },
          orderBy: { requestedAt: "desc" },
          take: 100,
          where: {
            ...(query.companyId ? { companyId: query.companyId } : {}),
            ...(query.status ? { status: query.status } : {}),
            ...(search
              ? {
                  OR: [
                    {
                      company: {
                        name: { contains: search, mode: "insensitive" },
                      },
                    },
                    { userId: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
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
            names.get(row.userId) ?? row.userId
          )
        );
      },
    });
  },

  listMoas: (query: { search: string; status?: MoaStatus }) => {
    const search = query.search.trim();
    return Effect.tryPromise({
      catch: () => databaseError("Could not read MOAs."),
      try: () =>
        db.mOA.findMany({
          include: { company: { select: { name: true } } },
          orderBy: { endsAt: "asc" },
          take: 100,
          where: {
            ...(query.status ? { status: query.status } : {}),
            ...(search
              ? {
                  OR: [
                    {
                      company: {
                        name: { contains: search, mode: "insensitive" },
                      },
                    },
                    { approvedById: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
        }),
    }).pipe(Effect.map((rows) => rows.map(toMoaRow)));
  },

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
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.company.findUnique({
            where: { id: input.companyId },
          });
          if (!current) {
            throw notFoundError("Company not found.");
          }
          const status = resubmitTransition(current.status as CompanyStatus);
          if (!status) {
            throw conflictError("Only a rejected company can resubmit.");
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
      try: () =>
        db.$transaction(async (tx) => {
          const company = await tx.company.create({
            data: {
              ...profileData(input.company),
              createdById: input.actorId,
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
});
