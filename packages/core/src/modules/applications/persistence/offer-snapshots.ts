import type { Prisma } from "@catalyst-v2/db/generated";
import {
  applicationConflictError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { OfferTermsSnapshot } from "@core/modules/applications/domain/application";
import {
  alternateBranchConsentTextFor,
  buildOfferLetter,
} from "@core/modules/applications/domain/offer-policy";
import { Option, Schema } from "effect";

import { dateOnly } from "./application-values";
import type { StudentPostingRecord } from "./student-shared";

export const offerTermsSnapshotSchema = Schema.Struct({
  allowanceCategory: Schema.NullOr(Schema.String),
  allowanceCentavos: Schema.NullOr(Schema.Finite),
  allowanceContext: Schema.String,
  alternateBranchConsentText: Schema.NullOr(Schema.String),
  alternateLocation: Schema.Boolean,
  appliedBranchId: Schema.NullOr(Schema.String),
  appliedLocation: Schema.String,
  companyName: Schema.String,
  companySlug: Schema.String,
  description: Schema.String,
  duties: Schema.String,
  expectedStartDate: Schema.NullOr(Schema.String),
  issuedAt: Schema.String,
  offeredBranchId: Schema.NullOr(Schema.String),
  offeredLocation: Schema.String,
  postingSlug: Schema.String,
  preferredSkills: Schema.mutable(Schema.Array(Schema.String)),
  programLabel: Schema.String,
  qualifications: Schema.NullOr(Schema.String),
  requiredSkills: Schema.mutable(Schema.Array(Schema.String)),
  responseDeadline: Schema.String,
  role: Schema.String,
  schedule: Schema.NullOr(Schema.String),
  senderNote: Schema.NullOr(Schema.String),
  version: Schema.Literal("1"),
  workArrangement: Schema.String,
});

export const offerLetterSnapshotSchema = Schema.Struct({
  acceptanceText: Schema.String,
  body: Schema.String,
  companyName: Schema.String,
  issuedAt: Schema.String,
  responseDeadline: Schema.String,
  role: Schema.String,
  studentName: Schema.String,
  title: Schema.String,
  version: Schema.Literal("1"),
});

export const parseOfferTerms = (value: Prisma.JsonValue | null) =>
  Option.getOrNull(Schema.decodeUnknownOption(offerTermsSnapshotSchema)(value));

export const parseOfferLetter = (value: Prisma.JsonValue | null) =>
  Option.getOrNull(
    Schema.decodeUnknownOption(offerLetterSnapshotSchema)(value)
  );

export const allowanceContextOf = (posting: {
  description: string;
  qualifications: string | null;
  responsibilities: string | null;
  schedule: string | null;
}) =>
  [
    posting.description,
    posting.responsibilities ?? "",
    posting.qualifications ?? "",
    posting.schedule ?? "",
  ]
    .filter((part) => part.trim().length > 0)
    .join(" ");

export const programLabelOf = (posting: {
  eligibleAllPrograms: boolean;
  postingPrograms: readonly { program: { abbreviation: string } }[];
}) => {
  if (posting.eligibleAllPrograms) {
    return "All programs";
  }

  if (posting.postingPrograms.length === 0) {
    return "Not stated";
  }

  return posting.postingPrograms
    .map((row) => row.program.abbreviation)
    .join(", ");
};

export const offerBranchLocationFor = (input: {
  posting: StudentPostingRecord;
  appliedBranchId: string | null;
  offeredBranchId: string | null;
}) => {
  const { posting } = input;

  if (!posting.branchBased) {
    return {
      appliedBranch: null,
      appliedLocation: posting.location,
      offeredBranch: null,
      offeredLocation: posting.location,
    } as const;
  }

  const appliedBranchId = input.appliedBranchId?.trim() ?? "";
  const offeredBranchId = input.offeredBranchId?.trim() ?? "";

  const branchById = (id: string) =>
    id.length === 0
      ? null
      : (posting.branches.find((row) => String(row.id) === id) ?? null);

  if (offeredBranchId.length > 0 && branchById(offeredBranchId) === null) {
    throw applicationValidationError("offer_branch_invalid");
  }

  const offeredBranch =
    offeredBranchId.length > 0
      ? branchById(offeredBranchId)
      : branchById(appliedBranchId);

  const appliedBranch =
    appliedBranchId.length > 0 ? branchById(appliedBranchId) : offeredBranch;

  if (posting.branchBased && offeredBranch === null) {
    throw applicationConflictError("posting_not_open");
  }

  const appliedLocation = appliedBranch?.location.address ?? posting.location;
  const offeredLocation = offeredBranch?.location.address ?? appliedLocation;

  return {
    appliedBranch,
    appliedLocation,
    offeredBranch,
    offeredLocation,
  } as const;
};

export const buildOfferTermsSnapshot = (input: {
  appliedBranchId: string | null;
  appliedBranchLocation: string;
  deadline: Date;
  issuedAt: Date;
  offeredBranch: StudentPostingRecord["branches"][number] | null;
  offeredBranchId: string | null;
  offeredLocation: string;
  posting: StudentPostingRecord;
  senderNote: string | null;
}) => {
  const { posting } = input;
  const responsibilities = posting.responsibilities?.trim() ?? "";

  const alternateLocation =
    input.offeredBranchId !== null &&
    input.appliedBranchId !== null &&
    input.offeredBranchId !== input.appliedBranchId;

  const consent =
    alternateLocation && input.offeredBranchId !== null
      ? alternateBranchConsentTextFor({
          appliedLocation: input.appliedBranchLocation,
          companyName: posting.company.registeredName,
          offeredLocation: input.offeredLocation,
          role: posting.positionTitle,
        })
      : null;

  return {
    allowanceCategory: posting.allowanceCategory,
    allowanceCentavos:
      posting.allowanceCentavos === null
        ? null
        : Number(posting.allowanceCentavos),
    allowanceContext: allowanceContextOf(posting),
    alternateBranchConsentText: consent,
    alternateLocation,
    appliedBranchId: input.appliedBranchId,
    appliedLocation: input.appliedBranchLocation,
    companyName: posting.company.registeredName,
    companySlug: posting.company.slug,
    description: posting.description,
    duties:
      responsibilities.length === 0 ? posting.description : responsibilities,
    expectedStartDate: dateOnly(posting.expectedStartDate),
    issuedAt: input.issuedAt.toISOString(),
    offeredBranchId: input.offeredBranchId,
    offeredLocation: input.offeredLocation,
    postingSlug: posting.slug,
    preferredSkills: posting.postingSkills
      .filter((row) => row.skillType === "preferred")
      .map((row) => row.skill.name),
    programLabel: programLabelOf(posting),
    qualifications: posting.qualifications,
    requiredSkills: posting.postingSkills
      .filter((row) => row.skillType === "required")
      .map((row) => row.skill.name),
    responseDeadline: input.deadline.toISOString(),
    role: posting.positionTitle,
    schedule: posting.schedule,
    senderNote: input.senderNote,
    version: "1",
    workArrangement: posting.workArrangement,
  } satisfies OfferTermsSnapshot;
};

export const letterSnapshotFor = (input: {
  studentName: string;
  terms: OfferTermsSnapshot;
}) => buildOfferLetter(input);

export const legacyOfferTermsSnapshotFor = (input: {
  appliedBranchId: string | null;
  deadline: Date;
  issuedAt: Date;
  offeredBranchId: string | null;
  offerSlug: string;
  posting: StudentPostingRecord;
  senderNote: string | null;
}) => {
  const selection = offerBranchLocationFor({
    appliedBranchId: input.appliedBranchId,
    offeredBranchId: input.offeredBranchId,
    posting: input.posting,
  });

  return buildOfferTermsSnapshot({
    appliedBranchId: input.appliedBranchId,
    appliedBranchLocation: selection.appliedLocation,
    deadline: input.deadline,
    issuedAt: input.issuedAt,
    offeredBranch: selection.offeredBranch,
    offeredBranchId: input.offeredBranchId,
    offeredLocation: selection.offeredLocation,
    posting: input.posting,
    senderNote: input.senderNote,
  });
};

export const offerLetterForLegacy = (input: {
  studentName: string;
  terms: OfferTermsSnapshot;
}) => buildOfferLetter(input);
