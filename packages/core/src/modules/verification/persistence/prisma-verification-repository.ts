import type { DatabaseClient } from "@catalyst-v2/db";
import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  CompanyManagerOption,
  VerificationCaseDetail,
  VerificationCaseRow,
  VerificationRepository as VerificationRepositoryKey,
} from "@core/modules/verification/application/ports/verification-repository";
import {
  isVerificationError,
  verificationConflictError,
  verificationDatabaseError,
  verificationNotFoundError,
  verificationValidationError,
} from "@core/modules/verification/application/verification-errors";
import type { VerificationDatabaseReason } from "@core/modules/verification/application/verification-errors";
import type { VerificationStatus } from "@core/modules/verification/domain/case-policy";
import {
  canAssignCase,
  canReopenCase,
  caseAgeDays,
} from "@core/modules/verification/domain/case-policy";
import { toBigIntId } from "@core/shared/keys";
import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import { DateTime, Effect, Result } from "effect";
import type { Schema } from "effect";

import {
  companyFactsSelect,
  findCompanyBySlug,
  latestReviewerId,
} from "./prisma-recruitment-review-guards.js";
import type {
  CompanyFacts,
  ReviewClient,
} from "./prisma-recruitment-review-guards.js";
import { audited } from "./verification-audit";
import {
  companyFactsSchema,
  companyReviewerBatchRowSchema,
  latestReopenRowSchema,
  nameRowSchema,
  userIdNameRowSchema,
} from "./verification-row-schemas";

const decode = <A, E>(schema: Schema.Codec<A, E>, row: E) =>
  Result.getOrThrow(decodeRowResult(schema, row));

type VerificationRepositoryPort = typeof VerificationRepositoryKey.Service;

type DbCompanyStatus =
  | "draft"
  | "pending_verification"
  | "needs_revision"
  | "verified"
  | "rejected"
  | "suspended"
  | "inactive"
  | "archived";

const asVerificationError = (
  cause: unknown,
  reason: VerificationDatabaseReason
) =>
  isVerificationError(cause) ? cause : verificationDatabaseError(reason, cause);

const statusOf = (company: CompanyFacts) => {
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

const companyStatusesByStatus: Record<VerificationStatus, DbCompanyStatus[]> = {
  approved: ["verified"],
  closed_unapproved: ["inactive", "archived"],
  draft: ["draft"],
  rejected: ["rejected", "suspended"],
  submitted: ["pending_verification", "needs_revision"],
};

const companyStatusesFor = (status: VerificationStatus) =>
  companyStatusesByStatus[status];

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

const effectiveReviewerId = async (db: ReviewClient, company: CompanyFacts) =>
  company.assignedManagerId ?? (await latestReviewerId(db, company.id));

const reviewerIdsFor = async (
  db: ReviewClient,
  companies: readonly CompanyFacts[]
) => {
  const reviewerIds = new Map<string, bigint | null>();
  const missingManagerCompanyIds: bigint[] = [];

  for (const company of companies) {
    reviewerIds.set(String(company.id), company.assignedManagerId);

    if (company.assignedManagerId === null) {
      missingManagerCompanyIds.push(company.id);
    }
  }

  if (missingManagerCompanyIds.length === 0) {
    return reviewerIds;
  }

  const uniqueCompanyIds = [
    ...new Map(
      missingManagerCompanyIds.map((companyId) => [
        String(companyId),
        companyId,
      ])
    ).values(),
  ];

  const rows = await db.orm.public.CompanyVerificationReview.select(
    "companyId",
    "reviewerId"
  )
    .where((r) => r.companyId.in(uniqueCompanyIds))
    .orderBy((r) => r.createdAt.desc())
    .all();

  const latest = new Map<string, bigint>();

  for (const row of rows) {
    const review = decode(companyReviewerBatchRowSchema, row);
    const key = String(review.companyId);

    if (!latest.has(key)) {
      latest.set(key, review.reviewerId);
    }
  }

  for (const companyId of uniqueCompanyIds) {
    const key = String(companyId);

    reviewerIds.set(key, latest.get(key) ?? null);
  }

  return reviewerIds;
};

const namesForReviewers = async (
  db: ReviewClient,
  reviewerIds: readonly (bigint | null)[]
) => {
  const ids = new Set(
    reviewerIds.filter(
      (reviewerId): reviewerId is bigint => reviewerId !== null
    )
  );

  if (ids.size === 0) {
    return new Map<string, string>();
  }

  const rows = await db.orm.public.User.select("id", "name")
    .where((u) => u.id.in([...ids]))
    .all();

  return new Map(
    rows
      .map((row) => decode(userIdNameRowSchema, row))
      .map((row) => [String(row.id), row.name])
  );
};

const deriveCase = (
  company: CompanyFacts,
  reviewerId: bigint | null,
  names: ReadonlyMap<string, string>
) => ({
  company,
  reviewerId,
  reviewerName:
    reviewerId === null ? null : (names.get(String(reviewerId)) ?? null),
});

const deriveCases = async (
  db: ReviewClient,
  companies: readonly CompanyFacts[]
) => {
  const reviewerIds = await reviewerIdsFor(db, companies);
  const names = await namesForReviewers(db, [...reviewerIds.values()]);

  return companies.map((company) =>
    deriveCase(company, reviewerIds.get(String(company.id)) ?? null, names)
  );
};

const toRow = (derived: DerivedCase, now: Date) => {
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
  } satisfies VerificationCaseRow;
};

const toDetail = (
  derived: DerivedCase,
  now: Date,
  extra?: { reopenedAt: string | null; reopenedById: string | null }
) =>
  ({
    ...toRow(derived, now),
    decisionReason: derived.company.statusReason,
    programId: "",
    reopenedAt: extra?.reopenedAt ?? null,
    reopenedById: extra?.reopenedById ?? null,
    termId: "",
  }) satisfies VerificationCaseDetail;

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
    throw verificationNotFoundError("case_not_found");
  }

  return company;
};

const assignedManagerIdOf = (managerId: string) => {
  const assignedManagerId = toBigIntId(managerId);

  if (assignedManagerId === null) {
    throw verificationValidationError("choose_an_company_manager_account");
  }

  return assignedManagerId;
};

const managerNameFor = async (db: DatabaseClient, managerId: string) => {
  const numericId = toBigIntId(managerId);

  if (numericId === null) {
    return null;
  }

  const manager = await db.orm.public.User.select("name")
    .where({ id: numericId })
    .first();

  return manager === null ? null : decode(nameRowSchema, manager).name;
};

const latestReopenExtra = async (db: ReviewClient, companySlug: string) => {
  const rowInput = await db.orm.public.AuditLog.select("actorId", "createdAt")
    .where({
      action: "case.reopen",
      entitySlug: companySlug,
      entityType: "company",
    })
    .orderBy((a) => a.createdAt.desc())
    .first();

  if (rowInput === null) {
    return { reopenedAt: null, reopenedById: null };
  }

  const row = decode(latestReopenRowSchema, rowInput);

  return {
    reopenedAt: row.createdAt.toISOString(),
    reopenedById: row.actorId === null ? null : String(row.actorId),
  };
};

const transientDetail = async (
  db: ReviewClient,
  company: CompanyFacts,
  managerId: string | null,
  now: Date,
  extra?: { reopenedAt: string | null; reopenedById: string | null }
) => {
  const reviewerId = await effectiveReviewerId(db, company);
  const reopenExtra = extra ?? (await latestReopenExtra(db, company.slug));

  const detail = toDetail(
    {
      company,
      reviewerId,
      reviewerName:
        reviewerId === null
          ? null
          : await managerNameFor(db, String(reviewerId)),
    },
    now,
    reopenExtra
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

const visibleCaseRows = (
  derived: readonly DerivedCase[],
  managerId: string | undefined,
  now: Date
) =>
  derived.flatMap((entry) =>
    visibleToManager(entry, managerId) ? [toRow(entry, now)] : []
  );

const createVerificationRepositoryFor = (db: DatabaseClient) =>
  ({
    assignCase: (input: {
      actorId: string;
      actorRole: string;
      company_managerId: string;
      caseId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_assign_the_case"),
        try: async () =>
          await (async () => {
            const company = await requireCompany(db, input.caseId);

            if (!canAssignCase(statusOf(company))) {
              throw verificationConflictError("the_case_is_not_submitted");
            }

            const assignedManagerId = assignedManagerIdOf(
              input.company_managerId
            );

            const updated = decode(
              companyFactsSchema,
              await db.orm.public.Company.select(...companyFactsSelect)
                .where({ id: company.id })
                .updateFirst({ assignedManagerId })
            );

            return audited(
              await transientDetail(
                db,
                updated,
                input.company_managerId,
                new Date()
              ),
              [
                {
                  action: "case.assign",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  metadata: { company_managerId: input.company_managerId },
                  outcome: "done",
                  targetId: company.slug,
                  targetType: "company",
                },
              ]
            );
          })(),
      }),

    closeCasesForTerm: () =>
      Effect.gen(function* closeCasesForTermEffect() {
        const reason = "could_not_close_the_cases";

        const companyRows = yield* Effect.tryPromise({
          catch: () => verificationDatabaseError(reason),
          try: async () =>
            await db.orm.public.Company.select(...companyFactsSelect)
              .where({ archivedAt: null })
              .where((c) =>
                c.status.in(["draft", "pending_verification", "needs_revision"])
              )
              .orderBy((c) => c.createdAt.asc())
              .all(),
        });

        const companies = yield* liftRowResult(
          Result.all(
            companyRows.map((row) => decodeRowResult(companyFactsSchema, row))
          ),
          (cause) => verificationDatabaseError(reason, cause)
        );

        const auditEvents: AuditInput[] = companies.map((company) => ({
          action: "case.close",
          actorId: null,
          actorRole: null,
          outcome: "done",
          reason: "The term ended before the decision.",
          targetId: company.slug,
          targetType: "company",
        }));

        return audited(companies.length, auditEvents);
      }),

    getCase: (input: { company_managerId?: string }, id: string) =>
      Effect.gen(function* getCaseEffect() {
        const now = yield* DateTime.nowAsDate;

        return yield* Effect.tryPromise({
          catch: () => verificationDatabaseError("could_not_read_the_case"),
          try: async () => {
            const company = await findCompanyBySlug(db, id);

            if (company === null) {
              return null;
            }

            const [derived] = await deriveCases(db, [company]);

            if (
              derived === undefined ||
              !visibleToManager(derived, input.company_managerId)
            ) {
              return null;
            }

            return toDetail(
              derived,
              now,
              await latestReopenExtra(db, company.slug)
            );
          },
        });
      }),

    listCompanyManagers: Effect.gen(function* listCompanyManagersEffect() {
      const reason = "could_not_read_the_company_manager_accounts";

      const rows = yield* Effect.tryPromise({
        catch: () => verificationDatabaseError(reason),
        try: async () =>
          await db.orm.public.User.select("id", "name")
            .where({
              archivedAt: null,
              role: "auditor",
              status: "active",
            })
            .orderBy((u) => u.name.asc())
            .all(),
      });

      return yield* Effect.forEach(
        rows,
        (row) =>
          decodeRowEffect(userIdNameRowSchema, row, (cause) =>
            verificationDatabaseError(reason, cause)
          ).pipe(
            Effect.map(
              (decoded) =>
                ({
                  id: String(decoded.id),
                  name: decoded.name,
                }) satisfies CompanyManagerOption
            )
          ),
        { concurrency: "unbounded" }
      );
    }),

    listCases: (query: {
      company_managerId?: string;
      search: string;
      status?: VerificationStatus;
    }) =>
      Effect.gen(function* listCasesEffect() {
        const now = yield* DateTime.nowAsDate;

        return yield* Effect.tryPromise({
          catch: () => verificationDatabaseError("could_not_read_cases"),
          try: async () => {
            const { status, search: rawSearch } = query;

            const search = rawSearch.trim();

            const companyRows = await db.orm.public.Company.select(
              ...companyFactsSelect
            )
              .with(
                (q) =>
                  status !== undefined &&
                  q.where((c) => c.status.in([...companyStatusesFor(status)]))
              )
              .with(
                (q) =>
                  search !== "" &&
                  q.where((c) => c.registeredName.ilike(`%${search}%`))
              )
              .orderBy((c) => c.createdAt.desc())
              .limit(100)
              .all();

            const companies = companyRows.map((row) =>
              decode(companyFactsSchema, row)
            );

            const derived = await deriveCases(db, companies);

            return visibleCaseRows(derived, query.company_managerId, now);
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
        catch: (cause) =>
          asVerificationError(cause, "could_not_reassign_the_case"),
        try: async () =>
          await (async () => {
            const company = await requireCompany(db, input.caseId);
            const reviewerId = await effectiveReviewerId(db, company);

            if (!canAssignCase(statusOf(company))) {
              throw verificationConflictError("the_case_is_not_submitted");
            }

            if (
              reviewerId !== null &&
              String(reviewerId) === input.company_managerId
            ) {
              throw verificationValidationError(
                "the_case_already_holds_this_company_manager"
              );
            }

            const assignedManagerId = assignedManagerIdOf(
              input.company_managerId
            );

            const updated = decode(
              companyFactsSchema,
              await db.orm.public.Company.select(...companyFactsSelect)
                .where({ id: company.id })
                .updateFirst({ assignedManagerId })
            );

            return audited(
              await transientDetail(
                db,
                updated,
                input.company_managerId,
                new Date()
              ),
              [
                {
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
                },
              ]
            );
          })(),
      }),

    reopenCase: (input: {
      actorId: string;
      actorRole: string;
      caseId: string;
      reason: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_reopen_the_case"),
        try: async () =>
          await (async () => {
            const company = await requireCompany(db, input.caseId);

            if (!canReopenCase(statusOf(company))) {
              throw verificationConflictError("the_case_is_not_rejected");
            }

            const updated = decode(
              companyFactsSchema,
              await db.orm.public.Company.select(...companyFactsSelect)
                .where({ id: company.id })
                .updateFirst({
                  status: "pending_verification",
                  statusReason: null,
                })
            );

            const now = new Date();

            return audited(
              await transientDetail(db, updated, null, now, {
                reopenedAt: now.toISOString(),
                reopenedById: input.actorId,
              }),
              [
                {
                  action: "case.reopen",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  outcome: "done",
                  reason: input.reason,
                  targetId: company.slug,
                  targetType: "company",
                },
              ]
            );
          })(),
      }),
  }) satisfies VerificationRepositoryPort;

const runOnRepository = <A, E>(
  use: (repository: VerificationRepositoryPort) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createVerificationRepositoryFor(db)));

export const createPrismaVerificationRepository = () => {
  const repository: VerificationRepositoryPort = {
    assignCase: (input) => runOnRepository((repo) => repo.assignCase(input)),
    closeCasesForTerm: (termId) =>
      runOnRepository((repo) => repo.closeCasesForTerm(termId)),
    getCase: (input, id) => runOnRepository((repo) => repo.getCase(input, id)),
    listCompanyManagers: runOnRepository((repo) => repo.listCompanyManagers),
    listCases: (query) => runOnRepository((repo) => repo.listCases(query)),
    reassignCase: (input) =>
      runOnRepository((repo) => repo.reassignCase(input)),
    reopenCase: (input) => runOnRepository((repo) => repo.reopenCase(input)),
  };

  return repository;
};
