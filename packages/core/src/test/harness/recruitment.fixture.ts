import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole, UserState } from "@catalyst-v2/db/generated";
import type { Actor } from "@core/shared/actor";

import { uniqueSlug } from "./minimum.fixture";

export interface RecruitmentSeed {
  readonly auditorActor: Actor;
  readonly companyId: string;
  readonly employerActor: Actor;
  readonly membershipId: string;
  readonly otherAuditorActor: Actor;
  readonly registrationDocumentId: string;
  readonly representativeDocumentId: string;
}

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const actorRoleOf = (role: (typeof UserRole)[keyof typeof UserRole]) => {
  if (role === UserRole.ADMIN) {
    return "admin";
  }

  if (role === UserRole.ADVISER) {
    return "adviser";
  }

  if (role === UserRole.AUDITOR) {
    return "auditor";
  }

  if (role === UserRole.EMPLOYER) {
    return "employer";
  }

  if (role === UserRole.STUDENT) {
    return "student";
  }

  throw new Error("Unknown role");
};

const actorScopeTypeOf = (
  scopeType: (typeof RoleScope)[keyof typeof RoleScope]
) => {
  if (scopeType === RoleScope.COHORT) {
    return "cohort";
  }

  if (scopeType === RoleScope.COMPANY) {
    return "company";
  }

  if (scopeType === RoleScope.GLOBAL) {
    return "global";
  }

  if (scopeType === RoleScope.INSTITUTION) {
    return "institution";
  }

  if (scopeType === RoleScope.PROGRAM) {
    return "program";
  }

  if (scopeType === RoleScope.SECTION) {
    return "section";
  }

  throw new Error("Unknown scope type");
};

export const createActor = async (
  db: Database,
  input: {
    name: string;
    role: (typeof UserRole)[keyof typeof UserRole];
    scopeId: string | null;
    scopeType: (typeof RoleScope)[keyof typeof RoleScope];
  }
) => {
  const userId = unique("user");
  await db.user.create({
    data: {
      email: `${userId}@test.local`,
      emailVerified: true,
      id: userId,
      name: input.name,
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
    role: actorRoleOf(input.role),
    scopeId: input.scopeId,
    scopeType: actorScopeTypeOf(input.scopeType),
    userId,
  } satisfies Actor & { assignmentId: string };
};

export const seedCompanyDocument = async (
  db: Database,
  input: {
    companyId: string;
    type: "business_license" | "registration" | "representative_authority";
    uploadedById: string;
  }
) =>
  await db.document.create({
    data: {
      declaredType: "application/pdf",
      detectedType: "application/pdf",
      scanStatus: "ready",
      fileName: `${input.type}.pdf`,
      ownerId: input.companyId,
      ownerType: "company",
      sizeBytes: 4096,
      storageKey: unique("storage"),
      type: input.type,
      uploadedById: input.uploadedById,
    },
    select: { id: true },
  });

export const seedRecruitment = async (
  db: Database,
  options: { companyStatus?: "approved" | "suspended" } = {}
) => {
  const companyId = unique("company");

  const owner = await createActor(db, {
    name: "Owen Owner",
    role: UserRole.EMPLOYER,
    scopeId: companyId,
    scopeType: RoleScope.COMPANY,
  });

  await db.company.create({
    data: {
      slug: uniqueSlug("company"),
      address: `${unique("address")} Street, Cebu City`,
      contactEmail: `${unique("contact")}@test.local`,
      contactName: "Casey Contact",
      createdById: owner.userId,
      id: companyId,
      industry: "Manufacturing",
      name: unique("Company"),
      registrationNumber: unique("SEC"),
      status: options.companyStatus ?? "approved",
    },
  });

  const employerActor = await createActor(db, {
    name: "Eve Employer",
    role: UserRole.EMPLOYER,
    scopeId: companyId,
    scopeType: RoleScope.COMPANY,
  });

  const membership = await db.companyMembership.create({
    data: {
      companyId,
      status: "active",
      userId: employerActor.userId,
    },
    select: { id: true },
  });

  const auditorActor = await createActor(db, {
    name: "Ada Auditor",
    role: UserRole.AUDITOR,
    scopeId: unique("institution"),
    scopeType: RoleScope.INSTITUTION,
  });

  const otherAuditorActor = await createActor(db, {
    name: "Oscar Other",
    role: UserRole.AUDITOR,
    scopeId: unique("institution"),
    scopeType: RoleScope.INSTITUTION,
  });

  const registration = await seedCompanyDocument(db, {
    companyId,
    type: "registration",
    uploadedById: employerActor.userId,
  });

  const authority = await seedCompanyDocument(db, {
    companyId,
    type: "representative_authority",
    uploadedById: employerActor.userId,
  });

  return {
    auditorActor,
    companyId,
    employerActor,
    membershipId: membership.id,
    otherAuditorActor,
    registrationDocumentId: registration.id,
    representativeDocumentId: authority.id,
  } satisfies RecruitmentSeed;
};

export const approveRecruitment = async (
  db: Database,
  seed: RecruitmentSeed
) => {
  const decidedAt = new Date("2026-11-01T00:00:00.000Z");

  const registration = await db.recruitmentReviewRequest.create({
    data: {
      code: uniqueSlug("rr"),
      assignedAt: decidedAt,
      auditorId: seed.auditorActor.userId,
      closedAt: decidedAt,
      companyId: seed.companyId,
      kind: "company_registration",
    },
    select: { id: true },
  });

  await db.recruitmentSubmission.create({
    data: {
      companyName: "Dela Cruz Trading",
      decidedAt,
      decidedById: seed.auditorActor.userId,
      decisionReason: "The registration matches the company record.",
      registrationNumber: "SEC-1234",
      requestId: registration.id,
      revision: 1,
      status: "approved",
      submittedAt: decidedAt,
      submittedById: seed.employerActor.userId,
    },
  });

  const representative = await db.recruitmentReviewRequest.create({
    data: {
      code: uniqueSlug("rr"),
      assignedAt: decidedAt,
      auditorId: seed.auditorActor.userId,
      closedAt: decidedAt,
      companyId: seed.companyId,
      kind: "representative_authority",
      membershipId: seed.membershipId,
    },
    select: { id: true },
  });

  await db.recruitmentSubmission.create({
    data: {
      decidedAt,
      decidedById: seed.auditorActor.userId,
      decisionReason: "The company email confirms the person acts for it.",
      requestId: representative.id,
      revision: 1,
      status: "approved",
      submittedAt: decidedAt,
      submittedById: seed.employerActor.userId,
    },
  });
};
