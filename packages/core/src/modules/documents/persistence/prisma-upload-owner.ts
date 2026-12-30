import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type { DocumentOwnerQuery } from "@core/modules/documents/application/ports/documents-repository";
import type { DocumentType } from "@core/modules/documents/domain/file-policy";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { Result } from "effect";

import { profileUserIdRowSchema, slugRowSchema } from "./documents-row-schemas";

type OwnerClient = Pick<
  Database,
  | "adviserAssignment"
  | "application"
  | "company"
  | "placement"
  | "requirementTemplate"
  | "studentProfile"
>;

type OwnerLookup = (
  db: OwnerClient,
  input: DocumentOwnerQuery
) => Promise<Result.Result<string | null, RowDecodeError>>;

interface StudentProfileWhere {
  slug?: string;
  userId: bigint;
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

const adviserSectionCourseTemplateFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  const ownerSlug = input.ownerId;

  if (userId === null || !hasText(ownerSlug)) {
    return Result.succeed(null);
  }

  const assignment = await db.adviserAssignment.findFirst({
    select: { slug: true },
    where: {
      adviserId: userId,
      OR: [{ slug: ownerSlug }, { section: { slug: ownerSlug } }],
      status: "active",
    },
  });

  return assignment === null ? Result.succeed(null) : Result.succeed(ownerSlug);
};

const employerCompanyFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  if (userId === null) {
    return Result.succeed(null);
  }

  const ownerSlug = input.ownerId;

  const where: Prisma.CompanyWhereInput = {
    archivedAt: null,
    companyRepresentatives: {
      some: {
        isAuthorizedRepresentative: true,
        status: "active",
        userId,
      },
    },
    OR: [
      { employerUserId: userId },
      {
        employerClaims: {
          some: { claimantId: userId, status: "approved" },
        },
      },
    ],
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

const representativeApplicationFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);
  const ownerSlug = input.ownerId;

  if (userId === null || !hasText(ownerSlug)) {
    return Result.succeed(null);
  }

  const application = await db.application.findFirst({
    select: { slug: true },
    where: {
      slug: ownerSlug,
      status: { notIn: ["rejected", "withdrawn", "closed"] },
      posting: {
        company: {
          companyRepresentatives: {
            some: {
              isAuthorizedRepresentative: true,
              status: "active",
              userId,
            },
          },
          OR: [
            { employerUserId: userId },
            {
              employerClaims: {
                some: { claimantId: userId, status: "approved" },
              },
            },
          ],
        },
      },
    },
  });

  if (application === null) {
    return Result.succeed(null);
  }

  return Result.map(
    decodeRowResult(slugRowSchema, application),
    (row) => row.slug
  );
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

const uploadLookups = new Map<
  string,
  (type: DocumentOwnerQuery["type"]) => OwnerLookup | null
>([
  [
    "student:student_profile",
    (type) => (profileFiles.has(type) ? studentProfileFile : null),
  ],
  [
    "student:placement",
    (type) => (placementFiles.has(type) ? studentPlacementFile : null),
  ],
  [
    "adviser:requirement_template",
    (type) => (type === "ojt_template" ? adviserTemplateFile : null),
  ],
  [
    "adviser:section_course",
    (type) =>
      type === "ojt_template" ? adviserSectionCourseTemplateFile : null,
  ],
  [
    "company_representative:company",
    (type) => (companyFiles.has(type) ? employerCompanyFile : null),
  ],
  [
    "company_representative:application",
    (type) => (type === "company_pdf" ? representativeApplicationFile : null),
  ],
]);

const lookupFor = (input: DocumentOwnerQuery) =>
  uploadLookups.get(`${input.actor.role}:${input.ownerType}`)?.(input.type) ??
  null;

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
