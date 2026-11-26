import type { Database } from "@catalyst-v2/db";

import type { DocumentOwnerQuery } from "../application/ports/documents-repository";
import type { DocumentType } from "../domain/file-policy";

type OwnerClient = Pick<
  Database,
  "companyMembership" | "placement" | "sectionCourse" | "studentProfile"
>;

type OwnerLookup = (
  db: OwnerClient,
  input: DocumentOwnerQuery
) => Promise<string | null>;

const studentProfileFile: OwnerLookup = async (db, input) => {
  const profile = await db.studentProfile.findFirst({
    select: { id: true },
    where: {
      ...(input.ownerId ? { id: input.ownerId } : {}),
      userId: input.actor.userId,
    },
  });
  return profile?.id ?? null;
};

const studentPlacementFile: OwnerLookup = async (db, input) => {
  const placement = await db.placement.findFirst({
    select: { id: true },
    where: {
      ...(input.ownerId ? { id: input.ownerId } : {}),
      profile: { userId: input.actor.userId },
      status: "active",
    },
  });
  return placement?.id ?? null;
};

const adviserTemplateFile: OwnerLookup = async (db, input) => {
  if (!input.ownerId) {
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
  if (!companyId || (input.ownerId && input.ownerId !== companyId)) {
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

const lookupFor = (input: DocumentOwnerQuery): OwnerLookup | null => {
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

/** The record that the actor may attach this file to. */
export const getUploadOwner = (
  db: OwnerClient,
  input: DocumentOwnerQuery
): Promise<string | null> => {
  const lookup = lookupFor(input);
  return lookup ? lookup(db, input) : Promise.resolve(null);
};
