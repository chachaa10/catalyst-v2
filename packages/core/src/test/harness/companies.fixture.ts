import type { Database } from "@catalyst-v2/db";
import {
  CompanyStatus as DbCompanyStatus,
  MembershipStatus as DbMembershipStatus,
  RoleScope,
  UserRole,
  UserState,
  VerificationStatus as DbVerificationStatus,
} from "@catalyst-v2/db/generated";
import type { Actor } from "@core/shared/actor";

import { uniqueSlug } from "./minimum.fixture";

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const actorRoles: Record<
  (typeof UserRole)[keyof typeof UserRole],
  Actor["role"]
> = {
  ADMIN: "admin",
  ADVISER: "adviser",
  AUDITOR: "auditor",
  EMPLOYER: "employer",
  STUDENT: "student",
};

const actorScopeTypes: Record<
  (typeof RoleScope)[keyof typeof RoleScope],
  Actor["scopeType"]
> = {
  COHORT: "cohort",
  COMPANY: "company",
  GLOBAL: "global",
  INSTITUTION: "institution",
  PROGRAM: "program",
  SECTION: "section",
};

export interface EmployerSeed {
  readonly actor: Actor;
}

export interface CompanySeed {
  readonly address: string;
  readonly companyId: string;
  readonly name: string;
}

export interface CaseSeed {
  readonly caseId: string;
}

const createUser = async (
  db: Database,
  input: {
    role: (typeof UserRole)[keyof typeof UserRole];
    scopeId: string | null;
    scopeType: (typeof RoleScope)[keyof typeof RoleScope];
  }
) => {
  const userId = unique("user");
  const role = actorRoles[input.role];
  await db.user.create({
    data: {
      email: `${userId}@test.local`,
      emailVerified: true,
      id: userId,
      name: `Test ${role}`,
      state: UserState.active,
    },
  });

  const assignment = await db.userRoleAssignment.create({
    data: {
      grantedBy: userId,
      role: input.role,
      scopeId: input.scopeId,
      scopeType: input.scopeType,
      userId,
    },
  });

  return {
    assignmentId: assignment.id,
    role,
    scopeId: input.scopeId,
    scopeType: actorScopeTypes[input.scopeType],
    userId,
  };
};

export const seedEmployer = async (
  db: Database,
  companyId: string | null = null
) => ({
  actor: await createUser(db, {
    role: UserRole.EMPLOYER,
    scopeId: companyId,
    scopeType: RoleScope.COMPANY,
  }),
});

export const seedAuditor = async (db: Database) =>
  await createUser(db, {
    role: UserRole.AUDITOR,
    scopeId: null,
    scopeType: RoleScope.INSTITUTION,
  });

export const seedCompany = async (
  db: Database,
  input: {
    address?: string;
    createdById: string;
    name?: string;
    status?: (typeof DbCompanyStatus)[keyof typeof DbCompanyStatus];
  }
) => {
  const name = input.name ?? unique("Company");
  const address = input.address ?? "1 Test Street";

  const row = await db.company.create({
    data: {
      slug: uniqueSlug("company"),
      address,
      contactEmail: `${unique("contact")}@test.local`,
      contactName: "Test Contact",
      createdById: input.createdById,
      industry: "Manufacturing",
      name,
      status: input.status ?? DbCompanyStatus.pending,
    },
  });

  return { address, companyId: row.id, name };
};

export const seedMembership = async (
  db: Database,
  input: {
    companyId: string;
    status?: (typeof DbMembershipStatus)[keyof typeof DbMembershipStatus];
    userId: string;
  }
) => {
  const row = await db.companyMembership.create({
    data: {
      companyId: input.companyId,
      status: input.status ?? DbMembershipStatus.pending,
      userId: input.userId,
    },
  });

  return row.id;
};

export const seedMoa = async (
  db: Database,
  input: { companyId: string; documentId: string }
) => {
  const row = await db.mOA.create({
    data: {
      companyId: input.companyId,
      documentId: input.documentId,
      endsAt: new Date("2027-12-20T00:00:00.000Z"),
      startsAt: new Date("2027-01-10T00:00:00.000Z"),
      status: "pending",
    },
  });

  return row.id;
};

export const seedDocument = async (
  db: Database,
  input: { uploadedById: string }
) => {
  const row = await db.document.create({
    data: {
      declaredType: "application/pdf",
      fileName: "moa.pdf",
      id: unique("document"),
      ownerId: input.uploadedById,
      ownerType: "company",
      sizeBytes: 1024,
      storageKey: unique("key"),
      type: "moa",
      uploadedById: input.uploadedById,
    },
  });

  return row.id;
};

export const seedCase = async (
  db: Database,
  input: {
    auditorId?: string | null;
    companyId: string;
    programId: string;
    status?: (typeof DbVerificationStatus)[keyof typeof DbVerificationStatus];
    submittedAt?: Date | null;
    termId: string;
  }
) => {
  const row = await db.verificationCase.create({
    data: {
      auditorId: input.auditorId ?? null,
      companyId: input.companyId,
      programId: input.programId,
      status: input.status ?? DbVerificationStatus.submitted,
      submittedAt: input.submittedAt ?? new Date(),
      termId: input.termId,
    },
  });

  return { caseId: row.id };
};

export const endTerm = async (db: Database, termId: string) => {
  await db.term.update({
    data: { endsAt: new Date("2026-11-01T00:00:00.000Z"), state: "closed" },
    where: { id: termId },
  });
};

export const daysBefore = (days: number) =>
  new Date(Date.now() - days * 86_400_000);
