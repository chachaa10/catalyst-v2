import { Schema } from "effect";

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

const representativeStatusSchema = Schema.Literals(["active", "replaced"]);

const companyDocumentStatusSchema = Schema.Literals([
  "submitted",
  "accepted",
  "rejected",
  "superseded",
]);

const scanStatusSchema = Schema.Literals(["pending", "clean", "infected"]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const nameRowSchema = Schema.Struct({ name: Schema.String });

export const userIdNameRowSchema = Schema.Struct({
  id: Schema.BigInt,
  name: Schema.String,
});

export const companyFactsSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  assignedManagerId: Schema.NullOr(Schema.BigInt),
  createdAt: Schema.Date,
  employerUserId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  registrationNumber: Schema.NullOr(Schema.String),
  registeredName: Schema.String,
  slug: Schema.String,
  status: companyStatusSchema,
  statusReason: Schema.NullOr(Schema.String),
  submittedById: Schema.NullOr(Schema.BigInt),
  suspendedAt: Schema.NullOr(Schema.Date),
  vacantAt: Schema.NullOr(Schema.Date),
  updatedAt: Schema.Date,
  verifiedAt: Schema.NullOr(Schema.Date),
  verifiedById: Schema.NullOr(Schema.BigInt),
});

export const representativeFactsSchema = Schema.Struct({
  companyId: Schema.BigInt,
  createdAt: Schema.Date,
  email: Schema.String,
  fullName: Schema.String,
  id: Schema.BigInt,
  isAuthorizedRepresentative: Schema.Boolean,
  slug: Schema.String,
  status: representativeStatusSchema,
  updatedAt: Schema.Date,
  userId: Schema.NullOr(Schema.BigInt),
});

export const companyDocumentRowSchema = Schema.Struct({
  fileId: Schema.BigInt,
  id: Schema.BigInt,
  reviewFeedback: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: companyDocumentStatusSchema,
  updatedAt: Schema.Date,
  versionNo: Schema.Finite,
});

export const companyDocumentVersionRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  versionNo: Schema.Finite,
});

export const companyListDocumentRowSchema = Schema.Struct({
  companyId: Schema.BigInt,
  createdAt: Schema.Date,
  documentType: Schema.Literals(["registration", "proof_of_authority"]),
  reviewFeedback: Schema.NullOr(Schema.String),
  status: companyDocumentStatusSchema,
  updatedAt: Schema.Date,
  versionNo: Schema.Finite,
});

export const companyReviewerBatchRowSchema = Schema.Struct({
  companyId: Schema.BigInt,
  reviewerId: Schema.BigInt,
});

export const latestCompanyDocumentSchema = Schema.Struct({
  createdAt: Schema.Date,
  reviewFeedback: Schema.NullOr(Schema.String),
  versionNo: Schema.Finite,
});

export const latestReviewerIdRowSchema = Schema.Struct({
  reviewerId: Schema.BigInt,
});

export const fileRowSchema = Schema.Struct({
  id: Schema.BigInt,
  scanStatus: scanStatusSchema,
  slug: Schema.String,
  uploadedById: Schema.BigInt,
});

export const representativeCreatedSchema = representativeFactsSchema;

export const actorIdentityRowSchema = Schema.Struct({
  email: Schema.String,
  name: Schema.String,
});

export const latestReopenRowSchema = Schema.Struct({
  actorId: Schema.NullOr(Schema.BigInt),
  createdAt: Schema.Date,
});

export const representativeDocumentRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  file: Schema.Struct({
    originalFilename: Schema.String,
    sizeBytes: Schema.BigInt,
    slug: Schema.String,
    uploadedById: Schema.BigInt,
  }),
  status: companyDocumentStatusSchema,
  versionNo: Schema.Finite,
});

export const documentHistoryRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  file: Schema.Struct({ uploadedById: Schema.BigInt }),
  reviewFeedback: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: companyDocumentStatusSchema,
  updatedAt: Schema.Date,
});

export const reviewHistoryRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  decision: Schema.Literals([
    "approved",
    "rejected",
    "revision_requested",
    "suspended",
    "reactivated",
  ]),
  reason: Schema.NullOr(Schema.String),
  reviewerId: Schema.BigInt,
  slug: Schema.String,
});

export const ownerIdentityRowSchema = Schema.Struct({
  email: Schema.String,
  name: Schema.String,
});
