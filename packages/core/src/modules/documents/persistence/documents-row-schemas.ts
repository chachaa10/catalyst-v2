import { Schema } from "effect";

const scanStatusSchema = Schema.Literals(["pending", "clean", "infected"]);

const companyDocumentTypeSchema = Schema.Literals([
  "business_permit",
  "registration",
  "tax_id",
  "proof_of_authority",
  "other",
]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const fileRecordSchema = Schema.Struct({
  id: Schema.BigInt,
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  storageKey: Schema.String,
  uploadedById: Schema.BigInt,
});

export const createdFileRowSchema = Schema.Struct({
  scanStatus: scanStatusSchema,
  slug: Schema.String,
});

export const libraryFileRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
});

export const libraryCreatedFileRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
});

export const profileUserIdRowSchema = Schema.Struct({
  userId: Schema.BigInt,
});

export const companyDocumentOwnerRowSchema = Schema.Struct({
  company: Schema.Struct({ slug: Schema.String }),
  documentType: companyDocumentTypeSchema,
});

export const submissionVersionOwnerRowSchema = Schema.Struct({
  submission: Schema.Struct({
    placement: Schema.Struct({ slug: Schema.String }),
  }),
});

export const placementSlugRowSchema = Schema.Struct({
  placement: Schema.Struct({ slug: Schema.String }),
});

export const entitySlugRowSchema = Schema.Struct({
  entitySlug: Schema.NullOr(Schema.String),
});

export const profileResumeRowSchema = Schema.Struct({
  resumeFile: Schema.NullOr(libraryFileRowSchema),
});

export const profileResumeIdRowSchema = Schema.Struct({
  id: Schema.BigInt,
  resumeFile: Schema.NullOr(libraryFileRowSchema),
});

export const userIdRowSchema = Schema.Struct({
  userId: Schema.BigInt,
});

export const storedBytesRowSchema = Schema.Struct({
  _sum: Schema.Struct({
    sizeBytes: Schema.NullOr(
      Schema.Union([Schema.BigInt, Schema.Finite, Schema.String])
    ),
  }),
});

export const expiredFileCandidateRowSchema = Schema.Struct({
  slug: Schema.String,
  storageKey: Schema.String,
});
