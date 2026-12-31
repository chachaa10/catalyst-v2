import { allowanceCategorySchema } from "@core/modules/internships/publication.contract";
import { jsonObjectRowSchema } from "@core/shared/persistence-row";
import { Schema } from "effect";

const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));

export const jsonObjectSchema = jsonObjectRowSchema;

const postingStatusSchema = Schema.Literals([
  "draft",
  "pending_review",
  "needs_revision",
  "approved",
  "published",
  "rejected",
  "closed",
  "inactive",
  "archived",
]);

const postingTakedownStatusSchema = Schema.Literals([
  "taken_down",
  "pending_review",
  "returned",
  "approved",
  "cleared",
]);

const postingTakedownCategorySchema = Schema.Literals([
  "misleading_information",
  "inappropriate_content",
  "unauthorized_fees",
  "fraudulent_recruitment",
  "duplicate_or_spam",
  "ineligible_duties",
  "school_policy_violation",
  "other",
]);

const applicationStatusSchema = Schema.Literals([
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_accepted",
  "offer_declined",
  "rejected",
  "withdrawn",
  "closed",
  "expired",
]);

const companyStatusSchema = Schema.Literals([
  "draft",
  "pending_verification",
  "needs_revision",
  "verified",
  "rejected",
  "suspended",
  "inactive",
  "archived",
]);

const workArrangementSchema = Schema.Literals(["onsite"]);

const postingSkillTypeSchema = Schema.Literals(["required", "preferred"]);

const programRefSchema = Schema.Struct({
  abbreviation: Schema.String,
  name: Schema.String,
  ojtStartYear: Schema.Finite,
  requiredHoursDefault: Schema.Finite,
  slug: Schema.String,
});

const discoveryProgramRefSchema = Schema.Struct({
  abbreviation: Schema.String,
  name: Schema.String,
  ojtStartYear: Schema.Finite,
  slug: Schema.String,
});

const skillRefSchema = Schema.Struct({
  name: Schema.String,
  slug: Schema.String,
});

const discoverySkillRefSchema = Schema.Struct({
  archived: Schema.Boolean,
  name: Schema.String,
  slug: Schema.String,
});

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const programIdRowSchema = Schema.Struct({
  programId: Schema.BigInt,
});

export const companyRefRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  vacantAt: Schema.NullOr(Schema.Date),
});

const postingBranchSchema = Schema.Struct({
  targetReachedAt: Schema.NullOr(Schema.Date),
  keptOpenAt: Schema.NullOr(Schema.Date),
  closedAt: Schema.NullOr(Schema.Date),
  closeReason: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  locationId: Schema.BigInt,
  location: Schema.Struct({ address: Schema.String }),
  target: Schema.Finite,
});

const publicTerms = {
  allowanceCategory: Schema.NullOr(allowanceCategorySchema),
  branches: array(postingBranchSchema),
  department: Schema.NullOr(Schema.String),
};

export const postingRequirementValues = Schema.mutable(
  Schema.Array(
    Schema.Struct({
      instructions: Schema.NullOr(Schema.String),
      key: Schema.String,
      label: Schema.String,
    })
  )
);

export const postingApplicationRequirementsSchema = Schema.NullOr(
  postingRequirementValues
);

export const postingRecordSchema = Schema.Struct({
  _count: Schema.Struct({
    applications: Schema.Finite,
    placements: Schema.Finite,
  }),
  ...publicTerms,
  allowReapply: Schema.Boolean,
  applicationRequirements: postingApplicationRequirementsSchema,
  archiveReason: Schema.NullOr(Schema.String),
  archivedAt: Schema.NullOr(Schema.Date),
  branchBased: Schema.Boolean,
  eligibleAllPrograms: Schema.Boolean,
  publicationAt: Schema.NullOr(Schema.Date),
  publicationById: Schema.NullOr(Schema.BigInt),
  publicationFailure: Schema.NullOr(Schema.String),
  recordVersion: Schema.Int,
  responsibilities: Schema.NullOr(Schema.String),
  availableSlots: Schema.Finite,
  closedAt: Schema.NullOr(Schema.Date),
  company: Schema.Struct({
    address: Schema.String,
    companyRepresentatives: array(Schema.Struct({ fullName: Schema.String })),
    description: Schema.NullOr(Schema.String),
    id: Schema.BigInt,
    industry: Schema.String,
    registeredName: Schema.String,
    slug: Schema.String,
    vacantAt: Schema.NullOr(Schema.Date),
    website: Schema.NullOr(Schema.String),
  }),
  companyId: Schema.BigInt,
  deadline: Schema.Date,
  description: Schema.String,
  expectedStartDate: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  location: Schema.String,
  positionTitle: Schema.String,
  postingPrograms: array(Schema.Struct({ program: programRefSchema })),
  postingSkills: array(
    Schema.Struct({ skill: skillRefSchema, skillType: postingSkillTypeSchema })
  ),
  publishedAt: Schema.NullOr(Schema.Date),
  qualifications: Schema.NullOr(Schema.String),
  reviewReason: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: postingStatusSchema,
  takedownAt: Schema.NullOr(Schema.Date),
  takedownCategory: Schema.NullOr(postingTakedownCategorySchema),
  takedownExplanation: Schema.NullOr(Schema.String),
  takedownRequestedAt: Schema.NullOr(Schema.Date),
  takedownReviewNote: Schema.NullOr(Schema.String),
  takedownReviewedAt: Schema.NullOr(Schema.Date),
  takedownStatus: Schema.NullOr(postingTakedownStatusSchema),
  workArrangement: workArrangementSchema,
});

const intakePosting = {
  archivedAt: Schema.NullOr(Schema.Date),
  branches: array(postingBranchSchema),
  deadline: Schema.Date,
  reviewReason: Schema.NullOr(Schema.String),
  status: postingStatusSchema,
  takedownStatus: Schema.NullOr(Schema.String),
};

const intakeCompany = {
  archivedAt: Schema.NullOr(Schema.Date),
  evidenceObligations: array(
    Schema.Struct({
      corrections: Schema.Finite,
      expiry: Schema.NullOr(Schema.Date),
      extensionStart: Schema.NullOr(Schema.Date),
      pending: Schema.Boolean,
      required: Schema.Boolean,
      submitted: Schema.NullOr(Schema.Date),
    })
  ),
  status: companyStatusSchema,
  suspendedAt: Schema.NullOr(Schema.Date),
  vacantAt: Schema.NullOr(Schema.Date),
};

export const discoveryPostingPayloadSchema = Schema.Struct({
  ...publicTerms,
  ...intakePosting,
  allowanceCentavos: Schema.NullOr(Schema.BigInt),
  allowReapply: Schema.Boolean,
  availableSlots: Schema.Finite,
  company: Schema.Struct({
    ...intakeCompany,
    address: Schema.String,
    description: Schema.NullOr(Schema.String),
    industry: Schema.String,
    registeredName: Schema.String,
    slug: Schema.String,
    status: companyStatusSchema,
    website: Schema.NullOr(Schema.String),
  }),
  deadline: Schema.Date,
  description: Schema.String,
  eligibleAllPrograms: Schema.Boolean,
  expectedStartDate: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  location: Schema.String,
  positionTitle: Schema.String,
  postingPrograms: array(Schema.Struct({ program: discoveryProgramRefSchema })),
  postingSkills: array(
    Schema.Struct({
      skill: discoverySkillRefSchema,
      skillType: postingSkillTypeSchema,
    })
  ),
  publishedAt: Schema.NullOr(Schema.Date),
  qualifications: Schema.NullOr(Schema.String),
  responsibilities: Schema.NullOr(Schema.String),
  schedule: Schema.NullOr(Schema.String),
  slug: Schema.String,
  workArrangement: workArrangementSchema,
});

export const publicCompanyPayloadSchema = Schema.Struct({
  address: Schema.String,
  description: Schema.NullOr(Schema.String),
  industry: Schema.String,
  registeredName: Schema.String,
  slug: Schema.String,
  website: Schema.NullOr(Schema.String),
});

export const enrollmentDiscoveryRowSchema = Schema.Struct({
  program: discoveryProgramRefSchema,
  yearLevel: Schema.Finite,
});

export const studentSkillRowSchema = Schema.Struct({
  skill: skillRefSchema,
});

export const discoveryStudentProfileRowSchema = Schema.Struct({
  preferredLocations: Schema.NullOr(Schema.String),
  resumeFileId: Schema.NullOr(Schema.BigInt),
});

export const discoveryApplicationRowSchema = Schema.Struct({
  posting: Schema.Struct({ slug: Schema.String }),
  slug: Schema.String,
  status: applicationStatusSchema,
});

export const discoveryBookmarkRowSchema = Schema.Struct({
  posting: Schema.Struct({ slug: Schema.String }),
});

export const bookmarkPayloadSchema = Schema.Struct({
  posting: Schema.Struct({
    ...intakePosting,
    availableSlots: Schema.Finite,
    company: Schema.Struct({ ...intakeCompany, registeredName: Schema.String }),
    location: Schema.String,
    positionTitle: Schema.String,
    slug: Schema.String,
  }),
});

export const savedSearchRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  filters: jsonObjectSchema,
  id: Schema.BigInt,
  name: Schema.NullOr(Schema.String),
  updatedAt: Schema.Date,
});

export const programOptionRowSchema = Schema.Struct({
  abbreviation: Schema.String,
  name: Schema.String,
  slug: Schema.String,
});
