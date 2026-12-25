import { Schema } from "effect";

const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));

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

const employerClaimStatusSchema = Schema.Literals([
  "pending",
  "needs_revision",
  "approved",
  "rejected",
  "cancelled",
]);

const placementStatusSchema = Schema.Literals([
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
  "completed",
  "cancelled",
  "terminated",
]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const idSlugRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
});

export const companyRecordSchema = Schema.Struct({
  _count: Schema.Struct({
    placements: Schema.Finite,
    postings: Schema.Finite,
  }),
  address: Schema.String,
  companyRepresentatives: array(
    Schema.Struct({
      email: Schema.String,
      fullName: Schema.String,
      isAuthorizedRepresentative: Schema.Boolean,
      userId: Schema.NullOr(Schema.BigInt),
    })
  ),
  contactEmail: Schema.String,
  contactPhone: Schema.String,
  description: Schema.NullOr(Schema.String),
  employerUserId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  industry: Schema.String,
  registeredName: Schema.String,
  slug: Schema.String,
  status: companyStatusSchema,
  statusReason: Schema.NullOr(Schema.String),
  submittedById: Schema.NullOr(Schema.BigInt),
  vacantAt: Schema.NullOr(Schema.Date),
  vacancyReason: Schema.NullOr(Schema.String),
  verifiedById: Schema.NullOr(Schema.BigInt),
  website: Schema.NullOr(Schema.String),
});

export const claimRecordSchema = Schema.Struct({
  claimant: Schema.Struct({
    id: Schema.BigInt,
    name: Schema.String,
  }),
  company: Schema.Struct({ registeredName: Schema.String }),
  createdAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  reviewReason: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: employerClaimStatusSchema,
});

export const claimWithCompanyIdSchema = Schema.Struct({
  claimant: Schema.Struct({
    id: Schema.BigInt,
    name: Schema.String,
  }),
  company: Schema.Struct({ registeredName: Schema.String }),
  companyId: Schema.BigInt,
  createdAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  reviewReason: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: employerClaimStatusSchema,
});

export const claimCompanyRowSchema = Schema.Struct({
  id: Schema.BigInt,
  registeredName: Schema.String,
  slug: Schema.String,
});

export const addressCompanyRowSchema = Schema.Struct({
  address: Schema.String,
  registeredName: Schema.String,
  slug: Schema.String,
});

export const companyPlacementRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  completedAt: Schema.NullOr(Schema.Date),
  confirmedAt: Schema.Date,
  endedAt: Schema.NullOr(Schema.Date),
  enrollment: Schema.NullOr(Schema.Struct({ yearLevel: Schema.Finite })),
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  program: Schema.Struct({ abbreviation: Schema.String }),
  slug: Schema.String,
  status: placementStatusSchema,
  student: Schema.Struct({ name: Schema.String }),
  supervisorName: Schema.NullOr(Schema.String),
});

export const employerUserIdRowSchema = Schema.Struct({
  employerUserId: Schema.NullOr(Schema.BigInt),
});

export const adminEmailRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
});

export const institutionIdRowSchema = Schema.Struct({
  id: Schema.BigInt,
});

export const accountInstitutionRowSchema = Schema.Struct({
  institutionId: Schema.NullOr(Schema.BigInt),
});

export const pendingClaimRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: employerClaimStatusSchema,
});
