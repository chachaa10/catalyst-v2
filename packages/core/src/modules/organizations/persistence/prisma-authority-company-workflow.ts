import { randomUUID } from "node:crypto";

import type { OrganizationsDatabaseReason } from "@core/modules/organizations/application/organizations-errors";
import {
  isOrganizationsError,
  organizationsDatabaseError,
} from "@core/modules/organizations/application/organizations-errors";
import type {
  AuthorityCompanyHost,
  AuthorityCompanySummary,
  AuthorityCompanyWorkflowContract,
} from "@core/modules/organizations/application/ports/authority-company-workflow";
import { toBigIntId } from "@core/shared/keys";
import type { Database } from "@catalyst-v2/db";
import { withActiveDatabase } from "@core/shared/transaction";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { Effect } from "effect";

type DatabaseClient = Pick<
  Database,
  "orm" | "sql" | "raw" | "query" | "execute"
>;

const eligibleCompany = (q: ReturnType<DatabaseClient["orm"]["public"]["Company"]["where"]> | DatabaseClient["orm"]["public"]["Company"]) =>
  q.where((x) =>
    and(
      x.archivedAt.isNull(),
      x.mergedIntoId.isNull(),
      x.status.eq("verified"),
      x.suspendedAt.isNull()
    )
  );

const asOrganizationsError = (
  cause: unknown,
  reason: OrganizationsDatabaseReason
) =>
  isOrganizationsError(cause)
    ? cause
    : organizationsDatabaseError(reason, cause);

const onDatabase = <A>(
  reason: OrganizationsDatabaseReason,
  work: (db: DatabaseClient) => Promise<A>
) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: (cause) => asOrganizationsError(cause, reason),
      try: async () => await work(db),
    })
  );

const hostOf = (host: {
  address: string;
  employerUserId: bigint | null;
  id: bigint;
  industry: string;
  recordVersion: number;
  registeredName: string;
  slug: string;
}) =>
  ({
    address: host.address,
    employerUserId:
      host.employerUserId === null ? null : String(host.employerUserId),
    id: String(host.id),
    industry: host.industry,
    recordVersion: host.recordVersion,
    registeredName: host.registeredName,
    slug: host.slug,
  }) satisfies AuthorityCompanyHost;

const summaryOf = (company: {
  address: string;
  id: bigint;
  institutionId: bigint;
  registeredName: string;
  slug: string;
  status: string;
}) =>
  ({
    address: company.address,
    id: String(company.id),
    institutionId: String(company.institutionId),
    registeredName: company.registeredName,
    slug: company.slug,
    status: company.status,
  }) satisfies AuthorityCompanySummary;

const findOwnedCompanyImpl = async (
  db: DatabaseClient,
  input: { institutionId: string | null; userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return null;
  }

  if (input.institutionId === null) {
    const company = await db.orm.public.Company.select(
      "address",
      "id",
      "institutionId",
      "registeredName",
      "slug",
      "status"
    )
      .where({ employerUserId: userId })
      .orderBy((x) => x.id.asc())
      .first();

    return company === null ? null : summaryOf(company);
  }

  const institutionId = toBigIntId(input.institutionId);

  if (institutionId === null) {
    return null;
  }

  const company = await db.orm.public.Company.select(
    "address",
    "id",
    "institutionId",
    "registeredName",
    "slug",
    "status"
  )
    .where({ employerUserId: userId, institutionId })
    .orderBy((x) => x.id.asc())
    .first();

  return company === null ? null : summaryOf(company);
};

const searchVerifiedHostsImpl = async (
  db: DatabaseClient,
  input: { institutionId: string; query: string; unrepresentedOnly: boolean }
) => {
  const institutionId = toBigIntId(input.institutionId);

  if (institutionId === null) {
    return [];
  }

  const query = input.query;

  const hosts = await eligibleCompany(db.orm.public.Company)
    .select(
      "address",
      "employerUserId",
      "id",
      "industry",
      "recordVersion",
      "registeredName",
      "slug"
    )
    .where({ institutionId })
    .with((q) => query !== "" && q.where((x) => x.registeredName.ilike(`%${query}%`)))
    .with((q) => input.unrepresentedOnly && q.where({ employerUserId: null }))
    .orderBy((x) => x.registeredName.asc())
    .limit(20)
    .all();

  return hosts.map(hostOf);
};

const findVerifiedHostByIdImpl = async (
  db: DatabaseClient,
  input: { companyId: string; institutionId: string }
) => {
  const companyId = toBigIntId(input.companyId);
  const institutionId = toBigIntId(input.institutionId);

  if (companyId === null || institutionId === null) {
    return null;
  }

  const host = await eligibleCompany(db.orm.public.Company)
    .select(
      "address",
      "employerUserId",
      "id",
      "industry",
      "recordVersion",
      "registeredName",
      "slug"
    )
    .where({ id: companyId, institutionId })
    .first();

  return host === null ? null : hostOf(host);
};

const lockHost = async (db: DatabaseClient, companyId: bigint) => {
  await db.orm.public.Company.where({ id: companyId }).forUpdate().first();
};

const lockVerifiedHostBySlugImpl = async (
  db: DatabaseClient,
  input: { institutionId: string; slug: string }
) => {
  const institutionId = toBigIntId(input.institutionId);

  if (institutionId === null) {
    return null;
  }

  const candidate = await eligibleCompany(db.orm.public.Company)
    .select("id")
    .where({ institutionId, slug: input.slug })
    .first();

  if (candidate === null) {
    return null;
  }

  await lockHost(db, candidate.id);

  const host = await eligibleCompany(db.orm.public.Company)
    .select(
      "address",
      "employerUserId",
      "id",
      "industry",
      "recordVersion",
      "registeredName",
      "slug"
    )
    .where({ id: candidate.id, institutionId })
    .first();

  return host === null ? null : hostOf(host);
};

const lockVerifiedHostByIdImpl = async (
  db: DatabaseClient,
  input: { companyId: string; institutionId: string }
) => {
  const companyId = toBigIntId(input.companyId);
  const institutionId = toBigIntId(input.institutionId);

  if (companyId === null || institutionId === null) {
    return null;
  }

  await lockHost(db, companyId);

  const host = await eligibleCompany(db.orm.public.Company)
    .select(
      "address",
      "employerUserId",
      "id",
      "industry",
      "recordVersion",
      "registeredName",
      "slug"
    )
    .where({ id: companyId, institutionId })
    .first();

  return host === null ? null : hostOf(host);
};

const findActiveAuthorizedRepresentativeForUserImpl = async (
  db: DatabaseClient,
  input: { userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return false;
  }

  const representative = await db.orm.public.CompanyRepresentative.select("id")
    .where({
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    })
    .first();

  return representative !== null;
};

const findAuthorityRepresentativeImpl = async (
  db: DatabaseClient,
  input: { companyId: string; userId: string }
) => {
  const companyId = toBigIntId(input.companyId);
  const userId = toBigIntId(input.userId);

  if (companyId === null || userId === null) {
    return null;
  }

  const representative = await db.orm.public.CompanyRepresentative.select(
    "fullName",
    "jobTitle"
  )
    .where({
      companyId,
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    })
    .first();

  return representative === null
    ? null
    : {
        fullName: representative.fullName,
        jobTitle: representative.jobTitle,
      };
};

const hasOtherEmployerCompanyImpl = async (
  db: DatabaseClient,
  input: { companyIdExcluding: string; userId: string }
) => {
  const companyId = toBigIntId(input.companyIdExcluding);
  const userId = toBigIntId(input.userId);

  if (companyId === null || userId === null) {
    return false;
  }

  const other = await db.orm.public.Company.select("id")
    .where({ employerUserId: userId })
    .where((x) => x.id.neq(companyId))
    .where((x) => x.status.neq("draft"))
    .first();

  return other !== null;
};

const hasAuthorizedRepresentativeElsewhereImpl = async (
  db: DatabaseClient,
  input: { companyIdExcluding: string; userId: string }
) => {
  const companyId = toBigIntId(input.companyIdExcluding);
  const userId = toBigIntId(input.userId);

  if (companyId === null || userId === null) {
    return false;
  }

  const representative = await db.orm.public.CompanyRepresentative.select("id")
    .where({
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    })
    .where((x) => x.companyId.neq(companyId))
    .first();

  return representative !== null;
};

const detachDraftsImpl = async (
  db: DatabaseClient,
  applicantId: bigint,
  now: Date
) => {
  const drafts = await db.orm.public.Company.select("id")
    .where({ employerUserId: applicantId, status: "draft" })
    .all();

  const draftIds = drafts.map((draft) => draft.id);

  if (draftIds.length === 0) {
    return;
  }

  await db.orm.public.Company.where((x) => x.id.in(draftIds))
    .where({ status: "draft" })
    .updateAndCount({ employerUserId: null });
  await db.orm.public.CompanyRepresentative.where((x) =>
    x.companyId.in(draftIds)
  )
    .where({ status: "active", userId: applicantId })
    .updateAndCount({
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: now,
    });
};

const replaceCompanyRepresentativeImpl = async (
  db: DatabaseClient,
  input: {
    applicantEmail: string;
    applicantId: string;
    applicantName: string;
    companyId: string;
    now: Date;
    previousUserId: string | null;
  }
) => {
  const companyId = toBigIntId(input.companyId);
  const applicantId = toBigIntId(input.applicantId);

  if (companyId === null || applicantId === null) {
    return false;
  }

  const previousId = toBigIntId(input.previousUserId);

  if (input.previousUserId !== null && previousId === null) {
    return false;
  }

  await detachDraftsImpl(db, applicantId, input.now);

  await db.orm.public.CompanyRepresentative.where((x) =>
    or(
      and(
        x.companyId.eq(companyId),
        x.isAuthorizedRepresentative.eq(true),
        x.status.eq("active")
      ),
      ...(previousId === null
        ? []
        : [
            and(
              x.companyId.eq(companyId),
              x.status.eq("active"),
              x.userId.eq(previousId)
            ),
            and(
              x.isAuthorizedRepresentative.eq(true),
              x.status.eq("active"),
              x.userId.eq(previousId)
            ),
          ])
    )
  ).updateAndCount({
    isAuthorizedRepresentative: false,
    status: "replaced",
    validTo: input.now,
  });

  await db.orm.public.CompanyRepresentative.create({
    companyId,
    email: input.applicantEmail.slice(0, 254),
    fullName: input.applicantName.slice(0, 150),
    isAuthorizedRepresentative: true,
    slug: randomUUID(),
    status: "active",
    userId: applicantId,
    validFrom: input.now,
  });

  await db.orm.public.EmployerClaim.where({
    companyId,
    status: "approved",
  }).updateAndCount({ status: "cancelled" });

  if (previousId !== null) {
    await db.orm.public.EmployerClaim.where({
      claimantId: previousId,
      status: "approved",
    }).updateAndCount({ status: "cancelled" });
  }

  return true;
};

const assignCompanyEmployerImpl = async (
  db: DatabaseClient,
  input: { companyId: string; userId: string }
) => {
  const companyId = toBigIntId(input.companyId);
  const userId = toBigIntId(input.userId);

  if (companyId === null || userId === null) {
    return false;
  }

  const updated = await db.orm.public.Company.where({ id: companyId })
    .updateAndCount((c, { fns }) => ({
      employerUserId: userId,
      recordVersion: fns.raw`${c.recordVersion} + 1`.returns("pg/int4@1"),
      vacantAt: null,
      vacancyReason: null,
    }));

  return updated === 1;
};

const completeCompanyAuthorityChangeImpl = async (
  db: DatabaseClient,
  input: { address?: string; companyId: string; registeredName?: string }
) => {
  const companyId = toBigIntId(input.companyId);

  if (companyId === null) {
    return false;
  }

  const address = input.address;
  const registeredName = input.registeredName;

  if (address !== undefined) {
    const updated = await db.orm.public.Company.where({ id: companyId })
      .updateAndCount((c, { fns }) => ({
        address,
        recordVersion: fns.raw`${c.recordVersion} + 1`.returns("pg/int4@1"),
      }));

    return updated === 1;
  }

  if (registeredName !== undefined) {
    const updated = await db.orm.public.Company.where({ id: companyId })
      .updateAndCount((c, { fns }) => ({
        recordVersion: fns.raw`${c.recordVersion} + 1`.returns("pg/int4@1"),
        registeredName,
      }));

    return updated === 1;
  }

  const updated = await db.orm.public.Company.where({ id: companyId })
    .updateAndCount((c, { fns }) => ({
      recordVersion: fns.raw`${c.recordVersion} + 1`.returns("pg/int4@1"),
    }));

  return updated === 1;
};

const changeRepresentativeFullNameImpl = async (
  db: DatabaseClient,
  input: { companyId: string; fullName: string; userId: string }
) => {
  const companyId = toBigIntId(input.companyId);
  const userId = toBigIntId(input.userId);

  if (companyId === null || userId === null) {
    return false;
  }

  const updated = await db.orm.public.CompanyRepresentative.where({
    companyId,
    isAuthorizedRepresentative: true,
    status: "active",
    userId,
  }).updateAndCount({ fullName: input.fullName });

  return updated > 0;
};

const changeRepresentativeJobTitleImpl = async (
  db: DatabaseClient,
  input: { companyId: string; jobTitle: string; userId: string }
) => {
  const companyId = toBigIntId(input.companyId);
  const userId = toBigIntId(input.userId);

  if (companyId === null || userId === null) {
    return false;
  }

  const updated = await db.orm.public.CompanyRepresentative.where({
    companyId,
    isAuthorizedRepresentative: true,
    status: "active",
    userId,
  }).updateAndCount({ jobTitle: input.jobTitle });

  return updated > 0;
};

const changeRepresentativeEmailImpl = async (
  db: DatabaseClient,
  input: { companyId: string; email: string; userId: string }
) => {
  const companyId = toBigIntId(input.companyId);
  const userId = toBigIntId(input.userId);

  if (companyId === null || userId === null) {
    return 0;
  }

  return await db.orm.public.CompanyRepresentative.where({
    companyId,
    status: "active",
    userId,
  }).updateAndCount({ email: input.email });
};

const databaseCall = <A>(
  reason: OrganizationsDatabaseReason,
  work: (db: DatabaseClient) => Promise<A>
) => onDatabase(reason, work);

export const createPrismaAuthorityCompanyWorkflow = () =>
  ({
    assignCompanyEmployer: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await assignCompanyEmployerImpl(db, input)
      ),
    changeRepresentativeEmail: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await changeRepresentativeEmailImpl(db, input)
      ),
    changeRepresentativeFullName: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await changeRepresentativeFullNameImpl(db, input)
      ),
    changeRepresentativeJobTitle: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await changeRepresentativeJobTitleImpl(db, input)
      ),
    completeCompanyAuthorityChange: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await completeCompanyAuthorityChangeImpl(db, input)
      ),
    findActiveAuthorizedRepresentativeForUser: (input) =>
      databaseCall(
        "read_company",
        async (db) =>
          await findActiveAuthorizedRepresentativeForUserImpl(db, input)
      ),
    findAuthorityRepresentative: (input) =>
      databaseCall(
        "read_company",
        async (db) => await findAuthorityRepresentativeImpl(db, input)
      ),
    findOwnedCompany: (input) =>
      databaseCall(
        "read_company",
        async (db) => await findOwnedCompanyImpl(db, input)
      ),
    findVerifiedHostById: (input) =>
      databaseCall(
        "read_company",
        async (db) => await findVerifiedHostByIdImpl(db, input)
      ),
    hasAuthorizedRepresentativeElsewhere: (input) =>
      databaseCall(
        "read_company",
        async (db) => await hasAuthorizedRepresentativeElsewhereImpl(db, input)
      ),
    hasOtherEmployerCompany: (input) =>
      databaseCall(
        "read_company",
        async (db) => await hasOtherEmployerCompanyImpl(db, input)
      ),
    lockVerifiedHostById: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await lockVerifiedHostByIdImpl(db, input)
      ),
    lockVerifiedHostBySlug: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await lockVerifiedHostBySlugImpl(db, input)
      ),
    replaceCompanyRepresentative: (input) =>
      databaseCall(
        "decide_company",
        async (db) => await replaceCompanyRepresentativeImpl(db, input)
      ),
    searchVerifiedHosts: (input) =>
      databaseCall(
        "read_company",
        async (db) => await searchVerifiedHostsImpl(db, input)
      ),
  }) satisfies AuthorityCompanyWorkflowContract;
