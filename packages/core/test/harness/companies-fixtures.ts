import type { Database } from "@catalyst-v2/db";
import {
  CompanyStatus as DbCompanyStatus,
  MembershipStatus as DbMembershipStatus,
  RoleScope,
  UserRole,
  UserState,
  VerificationStatus as DbVerificationStatus,
} from "@catalyst-v2/db/generated";

import type { Actor } from "../../src/shared/actor";
import { uniqueSlug } from "./fixtures";

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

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
): Promise<Actor> => {
  const userId = unique("user");
  const role = input.role.toLowerCase() as Actor["role"];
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
    scopeType: input.scopeType.toLowerCase() as Actor["scopeType"],
    userId,
  };
};

/**
 * An employer actor. The signup runs before a company exists, so the scope id
 * stays empty until the company exists.
 */
export const seedEmployer = async (
  db: Database,
  companyId: string | null = null
): Promise<EmployerSeed> => ({
  actor: await createUser(db, {
    role: UserRole.EMPLOYER,
    scopeId: companyId,
    scopeType: RoleScope.COMPANY,
  }),
});

export const seedAuditor = (db: Database): Promise<Actor> =>
  createUser(db, {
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
): Promise<CompanySeed> => {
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
): Promise<string> => {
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
): Promise<string> => {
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
): Promise<string> => {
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
): Promise<CaseSeed> => {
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

/** Move the term end into the past, so the term end closes its cases. */
export const endTerm = async (db: Database, termId: string): Promise<void> => {
  await db.term.update({
    data: { endsAt: new Date("2026-11-01T00:00:00.000Z"), state: "closed" },
    where: { id: termId },
  });
};

export const daysBefore = (days: number): Date =>
  new Date(Date.now() - days * 86_400_000);
