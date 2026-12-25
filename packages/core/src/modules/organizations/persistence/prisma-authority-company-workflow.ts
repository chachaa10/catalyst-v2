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
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

const eligible = {
  archivedAt: null,
  mergedIntoId: null,
  status: "verified",
  suspendedAt: null,
} as const;

const hostSelect = {
  address: true,
  employerUserId: true,
  id: true,
  industry: true,
  recordVersion: true,
  registeredName: true,
  slug: true,
} as const;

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
    const company = await db.company.findFirst({
      orderBy: { id: "asc" },
      select: {
        address: true,
        id: true,
        institutionId: true,
        registeredName: true,
        slug: true,
        status: true,
      },
      where: { employerUserId: userId },
    });

    return company === null ? null : summaryOf(company);
  }

  const institutionId = toBigIntId(input.institutionId);

  if (institutionId === null) {
    return null;
  }

  const company = await db.company.findFirst({
    orderBy: { id: "asc" },
    select: {
      address: true,
      id: true,
      institutionId: true,
      registeredName: true,
      slug: true,
      status: true,
    },
    where: { employerUserId: userId, institutionId },
  });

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

  const baseWhere = {
    ...eligible,
    institutionId,
    registeredName: { contains: input.query, mode: "insensitive" as const },
  };

  const where = input.unrepresentedOnly
    ? { ...baseWhere, employerUserId: null }
    : baseWhere;

  const hosts = await db.company.findMany({
    orderBy: { registeredName: "asc" },
    select: hostSelect,
    take: 20,
    where,
  });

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

  const host = await db.company.findFirst({
    select: hostSelect,
    where: { ...eligible, id: companyId, institutionId },
  });

  return host === null ? null : hostOf(host);
};

const lockHost = async (db: DatabaseClient, companyId: bigint) => {
  await db.$queryRaw`SELECT id FROM companies WHERE id = ${companyId} FOR UPDATE`;
};

const lockVerifiedHostBySlugImpl = async (
  db: DatabaseClient,
  input: { institutionId: string; slug: string }
) => {
  const institutionId = toBigIntId(input.institutionId);

  if (institutionId === null) {
    return null;
  }

  const candidate = await db.company.findFirst({
    select: { id: true },
    where: { ...eligible, institutionId, slug: input.slug },
  });

  if (candidate === null) {
    return null;
  }

  await lockHost(db, candidate.id);

  const host = await db.company.findFirst({
    select: hostSelect,
    where: { ...eligible, id: candidate.id, institutionId },
  });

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

  const host = await db.company.findFirst({
    select: hostSelect,
    where: { ...eligible, id: companyId, institutionId },
  });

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

  const representative = await db.companyRepresentative.findFirst({
    select: { id: true },
    where: {
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    },
  });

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

  const representative = await db.companyRepresentative.findFirst({
    select: { fullName: true, jobTitle: true },
    where: {
      companyId,
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    },
  });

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

  const other = await db.company.findFirst({
    select: { id: true },
    where: {
      employerUserId: userId,
      id: { not: companyId },
      status: { not: "draft" },
    },
  });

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

  const representative = await db.companyRepresentative.findFirst({
    select: { id: true },
    where: {
      companyId: { not: companyId },
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    },
  });

  return representative !== null;
};

const detachDraftsImpl = async (
  db: DatabaseClient,
  applicantId: bigint,
  now: Date
) => {
  const drafts = await db.company.findMany({
    select: { id: true },
    where: { employerUserId: applicantId, status: "draft" },
  });

  const draftIds = drafts.map((draft) => draft.id);

  if (draftIds.length === 0) {
    return;
  }

  await db.company.updateMany({
    data: { employerUserId: null },
    where: { id: { in: draftIds }, status: "draft" },
  });
  await db.companyRepresentative.updateMany({
    data: {
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: now,
    },
    where: {
      companyId: { in: draftIds },
      status: "active",
      userId: applicantId,
    },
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

  const scopes = [
    { companyId, isAuthorizedRepresentative: true, status: "active" as const },
    ...(previousId === null
      ? []
      : [
          { companyId, status: "active" as const, userId: previousId },
          {
            isAuthorizedRepresentative: true,
            status: "active" as const,
            userId: previousId,
          },
        ]),
  ];

  await db.companyRepresentative.updateMany({
    data: {
      isAuthorizedRepresentative: false,
      status: "replaced",
      validTo: input.now,
    },
    where: { OR: scopes },
  });

  await db.companyRepresentative.create({
    data: {
      companyId,
      email: input.applicantEmail.slice(0, 254),
      fullName: input.applicantName.slice(0, 150),
      isAuthorizedRepresentative: true,
      slug: randomUUID(),
      status: "active",
      userId: applicantId,
      validFrom: input.now,
    },
  });

  await db.employerClaim.updateMany({
    data: { status: "cancelled" },
    where: { companyId, status: "approved" },
  });

  if (previousId !== null) {
    await db.employerClaim.updateMany({
      data: { status: "cancelled" },
      where: { claimantId: previousId, status: "approved" },
    });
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

  const updated = await db.company.updateMany({
    data: {
      employerUserId: userId,
      recordVersion: { increment: 1 },
      vacantAt: null,
      vacancyReason: null,
    },
    where: { id: companyId },
  });

  return updated.count === 1;
};

const completeCompanyAuthorityChangeImpl = async (
  db: DatabaseClient,
  input: { address?: string; companyId: string; registeredName?: string }
) => {
  const companyId = toBigIntId(input.companyId);

  if (companyId === null) {
    return false;
  }

  if (input.address !== undefined) {
    const updated = await db.company.updateMany({
      data: {
        address: input.address,
        recordVersion: { increment: 1 },
      },
      where: { id: companyId },
    });

    return updated.count === 1;
  }

  if (input.registeredName !== undefined) {
    const updated = await db.company.updateMany({
      data: {
        recordVersion: { increment: 1 },
        registeredName: input.registeredName,
      },
      where: { id: companyId },
    });

    return updated.count === 1;
  }

  const updated = await db.company.updateMany({
    data: { recordVersion: { increment: 1 } },
    where: { id: companyId },
  });

  return updated.count === 1;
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

  const updated = await db.companyRepresentative.updateMany({
    data: { fullName: input.fullName },
    where: {
      companyId,
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    },
  });

  return updated.count > 0;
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

  const updated = await db.companyRepresentative.updateMany({
    data: { jobTitle: input.jobTitle },
    where: {
      companyId,
      isAuthorizedRepresentative: true,
      status: "active",
      userId,
    },
  });

  return updated.count > 0;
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

  const updated = await db.companyRepresentative.updateMany({
    data: { email: input.email },
    where: { companyId, status: "active", userId },
  });

  return updated.count;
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
