import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { Effect } from "effect";

import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import { freeKey, slugify } from "../../../shared/keys";
import { appendAuditRow } from "../../audit/audit.public";
import {
  adminNoticeEvent,
  adminNoticeTemplates,
  appendNoticeOutbox,
} from "../../notifications/notifications.public";
import type {
  CompanyPlacementRow,
  CompanyAccreditation,
  CompanyDetail,
  CompanyProfileInput,
  CompanyRow,
  EmployerSignupResult,
  MembershipRow,
  MoaDetail,
  MoaRow,
  OrganizationsRepositoryShape,
  CompanyViewer,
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

/**
 * The readable key of a new company. The name gives the words, and a number
 * separates two companies that share a name.
 */
const nextCompanySlug = async (
  client: Pick<Database, "company">,
  name: string
): Promise<string> => {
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

/**
 * One membership row with its company name and user name.
 * The caller writes the row inside the transaction, so the names travel back.
 * A missing user record falls back to a readable label, never to its id.
 */
const membershipRowFor = async (
  client: Pick<Database, "user">,
  row: {
    decidedAt: Date | null;
    id: string;
    reason: string | null;
    requestedAt: Date;
    status: string;
    userId: string;
  },
  companyName: string
): Promise<MembershipRow> => {
  const user = await client.user.findUnique({
    select: { name: true },
    where: { id: row.userId },
  });
  return toMembershipRow(row, companyName, user?.name ?? "Unknown employer");
};

/**
 * The companies that one role may read. A student and an adviser reach the
 * company of their own placement. An employer reaches the own membership
 * company. An auditor reaches a request that is open and unclaimed or assigned
 * to the auditor, with no declared conflict.
 */
const companyScopeFor = (viewer: CompanyViewer): Prisma.CompanyWhereInput => {
  if (viewer.role === "student") {
    return {
      placements: { some: { profile: { userId: viewer.userId } } },
    };
  }
  if (viewer.role === "adviser") {
    return { placements: { some: { adviserId: viewer.userId } } };
  }
  if (viewer.role === "employer") {
    return {
      memberships: {
        some: { status: { in: ["active", "pending"] }, userId: viewer.userId },
      },
    };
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
    };
  }
  return {};
};

export const createPrismaOrganizationsRepository = (
  db: Database
): OrganizationsRepositoryShape => ({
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
      try: () =>
        db.company.findMany({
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
        const search = input.search.trim();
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
          where: {
            companyId: input.companyId,
            ...(search
              ? { studentName: { contains: search, mode: "insensitive" } }
              : {}),
          },
        });
        return rows.map((row): CompanyPlacementRow => ({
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
        return Promise.all(
          rows.map((row) => membershipRowFor(db, row, row.company.name))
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
      catch: (cause) => asAppError(cause, "Could not request the membership."),
      try: () =>
        db.$transaction(async (tx) => {
          const company = await tx.company.findUnique({
            select: { id: true, name: true, status: true },
            where: { id: input.companyId },
          });
          if (!company) {
            throw notFoundError("Company not found.");
          }
          if (company.status === "suspended") {
            throw conflictError(
              "The school suspended this company. A membership waits until it returns."
            );
          }
          const existing = await tx.companyMembership.findUnique({
            select: {
              decidedAt: true,
              id: true,
              reason: true,
              requestedAt: true,
              status: true,
              userId: true,
            },
            where: {
              companyId_userId: {
                companyId: company.id,
                userId: input.actorId,
              },
            },
          });
          if (existing?.status === "active") {
            // The employer already acts for the company. Nothing is written.
            return membershipRowFor(tx, existing, company.name);
          }
          if (existing?.status === "pending") {
            throw conflictError(
              "A membership request for this company already waits for the Admin."
            );
          }
          const row = existing
            ? await tx.companyMembership.update({
                data: {
                  decidedAt: null,
                  decidedById: null,
                  reason: null,
                  requestedAt: input.now,
                  status: "pending",
                },
                select: {
                  decidedAt: true,
                  id: true,
                  reason: true,
                  requestedAt: true,
                  status: true,
                  userId: true,
                },
                where: { id: existing.id },
              })
            : await tx.companyMembership.create({
                data: {
                  companyId: company.id,
                  requestedAt: input.now,
                  status: "pending",
                  userId: input.actorId,
                },
                select: {
                  decidedAt: true,
                  id: true,
                  reason: true,
                  requestedAt: true,
                  status: true,
                  userId: true,
                },
              });
          await appendAuditRow(tx, {
            action: existing ? "membership.rerequest" : "membership.request",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { companyId: company.id },
            outcome: "done",
            targetId: row.id,
            targetType: "membership",
          });
          // The Admin decides. The notice holds the names only.
          const admins = await tx.userRoleAssignment.findMany({
            select: { user: { select: { email: true, id: true } } },
            where: { role: "ADMIN", status: "ACTIVE" },
          });
          await Promise.all(
            admins.map((admin) => {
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
              return appendNoticeOutbox(tx, {
                availableAt: input.now,
                payload: event.payload,
              });
            })
          );
          return membershipRowFor(tx, row, company.name);
        }),
    }),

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
            user?.name ?? "Unknown employer"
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

  getCompany: (id: string, viewer: CompanyViewer) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the company."),
      try: () =>
        db.company.findFirst({
          include: {
            _count: { select: companyCounts },
            moas: latestMoa,
            verificationCases: latestAccreditation,
          },
          where: { ...companyScopeFor(viewer), id },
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
            names.get(row.userId) ?? "Unknown employer"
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
});
