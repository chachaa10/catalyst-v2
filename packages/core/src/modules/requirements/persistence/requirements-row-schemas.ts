import { requirementSubmissionModes } from "@core/shared/requirement-mode";
import { Schema } from "effect";

const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));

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

const documentSubmissionStatusSchema = Schema.Literals([
  "pending_submission",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
  "rejected",
  "superseded",
  "waived",
]);

const requirementStageSchema = Schema.Literals([
  "pre_deployment",
  "during",
  "completion",
]);

const scanStatusSchema = Schema.Literals(["pending", "clean", "infected"]);

const requirementSubmissionModeSchema = Schema.Literals(
  requirementSubmissionModes
);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const idSlugRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
});

export const versionNoRowSchema = Schema.Struct({
  versionNo: Schema.Finite,
});

export const enrollmentRecordSchema = Schema.Struct({
  id: Schema.BigInt,
  program: Schema.Struct({ abbreviation: Schema.String }),
  programId: Schema.BigInt,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  sectionId: Schema.NullOr(Schema.BigInt),
  term: Schema.Struct({ name: Schema.String }),
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});

export const placementRecordSchema = Schema.Struct({
  carryOverMinutes: Schema.Finite,
  company: Schema.Struct({ registeredName: Schema.String }),
  enrollment: Schema.NullOr(enrollmentRecordSchema),
  id: Schema.BigInt,
  pefThresholdHoursSnapshot: Schema.NullOr(Schema.Finite),
  requiredHoursSnapshot: Schema.Finite,
  slug: Schema.String,
  status: placementStatusSchema,
});

export const aggregateMinutesRowSchema = Schema.Struct({
  _sum: Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) }),
});

export const requirementRecordSchema = Schema.Struct({
  allowedFileFormats: Schema.NullOr(Schema.String),
  deadline: Schema.NullOr(Schema.String),
  documentSubmissions: array(
    Schema.Struct({
      approvedVersionId: Schema.NullOr(Schema.BigInt),
      createdAt: Schema.Date,
      documentSubmissionVersions: array(
        Schema.Struct({
          createdAt: Schema.Date,
          file: Schema.Struct({
            originalFilename: Schema.String,
            sizeBytes: Schema.BigInt,
            slug: Schema.String,
          }),
          id: Schema.BigInt,
          isCurrent: Schema.Boolean,
          submissionNotes: Schema.NullOr(Schema.String),
          versionNo: Schema.Finite,
        })
      ),
      id: Schema.BigInt,
      physicalReceivedAt: Schema.NullOr(Schema.Date),
      physicalReceivedNote: Schema.NullOr(Schema.String),
      physicalReceivedBy: Schema.NullOr(Schema.Struct({ name: Schema.String })),
      requirementTemplate: Schema.NullOr(
        Schema.Struct({ versionNo: Schema.Finite })
      ),
      requirementTemplateId: Schema.NullOr(Schema.BigInt),
      reviewFeedback: Schema.NullOr(Schema.String),
      reviewedAt: Schema.NullOr(Schema.Date),
      reviewedBy: Schema.NullOr(Schema.Struct({ name: Schema.String })),
      slug: Schema.String,
      status: documentSubmissionStatusSchema,
      submittedAt: Schema.NullOr(Schema.Date),
    })
  ),
  id: Schema.BigInt,
  instructions: Schema.NullOr(Schema.String),
  isRequired: Schema.Boolean,
  name: Schema.String,
  requirementTemplates: array(
    Schema.Struct({
      createdAt: Schema.Date,
      file: Schema.Struct({
        originalFilename: Schema.String,
        scanStatus: scanStatusSchema,
        sizeBytes: Schema.BigInt,
        slug: Schema.String,
      }),
      id: Schema.BigInt,
      variant: Schema.NullOr(Schema.String),
      versionNo: Schema.Finite,
    })
  ),
  scopeProgram: Schema.NullOr(
    Schema.Struct({
      abbreviation: Schema.String,
      name: Schema.String,
    })
  ),
  scopeProgramId: Schema.NullOr(Schema.BigInt),
  scopeSection: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  scopeSectionId: Schema.NullOr(Schema.BigInt),
  scopeTerm: Schema.NullOr(
    Schema.Struct({
      code: Schema.String,
      name: Schema.String,
    })
  ),
  scopeTermId: Schema.NullOr(Schema.BigInt),
  scopeYearLevel: Schema.NullOr(Schema.Finite),
  slug: Schema.String,
  stage: requirementStageSchema,
  submissionMode: requirementSubmissionModeSchema,
});

export const placementLookupRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
});

export const requirementLookupRowSchema = Schema.Struct({
  allowedFileFormats: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  name: Schema.String,
  slug: Schema.String,
});

export const submissionDetailRowSchema = Schema.Struct({
  approvedVersionId: Schema.NullOr(Schema.BigInt),
  physicalReceivedAt: Schema.NullOr(Schema.Date),
  physicalReceivedById: Schema.NullOr(Schema.BigInt),
  physicalReceivedNote: Schema.NullOr(Schema.String),
  requirementTemplate: Schema.NullOr(
    Schema.Struct({ id: Schema.BigInt, versionNo: Schema.Finite })
  ),
  requirementTemplateId: Schema.NullOr(Schema.BigInt),
  documentSubmissionVersions: array(
    Schema.Struct({
      createdAt: Schema.Date,
      file: Schema.Struct({
        mimeType: Schema.String,
        originalFilename: Schema.String,
        scanStatus: scanStatusSchema,
        sizeBytes: Schema.BigInt,
        slug: Schema.String,
      }),
      id: Schema.BigInt,
      isCurrent: Schema.Boolean,
      versionNo: Schema.Finite,
    })
  ),
  id: Schema.BigInt,
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: documentSubmissionStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
});

export const draftFileRowSchema = Schema.Struct({
  id: Schema.BigInt,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  slug: Schema.String,
  uploadedById: Schema.BigInt,
});

export const uploadFileRowSchema = Schema.Struct({
  id: Schema.BigInt,
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  uploadedById: Schema.BigInt,
});

export const templateRequirementRowSchema = Schema.Struct({
  id: Schema.BigInt,
  name: Schema.String,
  slug: Schema.String,
});

export const templateFileRowSchema = Schema.Struct({
  file: Schema.Struct({
    originalFilename: Schema.String,
    scanStatus: scanStatusSchema,
    storageKey: Schema.String,
  }),
  versionNo: Schema.Finite,
});

export const templateVersionRowSchema = Schema.Struct({
  id: Schema.BigInt,
  versionNo: Schema.Finite,
});

export const clearanceRequirementRowSchema = Schema.Struct({
  id: Schema.BigInt,
  submissionMode: requirementSubmissionModeSchema,
});

export const clearanceSubmissionRowSchema = Schema.Struct({
  approvedVersionId: Schema.NullOr(Schema.BigInt),
  physicalReceivedAt: Schema.NullOr(Schema.Date),
  requirementId: Schema.BigInt,
  status: documentSubmissionStatusSchema,
});

export const folderFileRowSchema = Schema.Struct({
  id: Schema.BigInt,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  uploadedById: Schema.BigInt,
});

export const folderPlacementRowSchema = Schema.Struct({
  enrollment: Schema.NullOr(Schema.Struct({ termId: Schema.BigInt })),
  id: Schema.BigInt,
  programId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
});

export const folderSubmissionRowSchema = Schema.Struct({
  documentSubmissionVersions: array(
    Schema.Struct({
      createdAt: Schema.Date,
      file: Schema.Struct({
        originalFilename: Schema.String,
        sizeBytes: Schema.BigInt,
        slug: Schema.String,
      }),
      id: Schema.BigInt,
      submissionNotes: Schema.NullOr(Schema.String),
      versionNo: Schema.Finite,
    })
  ),
  id: Schema.BigInt,
  slug: Schema.String,
  status: documentSubmissionStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  updatedAt: Schema.Date,
});

export const discardFileRowSchema = Schema.Struct({
  id: Schema.BigInt,
  uploadedById: Schema.BigInt,
});

export const requirementAdviserScopeSchema = Schema.Struct({
  programId: Schema.NullOr(Schema.BigInt),
  section: Schema.NullOr(Schema.Struct({ programId: Schema.BigInt })),
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.BigInt,
  yearLevel: Schema.NullOr(Schema.Finite),
});
