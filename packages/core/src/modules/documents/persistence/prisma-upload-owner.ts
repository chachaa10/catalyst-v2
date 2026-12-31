import { and, or } from "@catalyst-v2/db";
import type { DocumentOwnerQuery } from "@core/modules/documents/application/ports/documents-repository";
import type { DocumentType } from "@core/modules/documents/domain/file-policy";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Result } from "effect";

import { profileUserIdRowSchema, slugRowSchema } from "./documents-row-schemas";

type OwnerLookup = (
  db: DatabaseClient,
  input: DocumentOwnerQuery
) => Promise<Result.Result<string | null, RowDecodeError>>;

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const studentProfileFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  if (userId === null) {
    return Result.succeed(null);
  }

  const profile = await db.orm.public.StudentProfile.select("userId")
    .where({ userId })
    .first();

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

  const placement = await db.orm.public.Placement.select("slug")
    .where((p) =>
      and(
        p.slug.eq(ownerSlug),
        p.status.notIn(["cancelled", "completed", "terminated"]),
        p.studentId.eq(userId)
      )
    )
    .first();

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

  const template = await db.orm.public.RequirementTemplate.select("slug")
    .where({ slug: ownerSlug, uploadedById: userId })
    .first();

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

  const assignment = await db.orm.public.AdviserAssignment.select("slug")
    .where((a) =>
      and(
        a.adviserId.eq(userId),
        or(
          a.slug.eq(ownerSlug),
          a.section.some((s) => s.slug.eq(ownerSlug))
        ),
        a.status.eq("active")
      )
    )
    .first();

  return assignment === null ? Result.succeed(null) : Result.succeed(ownerSlug);
};

const employerCompanyFile: OwnerLookup = async (db, input) => {
  const userId = toBigIntId(input.actor.userId);

  if (userId === null) {
    return Result.succeed(null);
  }

  const ownerSlug = input.ownerId;

  const company = await db.orm.public.Company.select("slug")
    .where((c) =>
      and(
        c.archivedAt.eq(null),
        c.companyRepresentatives.some((rep) =>
          and(
            rep.isAuthorizedRepresentative.eq(true),
            rep.status.eq("active"),
            rep.userId.eq(userId)
          )
        ),
        or(
          c.employerUserId.eq(userId),
          c.employerClaims.some((claim) =>
            and(claim.claimantId.eq(userId), claim.status.eq("approved"))
          )
        )
      )
    )
    .with((q) => hasText(ownerSlug) && q.where((c) => c.slug.eq(ownerSlug)))
    .first();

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

  const application = await db.orm.public.Application.select("slug")
    .where((a) =>
      and(
        a.slug.eq(ownerSlug),
        a.status.notIn(["rejected", "withdrawn", "closed"]),
        a.posting.some((posting) =>
          posting.company.some((company) =>
            and(
              company.companyRepresentatives.some((rep) =>
                and(
                  rep.isAuthorizedRepresentative.eq(true),
                  rep.status.eq("active"),
                  rep.userId.eq(userId)
                )
              ),
              or(
                company.employerUserId.eq(userId),
                company.employerClaims.some((claim) =>
                  and(claim.claimantId.eq(userId), claim.status.eq("approved"))
                )
              )
            )
          )
        )
      )
    )
    .first();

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
  db: DatabaseClient,
  input: DocumentOwnerQuery
) => {
  const lookup = lookupFor(input);

  if (lookup === null) {
    return Result.succeed(null);
  }

  return await lookup(db, input);
};
