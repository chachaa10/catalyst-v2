import type { Database } from "@catalyst-v2/db";
import type {
  CompanyStatus as DbCompanyStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  CompanyManagerOption,
  VerificationCaseDetail,
  VerificationCaseRow,
  VerificationRepository as VerificationRepositoryKey,
} from "@core/modules/verification/application/ports/verification-repository";
import type { VerificationStatus } from "@core/modules/verification/domain/case-policy";
import {
  canAssignCase,
  canReopenCase,
  caseAgeDays,
} from "@core/modules/verification/domain/case-policy";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { DateTime, Effect } from "effect";

import {
  companyFactsSelect,
  findCompanyBySlug,
  latestReviewerId,
} from "./prisma-recruitment-review-guards.js";
import type {
  CompanyFacts,
  ReviewClient,
} from "./prisma-recruitment-review-guards.js";

type VerificationRepositoryPort = typeof VerificationRepositoryKey.Service;

const asAppError = (cause: unknown, fallback: string) =>
  cause instanceof AppError ? cause : databaseError(fallback);

const statusOf = (company: CompanyFacts): VerificationStatus => {
  if (company.status === "verified") {
    return "approved";
  }

  if (company.status === "rejected") {
    return "rejected";
  }

  if (company.status === "suspended") {
    return "rejected";
  }

  if (company.status === "pending_verification") {
    return "submitted";
  }

  if (company.status === "needs_revision") {
    return "submitted";
  }

  if (company.status === "draft") {
    return "draft";
  }

  return "closed_unapproved";
};

const companyStatusesFor = (status: VerificationStatus): DbCompanyStatus[] => {
  if (status === "approved") {
    return ["verified"];
  }

  if (status === "rejected") {
    return ["rejected", "suspended"];
  }

  if (status === "submitted") {
    return ["pending_verification", "needs_revision"];
  }

  if (status === "draft") {
    return ["draft"];
  }

  return ["inactive", "archived"];
};

const decisionDateOf = (company: CompanyFacts) => {
  if (company.verifiedAt !== null) {
    return company.verifiedAt;
  }

  if (company.suspendedAt !== null) {
    return company.suspendedAt;
  }

  if (statusOf(company) === "rejected" || company.statusReason !== null) {
    return company.updatedAt;
  }

  return null;
};

interface DerivedCase {
  company: CompanyFacts;
  reviewerId: bigint | null;
  reviewerName: string | null;
}

const deriveCase = async (
  db: ReviewClient,
  company: CompanyFacts,
  names: ReadonlyMap<string, string>
) => {
  const reviewerId = await latestReviewerId(db, company.id);

  return {
    company,
    reviewerId,
    reviewerName:
      reviewerId === null ? null : (names.get(String(reviewerId)) ?? null),
  };
};

const namesForReviewers = async (
  db: ReviewClient,
  companies: readonly CompanyFacts[]
) => {
  const ids = new Set<bigint>();

  for (const company of companies) {
    const reviewerId = await latestReviewerId(db, company.id);

    if (reviewerId !== null) {
      ids.add(reviewerId);
    }
  }

  if (ids.size === 0) {
    return new Map<string, string>();
  }

  const rows = await db.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: [...ids] } },
  });

  return new Map(rows.map((row) => [String(row.id), row.name]));
};

const toRow = (derived: DerivedCase, now: Date): VerificationCaseRow => {
  const { company } = derived;
  const status = statusOf(company);
  const decisionDate = decisionDateOf(company);

  return {
    ageDays: caseAgeDays(company.createdAt, now),
    company_managerId:
      derived.reviewerId === null ? null : String(derived.reviewerId),
    company_managerName: derived.reviewerName,
    companyId: company.slug,
    companyName: company.registeredName,
    decisionDate: decisionDate?.toISOString() ?? null,
    id: company.slug,
    programCode: "",
    status,
    submittedAt: status === "draft" ? null : company.createdAt.toISOString(),
    termCode: "",
  };
};

const toDetail = (
  derived: DerivedCase,
  now: Date,
  extra?: { reopenedAt: string | null; reopenedById: string | null }
): VerificationCaseDetail => ({
  ...toRow(derived, now),
  decisionReason: derived.company.statusReason,
  programId: "",
  reopenedAt: extra?.reopenedAt ?? null,
  reopenedById: extra?.reopenedById ?? null,
  termId: "",
});

const visibleToManager = (
  derived: DerivedCase,
  managerId: string | undefined
) => {
  if (managerId === undefined || managerId === "") {
    return true;
  }

  const status = statusOf(derived.company);

  if (derived.reviewerId !== null && String(derived.reviewerId) === managerId) {
    return true;
  }

  return (
    derived.reviewerId === null &&
    (status === "submitted" || status === "draft")
  );
};

const requireCompany = async (db: ReviewClient, slug: string) => {
  const company = await findCompanyBySlug(db, slug);

  if (company === null) {
    throw notFoundError("Case not found.");
  }

  return company;
};

const managerNameFor = async (
  db: Pick<Database, "user">,
  managerId: string
) => {
  const numericId = toBigIntId(managerId);

  if (numericId === null) {
    return null;
  }

  const manager = await db.user.findUnique({
    select: { name: true },
    where: { id: numericId },
  });

  return manager?.name ?? null;
};

const transientDetail = async (
  db: ReviewClient,
  company: CompanyFacts,
  managerId: string | null,
  now: Date,
  extra?: { reopenedAt: string | null; reopenedById: string | null }
) => {
  const reviewerId = await latestReviewerId(db, company.id);

  const detail = toDetail(
    { company, reviewerId, reviewerName: null },
    now,
    extra
  );

  if (managerId === null) {
    return detail;
  }

  return {
    ...detail,
    company_managerId: managerId,
    company_managerName: await managerNameFor(db, managerId),
  };
};

export const createPrismaVerificationRepository = (db: Database) =>
  ({
    assignCase: (input: {
      actorId: string;
      actorRole: string;
      company_managerId: string;
      caseId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not assign the case."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await requireCompany(tx, input.caseId);

            if (!canAssignCase(statusOf(company))) {
              throw conflictError("The case is not submitted.");
            }

            await appendAuditRow(tx, {
              action: "case.assign",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { company_managerId: input.company_managerId },
              outcome: "done",
              targetId: company.slug,
              targetType: "company",
            });

            return await transientDetail(
              tx,
              company,
              input.company_managerId,
              new Date()
            );
          }),
      }),

    closeCasesForTerm: (_termId: string) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not close the cases."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const companies = await tx.company.findMany({
              orderBy: { createdAt: "asc" },
              select: companyFactsSelect,
              where: {
                archivedAt: null,
                status: {
                  in: ["draft", "pending_verification", "needs_revision"],
                },
              },
            });

            for (const company of companies) {
              await appendAuditRow(tx, {
                action: "case.close",
                actorId: null,
                actorRole: null,
                outcome: "done",
                reason: "The term ended before the decision.",
                targetId: company.slug,
                targetType: "company",
              });
            }

            return companies.length;
          }),
      }),

    getCase: (input: { company_managerId?: string }, id: string) =>
      Effect.gen(function* getCaseEffect() {
        const now = yield* DateTime.nowAsDate;

        return yield* Effect.tryPromise({
          catch: () => databaseError("Could not read the case."),
          try: async () => {
            const company = await findCompanyBySlug(db, id);

            if (company === null) {
              return null;
            }

            const names = await namesForReviewers(db, [company]);
            const derived = await deriveCase(db, company, names);

            if (!visibleToManager(derived, input.company_managerId)) {
              return null;
            }

            return toDetail(derived, now);
          },
        });
      }),

    listCompanyManagers: Effect.tryPromise({
      catch: () =>
        databaseError("Could not read the company_manager accounts."),
      try: async () => {
        const rows = await db.user.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true },
          where: {
            archivedAt: null,
            role: "company_manager",
            status: "active",
          },
        });

        return rows.map((row) => ({
          id: String(row.id),
          name: row.name,
        })) satisfies CompanyManagerOption[];
      },
    }),

    listCases: (query: {
      company_managerId?: string;
      search: string;
      status?: VerificationStatus;
    }) =>
      Effect.gen(function* listCasesEffect() {
        const now = yield* DateTime.nowAsDate;

        return yield* Effect.tryPromise({
          catch: () => databaseError("Could not read cases."),
          try: async () => {
            const search = query.search.trim();
            const where: Prisma.CompanyWhereInput = {};

            if (query.status !== undefined) {
              where.status = { in: [...companyStatusesFor(query.status)] };
            }

            if (search !== "") {
              where.registeredName = { contains: search, mode: "insensitive" };
            }

            const companies = await db.company.findMany({
              orderBy: { createdAt: "desc" },
              select: companyFactsSelect,
              take: 100,
              where,
            });

            const names = await namesForReviewers(db, companies);
            const derived: DerivedCase[] = [];

            for (const company of companies) {
              derived.push(await deriveCase(db, company, names));
            }

            const rows: VerificationCaseRow[] = [];

            for (const entry of derived) {
              if (visibleToManager(entry, query.company_managerId)) {
                rows.push(toRow(entry, now));
              }
            }

            return rows;
          },
        });
      }),

    reassignCase: (input: {
      actorId: string;
      actorRole: string;
      company_managerId: string;
      caseId: string;
      reason: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not reassign the case."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await requireCompany(tx, input.caseId);
            const reviewerId = await latestReviewerId(tx, company.id);

            if (!canAssignCase(statusOf(company))) {
              throw conflictError("The case is not submitted.");
            }

            if (
              reviewerId !== null &&
              String(reviewerId) === input.company_managerId
            ) {
              throw validationError(
                "The case already holds this company_manager."
              );
            }

            await appendAuditRow(tx, {
              action: "case.reassign",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                fromCompanyManagerId:
                  reviewerId === null ? null : String(reviewerId),
                toCompanyManagerId: input.company_managerId,
              },
              outcome: "done",
              reason: input.reason,
              targetId: company.slug,
              targetType: "company",
            });

            return await transientDetail(
              tx,
              company,
              input.company_managerId,
              new Date()
            );
          }),
      }),

    reopenCase: (input: {
      actorId: string;
      actorRole: string;
      caseId: string;
      reason: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not reopen the case."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await requireCompany(tx, input.caseId);

            if (!canReopenCase(statusOf(company))) {
              throw conflictError("The case is not rejected.");
            }

            const updated = await tx.company.update({
              data: { status: "pending_verification", statusReason: null },
              select: companyFactsSelect,
              where: { id: company.id },
            });

            const now = new Date();
            await appendAuditRow(tx, {
              action: "case.reopen",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: input.reason,
              targetId: company.slug,
              targetType: "company",
            });

            return await transientDetail(tx, updated, null, now, {
              reopenedAt: now.toISOString(),
              reopenedById: input.actorId,
            });
          }),
      }),
  }) satisfies VerificationRepositoryPort;
