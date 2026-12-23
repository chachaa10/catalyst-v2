import type { Database } from "@catalyst-v2/db";
import type { DocumentOwnerQuery } from "@core/modules/documents/application/ports/documents-repository";
import type { DocumentType } from "@core/modules/documents/domain/file-policy";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { Result } from "effect";

import { profileUserIdRowSchema, slugRowSchema } from "./documents-row-schemas";

type OwnerClient = Pick<
  Database,
  "company" | "placement" | "requirementTemplate" | "studentProfile"
>;

type OwnerLookup = (
  db: OwnerClient,
  input: DocumentOwnerQuery
) => Promise<Result.Result<string | null, RowDecodeError>>;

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
    return Result.succeed(null);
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

  if (profile === null) {
    return Result.succeed(null);
  }

  return Result.map(
    decodeRowResult(profileUserIdRowSchema, profile),
    (decoded) => String(decoded.userId)
  );
};

const studentPlacementFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  const ownerSlug = input.ownerId;

  if (userId === null || !hasText(ownerSlug)) {
    return Result.succeed(null);
  }

  const placement = await db.placement.findFirst({
    select: { slug: true },
    where: {
      slug: ownerSlug,
      status: { notIn: ["cancelled", "completed", "terminated"] },
      studentId: userId,
    },
  });

  if (placement === null) {
    return Result.succeed(null);
  }

  return Result.map(
    decodeRowResult(slugRowSchema, placement),
    (row) => row.slug
  );
};

const adviserTemplateFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  const ownerSlug = input.ownerId;

  if (userId === null || !hasText(ownerSlug)) {
    return Result.succeed(null);
  }

  const template = await db.requirementTemplate.findFirst({
    select: { slug: true },
    where: { slug: ownerSlug, uploadedById: userId },
  });

  if (template === null) {
    return Result.succeed(null);
  }

  return Result.map(
    decodeRowResult(slugRowSchema, template),
    (row) => row.slug
  );
};

const employerCompanyFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  if (userId === null) {
    return Result.succeed(null);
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

  if (company === null) {
    return Result.succeed(null);
  }

  return Result.map(decodeRowResult(slugRowSchema, company), (row) => row.slug);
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

  if (actor.role === "company_representative" && ownerType === "company") {
    return companyFiles.has(type) ? employerCompanyFile : null;
  }

  return null;
};

export const getUploadOwner = async (
  db: OwnerClient,
  input: DocumentOwnerQuery
) => {
  const lookup = lookupFor(input);

  if (lookup === null) {
    return Result.succeed(null);
  }

  return await lookup(db, input);
};
