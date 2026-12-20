import type { Database } from "@catalyst-v2/db";
import type { DocumentOwnerQuery } from "@core/modules/documents/application/ports/documents-repository";
import type { DocumentType } from "@core/modules/documents/domain/file-policy";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";

import { profileUserIdRowSchema, slugRowSchema } from "./documents-row-schemas";

type OwnerClient = Pick<
  Database,
  "company" | "placement" | "requirementTemplate" | "studentProfile"
>;

type OwnerLookup = (
  db: OwnerClient,
  input: DocumentOwnerQuery
) => Promise<string | null>;

interface StudentProfileWhere {
  slug?: string;
  userId: bigint;
}

interface CompanyWhere {
  archivedAt: null;
  employerUserId: bigint;
  slug?: string;
}

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const studentProfileFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  if (userId === null) {
    return null;
  }

  const where: StudentProfileWhere = { userId };
  const ownerSlug = input.ownerId;

  if (hasText(ownerSlug)) {
    where.slug = ownerSlug;
  }

  const profile = await db.studentProfile.findFirst({
    select: { userId: true },
    where,
  });

  return profile === null
    ? null
    : String(decodeRow(profileUserIdRowSchema, profile).userId);
};

const studentPlacementFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  const ownerSlug = input.ownerId;

  if (userId === null || !hasText(ownerSlug)) {
    return null;
  }

  const placement = await db.placement.findFirst({
    select: { slug: true },
    where: {
      slug: ownerSlug,
      status: { notIn: ["cancelled", "completed", "terminated"] },
      studentId: userId,
    },
  });

  return placement === null ? null : decodeRow(slugRowSchema, placement).slug;
};

const adviserTemplateFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  const ownerSlug = input.ownerId;

  if (userId === null || !hasText(ownerSlug)) {
    return null;
  }

  const template = await db.requirementTemplate.findFirst({
    select: { slug: true },
    where: { slug: ownerSlug, uploadedById: userId },
  });

  return template === null ? null : decodeRow(slugRowSchema, template).slug;
};

const employerCompanyFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  if (userId === null) {
    return null;
  }

  const ownerSlug = input.ownerId;

  const where: CompanyWhere = {
    archivedAt: null,
    employerUserId: userId,
  };

  if (hasText(ownerSlug)) {
    where.slug = ownerSlug;
  }

  const company = await db.company.findFirst({
    select: { slug: true },
    where,
  });

  return company === null ? null : decodeRow(slugRowSchema, company).slug;
};

const profileFiles = new Set<DocumentType>([
  "company_acceptance",
  "endorsement_letter",
  "moa",
  "resume",
  "statement_of_co_responsibility",
]);

const placementFiles = new Set<DocumentType>([
  "narrative_report",
  "other",
  "weekly_report",
]);

const companyFiles = new Set<DocumentType>([
  "business_license",
  "registration",
  "representative_authority",
]);

const lookupFor = (input: DocumentOwnerQuery) => {
  const { actor, ownerType, type } = input;

  if (actor.role === "student" && ownerType === "student_profile") {
    return profileFiles.has(type) ? studentProfileFile : null;
  }

  if (actor.role === "student" && ownerType === "placement") {
    return placementFiles.has(type) ? studentPlacementFile : null;
  }

  if (
    actor.role === "adviser" &&
    ownerType === "requirement_template" &&
    type === "ojt_template"
  ) {
    return adviserTemplateFile;
  }

  if (actor.role === "employer" && ownerType === "company") {
    return companyFiles.has(type) ? employerCompanyFile : null;
  }

  return null;
};

export const getUploadOwner = async (
  db: OwnerClient,
  input: DocumentOwnerQuery
) => {
  const lookup = lookupFor(input);

  return lookup ? await lookup(db, input) : null;
};
