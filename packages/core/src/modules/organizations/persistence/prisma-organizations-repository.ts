import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import type {
  CompanyDetail,
  CompanyRow,
  MembershipRow,
  MoaDetail,
  MoaRow,
  OrganizationsRepositoryShape,
} from "../application/ports/organizations-repository";
import {
  companyTransition,
  membershipTransition,
  moaTransition,
} from "../domain/company-policy";
import type {
  CompanyDecision,
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
  MoaDecision,
  MoaStatus,
} from "../domain/company-policy";

const toCompanyRow = (row: {
  id: string;
  industry: string;
  name: string;
  status: CompanyStatus;
  _count: {
    memberships: number;
    moas: number;
    placements: number;
    postings: number;
  };
}): CompanyRow => ({
  accreditation: null,
  activePlacements: row._count.placements,
  id: row.id,
  industry: row.industry,
  members: row._count.memberships,
  moaStatus: null,
  name: row.name,
  postings: row._count.postings,
  status: row.status,
});

export const createPrismaOrganizationsRepository = (
  db: Database
): OrganizationsRepositoryShape => ({
  decideCompany: (input: {
    actorId: string;
    companyId: string;
    decision: CompanyDecision;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not update the company."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.company.findUnique({
            where: { id: input.companyId },
          });
          if (!current) {
            throw notFoundError("Company not found.");
          }
          const next = companyTransition(
            current.status as CompanyStatus,
            input.decision
          );
          if (!next) {
            throw conflictError("This decision does not fit the status.");
          }
          const data: Record<string, unknown> = { status: next };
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
            data.suspensionReason = null;
          }
          const updated = await tx.company.update({
            data,
            where: { id: input.companyId },
          });
          await tx.auditEvent.create({
            data: {
              action: `company_account.${input.decision}d`,
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason || null,
              targetId: input.companyId,
              targetType: "company",
            },
          });
          return {
            accreditation: null,
            activePlacements: 0,
            address: updated.address,
            contactEmail: updated.contactEmail,
            contactName: updated.contactName,
            description: updated.description,
            id: updated.id,
            industry: updated.industry,
            members: 0,
            moaStatus: null,
            name: updated.name,
            postings: 0,
            rejectionReason: updated.rejectionReason,
            status: updated.status as CompanyStatus,
            suspensionReason: updated.suspensionReason,
            website: updated.website,
          } satisfies CompanyDetail;
        }),
    }),

  decideMembership: (input: {
    actorId: string;
    decision: MembershipDecision;
    membershipId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }
        return databaseError("Could not update the membership.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.companyMembership.findUnique({
            include: { company: { select: { name: true } } },
            where: { id: input.membershipId },
          });
          if (!current) {
            throw notFoundError("Membership not found.");
          }
          const next = membershipTransition(
            current.status as MembershipStatus,
            input.decision
          );
          if (!next) {
            throw conflictError("This decision does not fit the status.");
          }
          const updated = await tx.companyMembership.update({
            data: {
              decidedAt: new Date(),
              decidedById: input.actorId,
              reason: input.reason || null,
              status: next,
            },
            where: { id: input.membershipId },
          });
          await tx.auditEvent.create({
            data: {
              action: `company_membership.${input.decision}d`,
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason || null,
              targetId: input.membershipId,
              targetType: "company_membership",
            },
          });
          return {
            companyName: current.company.name,
            decidedAt: updated.decidedAt?.toISOString() ?? null,
            id: updated.id,
            reason: updated.reason,
            requestedAt: updated.requestedAt.toISOString(),
            status: updated.status as MembershipStatus,
            userId: updated.userId,
          } satisfies MembershipRow;
        }),
    }),

  decideMoa: (input: {
    actorId: string;
    decision: MoaDecision;
    moaId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }
        return databaseError("Could not update the MOA.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.mOA.findUnique({
            include: { company: { select: { name: true } } },
            where: { id: input.moaId },
          });
          if (!current) {
            throw notFoundError("MOA not found.");
          }
          const next = moaTransition(
            current.status as MoaStatus,
            input.decision
          );
          if (!next) {
            throw conflictError("This decision does not fit the status.");
          }
          const updated = await tx.mOA.update({
            data: {
              approvedAt: input.decision === "approve" ? new Date() : null,
              approvedById: input.decision === "approve" ? input.actorId : null,
              rejectionReason:
                input.decision === "reject" ? input.reason : null,
              status: next,
            },
            where: { id: input.moaId },
          });
          await tx.auditEvent.create({
            data: {
              action: `moa.${input.decision}d`,
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason || null,
              targetId: input.moaId,
              targetType: "moa",
            },
          });
          return {
            companyId: updated.companyId,
            companyName: current.company.name,
            endsAt: updated.endsAt.toISOString(),
            id: updated.id,
            rejectionReason: updated.rejectionReason,
            startsAt: updated.startsAt.toISOString(),
            status: updated.status as MoaStatus,
            uploadedBy: updated.approvedById ?? updated.companyId,
          } satisfies MoaDetail;
        }),
    }),

  getCompany: (id: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the company."),
      try: () =>
        db.company.findUnique({
          include: {
            _count: {
              select: {
                memberships: true,
                moas: true,
                placements: true,
                postings: true,
              },
            },
          },
          where: { id },
        }),
    }).pipe(
      Effect.map((row) =>
        row === null
          ? null
          : ({
              accreditation: null,
              activePlacements: row._count.placements,
              address: row.address,
              contactEmail: row.contactEmail,
              contactName: row.contactName,
              description: row.description,
              id: row.id,
              industry: row.industry,
              members: row._count.memberships,
              moaStatus: null,
              name: row.name,
              postings: row._count.postings,
              rejectionReason: row.rejectionReason,
              status: row.status as CompanyStatus,
              suspensionReason: row.suspensionReason,
              website: row.website,
            } satisfies CompanyDetail)
      )
    ),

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
          : ({
              companyId: row.companyId,
              companyName: row.company.name,
              endsAt: row.endsAt.toISOString(),
              id: row.id,
              rejectionReason: row.rejectionReason,
              startsAt: row.startsAt.toISOString(),
              status: row.status as MoaStatus,
              uploadedBy: row.approvedById ?? row.companyId,
            } satisfies MoaDetail)
      )
    ),

  listCompanies: (query: { search: string; status?: CompanyStatus }) => {
    const search = query.search.trim();
    return Effect.tryPromise({
      catch: () => databaseError("Could not read companies."),
      try: () =>
        db.company.findMany({
          include: {
            _count: {
              select: {
                memberships: true,
                moas: true,
                placements: true,
                postings: true,
              },
            },
          },
          orderBy: { name: "asc" },
          take: 100,
          where: {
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

  listMemberships: (query: { search: string; status?: MembershipStatus }) => {
    const search = query.search.trim();
    return Effect.tryPromise({
      catch: () => databaseError("Could not read memberships."),
      try: () =>
        db.companyMembership.findMany({
          include: { company: { select: { name: true } } },
          orderBy: { requestedAt: "desc" },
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
                    { userId: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {}),
          },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows.map(
          (row) =>
            ({
              companyName: row.company.name,
              decidedAt: row.decidedAt?.toISOString() ?? null,
              id: row.id,
              reason: row.reason,
              requestedAt: row.requestedAt.toISOString(),
              status: row.status as MembershipStatus,
              userId: row.userId,
            }) satisfies MembershipRow
        )
      )
    );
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
    }).pipe(
      Effect.map((rows) =>
        rows.map(
          (row) =>
            ({
              companyName: row.company.name,
              endsAt: row.endsAt.toISOString(),
              id: row.id,
              startsAt: row.startsAt.toISOString(),
              status: row.status as MoaStatus,
              uploadedBy: row.approvedById ?? row.companyId,
            }) satisfies MoaRow
        )
      )
    );
  },
});
