import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type { DocumentOwnerQuery } from "@core/modules/documents/application/ports/documents-repository";
import type { DocumentType } from "@core/modules/documents/domain/file-policy";

type OwnerClient = Pick<
  Database,
  "companyMembership" | "placement" | "sectionCourse" | "studentProfile"
>;

type OwnerLookup = (
  db: OwnerClient,
  input: DocumentOwnerQuery
) => Promise<string | null>;

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const studentProfileFile: OwnerLookup = async (db, input) => {
  const ownerId = hasText(input.ownerId) ? input.ownerId : undefined;

  const where: Prisma.StudentProfileWhereInput = {
    userId: input.actor.userId,
  };

  if (ownerId !== undefined) {
    where.id = ownerId;
  }

  const profile = await db.studentProfile.findFirst({
    select: { id: true },
    where,
  });

  return profile?.id ?? null;
};

const studentPlacementFile: OwnerLookup = async (db, input) => {
  const ownerId = hasText(input.ownerId) ? input.ownerId : undefined;

  const where: Prisma.PlacementWhereInput = {
    profile: { userId: input.actor.userId },
    status: "active",
  };

  if (ownerId !== undefined) {
    where.id = ownerId;
  }

  const placement = await db.placement.findFirst({
    select: { id: true },
    where,
  });

  return placement?.id ?? null;
};

const adviserTemplateFile: OwnerLookup = async (db, input) => {
  if (!hasText(input.ownerId)) {
    return null;
  }

  const course = await db.sectionCourse.findFirst({
    select: { id: true },
    where: { adviserId: input.actor.userId, id: input.ownerId },
  });

  return course?.id ?? null;
};

const employerCompanyFile: OwnerLookup = async (db, input) => {
  const companyId =
    input.actor.scopeType === "company" ? input.actor.scopeId : null;

  if (
    !hasText(companyId) ||
    (hasText(input.ownerId) && input.ownerId !== companyId)
  ) {
    return null;
  }

  const membership = await db.companyMembership.findFirst({
    select: { companyId: true },
    where: {
      companyId,
      status: { in: ["active", "pending"] },
      userId: input.actor.userId,
    },
  });

  return membership?.companyId ?? null;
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
    ownerType === "section_course" &&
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

  return lookup ? await lookup(db, input) : await Promise.resolve(null);
};
