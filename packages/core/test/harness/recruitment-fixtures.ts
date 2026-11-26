import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole, UserState } from "@catalyst-v2/db/generated";

import type { Actor } from "../../src/shared/actor";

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

export const createActor = async (
  db: Database,
  input: {
    name: string;
    role: (typeof UserRole)[keyof typeof UserRole];
    scopeId: string | null;
    scopeType: (typeof RoleScope)[keyof typeof RoleScope];
  }
): Promise<Actor> => {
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
    role: input.role.toLowerCase() as Actor["role"],
    scopeId: input.scopeId,
    scopeType: input.scopeType.toLowerCase() as Actor["scopeType"],
    userId,
  };
};

export const seedCompanyDocument = (
  db: Database,
  input: {
    companyId: string;
    type: "business_license" | "registration" | "representative_authority";
    uploadedById: string;
  }
) =>
  db.document.create({
    data: {
      declaredType: "application/pdf",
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

/**
 * One company with an active employer membership and two auditors.
 * The company registration evidence and the representative evidence are ready.
 */
export const seedRecruitment = async (
  db: Database,
  options: { companyStatus?: "approved" | "suspended" } = {}
): Promise<RecruitmentSeed> => {
  const companyId = unique("company");
  const owner = await createActor(db, {
    name: "Owen Owner",
    role: UserRole.EMPLOYER,
    scopeId: companyId,
    scopeType: RoleScope.COMPANY,
  });
  await db.company.create({
    data: {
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
  };
};
