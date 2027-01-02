import { jsonObjectRowSchema } from "@core/shared/persistence-row";
import { Schema } from "effect";

const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));

export const jsonObjectSchema = jsonObjectRowSchema;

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

const announcementStatusSchema = Schema.Literals([
  "draft",
  "published",
  "archived",
]);

const announcementScopeTypeSchema = Schema.Literals([
  "system_wide",
  "term",
  "program",
  "year_level",
  "section",
]);

const scanStatusSchema = Schema.Literals(["pending", "clean", "infected"]);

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

const weeklyReportStatusSchema = Schema.Literals([
  "draft",
  "submitted",
  "needs_revision",
  "approved",
  "rejected",
]);

const externalRequestStatusSchema = Schema.Literals([
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
  "rejected",
  "withdrawn",
  "confirmed",
]);

const externalCompanyReviewStatusSchema = Schema.NullOr(
  Schema.Literals([
    "pending",
    "approved",
    "rejected",
    "revision_requested",
    "not_required",
  ])
);

const userRoleSchema = Schema.Literals([
  "admin",
  "auditor",
  "company_representative",
  "student",
  "adviser",
]);

const userStatusSchema = Schema.Literals([
  "pending_activation",
  "active",
  "deactivated",
  "archived",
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

const companySourceSchema = Schema.Literals([
  "employer_registered",
  "student_submitted",
]);

const placementSourceSchema = Schema.Literals(["internal", "external"]);

const workArrangementSchema = Schema.NullOr(Schema.Literals(["onsite"]));

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const adviserNameRowSchema = Schema.Struct({
  id: Schema.BigInt,
  name: Schema.String,
});

export const placementMinutesRowSchema = Schema.Struct({
  renderedMinutes: Schema.NullOr(Schema.Finite),
});

export const placementApprovedMinutesRowSchema = Schema.Struct({
  placementId: Schema.BigInt,
  renderedMinutes: Schema.NullOr(Schema.Finite),
});

export const placementListingRecordSchema = Schema.Struct({
  adviserId: Schema.NullOr(Schema.BigInt),
  company: Schema.Struct({
    registeredName: Schema.String,
    slug: Schema.String,
  }),
  completedAt: Schema.NullOr(Schema.Date),
  confirmedAt: Schema.Date,
  endedAt: Schema.NullOr(Schema.Date),
  enrollment: Schema.NullOr(
    Schema.Struct({ term: Schema.Struct({ slug: Schema.String }) })
  ),
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  program: Schema.Struct({ slug: Schema.String }),
  requiredHoursSnapshot: Schema.Finite,
  section: Schema.NullOr(
    Schema.Struct({
      slug: Schema.String,
      term: Schema.Struct({ slug: Schema.String }),
    })
  ),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: placementStatusSchema,
  student: Schema.Struct({
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  }),
  studentId: Schema.BigInt,
  supervisorName: Schema.NullOr(Schema.String),
});

export const endPlacementCurrentRowSchema = Schema.Struct({
  endedAt: Schema.NullOr(Schema.Date),
  endReason: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: placementStatusSchema,
});

export const endedPlacementRowSchema = Schema.Struct({
  endedAt: Schema.NullOr(Schema.Date),
  endReason: Schema.NullOr(Schema.String),
  slug: Schema.String,
});

export const fileRefRowSchema = Schema.Struct({
  originalFilename: Schema.String,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
});

const fileSelectRowSchema = Schema.Struct({
  checksumSha256: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  uploadedById: Schema.BigInt,
});

const recordsDocumentSubmissionSchema = Schema.Struct({
  documentSubmissionVersions: array(
    Schema.Struct({ versionNo: Schema.Finite })
  ),
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  status: documentSubmissionStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
});

export const recordsPlacementRecordSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  carryOverMinutes: Schema.Finite,
  company: Schema.Struct({ registeredName: Schema.String }),
  completedAt: Schema.NullOr(Schema.Date),
  confirmedAt: Schema.Date,
  deployedAt: Schema.NullOr(Schema.Date),
  documentSubmissions: array(recordsDocumentSubmissionSchema),
  endedAt: Schema.NullOr(Schema.Date),
  endReason: Schema.NullOr(Schema.String),
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  positionTitle: Schema.String,
  program: Schema.Struct({
    abbreviation: Schema.String,
    name: Schema.String,
  }),
  requiredHoursSnapshot: Schema.Finite,
  schedule: Schema.NullOr(Schema.String),
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  slug: Schema.String,
  source: placementSourceSchema,
  status: placementStatusSchema,
  supervisorContact: Schema.NullOr(Schema.String),
  supervisorName: Schema.NullOr(Schema.String),
  timeRecords: array(
    Schema.Struct({
      renderedMinutes: Schema.NullOr(Schema.Finite),
      status: Schema.Literals([
        "draft",
        "submitted",
        "needs_revision",
        "approved",
        "rejected",
        "voided",
      ]),
    })
  ),
  workArrangement: workArrangementSchema,
  workLocation: Schema.NullOr(Schema.String),
});

export const recordsSchedulePlacementSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  slug: Schema.String,
});

export const requirementRecordSchema = Schema.Struct({
  deadline: Schema.NullOr(Schema.Date),
  name: Schema.String,
  scopeProgramId: Schema.NullOr(Schema.BigInt),
  scopeSectionId: Schema.NullOr(Schema.BigInt),
  scopeTermId: Schema.NullOr(Schema.BigInt),
  scopeYearLevel: Schema.NullOr(Schema.Finite),
  slug: Schema.String,
  stage: requirementStageSchema,
});

export const enrollmentMatchRowSchema = Schema.Struct({
  programId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});

export const weeklyReportSummaryRowSchema = Schema.Struct({
  slug: Schema.String,
  status: weeklyReportStatusSchema,
  weekEndDate: Schema.Date,
  weekStartDate: Schema.Date,
});

export const announcementRecordSchema = Schema.Struct({
  author: Schema.Struct({ name: Schema.String }),
  authorId: Schema.BigInt,
  archivedAt: Schema.NullOr(Schema.Date),
  body: Schema.String,
  expiresAt: Schema.NullOr(Schema.Date),
  programId: Schema.NullOr(Schema.BigInt),
  publishAt: Schema.Date,
  requiresAcknowledgment: Schema.Boolean,
  scopeType: announcementScopeTypeSchema,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: announcementStatusSchema,
  termId: Schema.NullOr(Schema.BigInt),
  title: Schema.String,
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const announcementAssignmentRowSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
});

export const announcementSectionSchema = Schema.Struct({
  generatedName: Schema.String,
  id: Schema.BigInt,
  programId: Schema.BigInt,
  slug: Schema.String,
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});

export const ownedAnnouncementRowSchema = Schema.Struct({
  authorId: Schema.BigInt,
  programId: Schema.NullOr(Schema.BigInt),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: announcementStatusSchema,
  termId: Schema.NullOr(Schema.BigInt),
});

export const placementAdviserScopeAssignmentSchema = Schema.Struct({
  programId: Schema.NullOr(Schema.BigInt),
  section: Schema.NullOr(
    Schema.Struct({
      programId: Schema.BigInt,
      termId: Schema.BigInt,
    })
  ),
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.BigInt,
});

export const studentEnrollmentEmailRowSchema = Schema.Struct({
  student: Schema.Struct({
    email: Schema.String,
    id: Schema.BigInt,
  }),
});

export const assignmentSectionLookupSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  section: Schema.NullOr(announcementSectionSchema),
  sectionId: Schema.NullOr(Schema.BigInt),
});

export const announcementFeedRecordSchema = Schema.Struct({
  edited: Schema.Boolean,
  important: Schema.Boolean,
  announcementFiles: array(
    Schema.Struct({
      file: Schema.Struct({
        originalFilename: Schema.String,
        sizeBytes: Schema.BigInt,
        slug: Schema.String,
      }),
    })
  ),
  archiveReason: Schema.NullOr(Schema.String),
  archivedAt: Schema.NullOr(Schema.Date),
  author: Schema.Struct({
    name: Schema.String,
    role: userRoleSchema,
  }),
  authorId: Schema.BigInt,
  body: Schema.String,
  expiresAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  program: Schema.NullOr(
    Schema.Struct({
      abbreviation: Schema.String,
      name: Schema.String,
    })
  ),
  programId: Schema.NullOr(Schema.BigInt),
  publishAt: Schema.Date,
  requiresAcknowledgment: Schema.Boolean,
  scopeType: announcementScopeTypeSchema,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: announcementStatusSchema,
  term: Schema.NullOr(
    Schema.Struct({
      code: Schema.String,
      name: Schema.String,
    })
  ),
  termId: Schema.NullOr(Schema.BigInt),
  title: Schema.String,
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const announcementReceiptRowSchema = Schema.Struct({
  acknowledgedAt: Schema.NullOr(Schema.Date),
  readAt: Schema.NullOr(Schema.Date),
});

export const announcementReceiptWithIdRowSchema = Schema.Struct({
  acknowledgedAt: Schema.NullOr(Schema.Date),
  announcementId: Schema.BigInt,
  readAt: Schema.NullOr(Schema.Date),
});

export const announcementAttachmentRowSchema = Schema.Struct({
  announcementFiles: array(
    Schema.Struct({
      file: Schema.Struct({
        originalFilename: Schema.String,
        scanStatus: scanStatusSchema,
        sizeBytes: Schema.BigInt,
        slug: Schema.String,
        storageKey: Schema.String,
      }),
    })
  ),
  programId: Schema.NullOr(Schema.BigInt),
  scopeType: announcementScopeTypeSchema,
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.NullOr(Schema.BigInt),
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const placementAdviserScopeRowSchema = Schema.Struct({
  adviserId: Schema.NullOr(Schema.BigInt),
});

export const assignmentIdRowSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
});

export const templateRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  file: Schema.Struct({
    mimeType: Schema.String,
    originalFilename: Schema.String,
    scanStatus: scanStatusSchema,
    sizeBytes: Schema.BigInt,
    slug: Schema.String,
    storageKey: Schema.String,
  }),
  requirement: Schema.Struct({
    instructions: Schema.NullOr(Schema.String),
    slug: Schema.String,
  }),
  requirementId: Schema.BigInt,
  slug: Schema.String,
  versionNo: Schema.Finite,
});

export const templateRequirementRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  versionNo: Schema.Finite,
});

export const templateFileRowSchema = Schema.Struct({
  id: Schema.BigInt,
  scanStatus: scanStatusSchema,
});

export const versionNoRowSchema = Schema.Struct({
  versionNo: Schema.Finite,
});

export const enrollmentSectionRowSchema = Schema.Struct({
  section: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  sectionId: Schema.NullOr(Schema.BigInt),
});

export const assignmentSectionSlugRowSchema = Schema.Struct({
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
});

export const weeklyRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  placement: Schema.Struct({
    confirmedAt: Schema.Date,
    company: Schema.Struct({ registeredName: Schema.String }),
    id: Schema.BigInt,
    slug: Schema.String,
    student: Schema.Struct({ name: Schema.String }),
  }),
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: weeklyReportStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  supportingFile: Schema.NullOr(
    Schema.Struct({
      checksumSha256: Schema.NullOr(Schema.String),
      originalFilename: Schema.String,
      sizeBytes: Schema.BigInt,
      slug: Schema.String,
    })
  ),
  updatedAt: Schema.Date,
  weekEndDate: Schema.Date,
  weekStartDate: Schema.Date,
});

export const timeRecordAggregateRowSchema = Schema.Struct({
  placementId: Schema.BigInt,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  status: Schema.Literals([
    "draft",
    "submitted",
    "needs_revision",
    "approved",
    "rejected",
    "voided",
  ]),
  workDate: Schema.Date,
});

export const journalAggregateRowSchema = Schema.Struct({
  journalDate: Schema.Date,
  placementId: Schema.BigInt,
});

export const narrativeRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  documentSubmissionVersions: array(
    Schema.Struct({
      file: fileRefRowSchema,
      versionNo: Schema.Finite,
    })
  ),
  placement: Schema.Struct({
    carryOverMinutes: Schema.Finite,
    company: Schema.Struct({ registeredName: Schema.String }),
    id: Schema.BigInt,
    requiredHoursSnapshot: Schema.Finite,
    slug: Schema.String,
    student: Schema.Struct({ name: Schema.String }),
  }),
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: documentSubmissionStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
});

export const adviserPlacementRowSchema = Schema.Struct({
  _count: Schema.Struct({
    weeklyReports: Schema.Finite,
  }),
  carryOverMinutes: Schema.Finite,
  company: Schema.Struct({ registeredName: Schema.String }),
  confirmedAt: Schema.Date,
  documentSubmissions: array(
    Schema.Struct({ status: documentSubmissionStatusSchema })
  ),
  officialStartDate: Schema.NullOr(Schema.Date),
  program: Schema.Struct({ abbreviation: Schema.String }),
  requiredHoursSnapshot: Schema.Finite,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  slug: Schema.String,
  status: placementStatusSchema,
  student: Schema.Struct({ name: Schema.String }),
  timeRecords: array(
    Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) })
  ),
});

export const sectionContextRowSchema = Schema.Struct({
  adviser: Schema.Struct({ name: Schema.String }),
  section: Schema.NullOr(
    Schema.Struct({
      _count: Schema.Struct({
        enrollments: Schema.Finite,
      }),
      generatedName: Schema.String,
      program: Schema.Struct({
        abbreviation: Schema.String,
        name: Schema.String,
        requiredHoursDefault: Schema.Finite,
      }),
      slug: Schema.String,
      term: Schema.Struct({ slug: Schema.String }),
    })
  ),
  slug: Schema.String,
});

export const sectionAssignmentRowSchema = Schema.Struct({
  adviser: Schema.Struct({ name: Schema.String }),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
});

export const studentEnrollmentContextRowSchema = Schema.Struct({
  section: Schema.NullOr(
    Schema.Struct({
      _count: Schema.Struct({
        enrollments: Schema.Finite,
      }),
      generatedName: Schema.String,
      program: Schema.Struct({
        abbreviation: Schema.String,
        name: Schema.String,
        requiredHoursDefault: Schema.Finite,
      }),
      slug: Schema.String,
      term: Schema.Struct({ slug: Schema.String }),
    })
  ),
  sectionId: Schema.NullOr(Schema.BigInt),
});

export const studentPlacementRecordSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  carryOverMinutes: Schema.Finite,
  company: Schema.Struct({ registeredName: Schema.String }),
  confirmedAt: Schema.Date,
  documentSubmissions: array(
    Schema.Struct({ status: documentSubmissionStatusSchema })
  ),
  officialStartDate: Schema.NullOr(Schema.Date),
  program: Schema.Struct({ abbreviation: Schema.String }),
  requiredHoursSnapshot: Schema.Finite,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  slug: Schema.String,
  source: placementSourceSchema,
  status: placementStatusSchema,
  supervisorName: Schema.NullOr(Schema.String),
  timeRecords: array(
    Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) })
  ),
});

export const placementCoreRecordSchema = Schema.Struct({
  adviser: Schema.NullOr(
    Schema.Struct({
      id: Schema.BigInt,
      name: Schema.String,
    })
  ),
  adviserId: Schema.NullOr(Schema.BigInt),
  application: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  applicationId: Schema.NullOr(Schema.BigInt),
  carryOverMinutes: Schema.Finite,
  company: Schema.Struct({
    registeredName: Schema.String,
    slug: Schema.String,
  }),
  companyId: Schema.BigInt,
  confirmedAt: Schema.Date,
  enrollment: Schema.NullOr(
    Schema.Struct({
      id: Schema.BigInt,
      programId: Schema.BigInt,
      sectionId: Schema.NullOr(Schema.BigInt),
      termId: Schema.BigInt,
    })
  ),
  enrollmentId: Schema.NullOr(Schema.BigInt),
  externalRequestId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  program: Schema.Struct({
    abbreviation: Schema.String,
    id: Schema.BigInt,
    institutionId: Schema.BigInt,
    requiredHoursDefault: Schema.Finite,
  }),
  programId: Schema.BigInt,
  requiredHoursSnapshot: Schema.Finite,
  section: Schema.NullOr(
    Schema.Struct({
      generatedName: Schema.String,
      id: Schema.BigInt,
      termId: Schema.BigInt,
    })
  ),
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  source: placementSourceSchema,
  status: placementStatusSchema,
  student: Schema.Struct({
    email: Schema.String,
    id: Schema.BigInt,
    name: Schema.String,
  }),
  studentId: Schema.BigInt,
  supervisorName: Schema.NullOr(Schema.String),
});

export const workflowEnrollmentRowSchema = Schema.Struct({
  id: Schema.BigInt,
  program: Schema.Struct({
    institutionId: Schema.BigInt,
    requiredHoursDefault: Schema.Finite,
  }),
  programId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
  student: Schema.Struct({ email: Schema.String }),
  termId: Schema.BigInt,
});

export const submissionVersionSchema = Schema.Struct({
  createdAt: Schema.Date,
  file: fileRefRowSchema,
  fileId: Schema.BigInt,
  id: Schema.BigInt,
  submissionNotes: Schema.NullOr(Schema.String),
  versionNo: Schema.Finite,
});

export const submissionRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  documentSubmissionVersions: array(submissionVersionSchema),
  id: Schema.BigInt,
  placement: placementCoreRecordSchema,
  requirement: Schema.Struct({ slug: Schema.String }),
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  reviewedById: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: documentSubmissionStatusSchema,
  studentId: Schema.BigInt,
  submittedAt: Schema.NullOr(Schema.Date),
  updatedAt: Schema.Date,
});

export const workflowFileRowSchema = fileSelectRowSchema;

export const workflowAdviserRowSchema = Schema.Struct({
  id: Schema.BigInt,
  name: Schema.String,
  role: userRoleSchema,
  status: userStatusSchema,
});

export const adviserAssignmentAdviserIdRowSchema = Schema.Struct({
  adviserId: Schema.BigInt,
});

export const externalRequestCompanySchema = Schema.Struct({
  address: Schema.String,
  archivedAt: Schema.NullOr(Schema.Date),
  companyRepresentatives: array(
    Schema.Struct({
      email: Schema.String,
      fullName: Schema.String,
      jobTitle: Schema.NullOr(Schema.String),
      phoneNumber: Schema.NullOr(Schema.String),
      status: Schema.Literals(["active", "replaced"]),
    })
  ),
  contactEmail: Schema.String,
  contactPhone: Schema.String,
  description: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  industry: Schema.String,
  mergedIntoId: Schema.NullOr(Schema.BigInt),
  registeredName: Schema.String,
  slug: Schema.String,
  source: companySourceSchema,
  status: companyStatusSchema,
  submittedById: Schema.NullOr(Schema.BigInt),
  suspendedAt: Schema.NullOr(Schema.Date),
  website: Schema.NullOr(Schema.String),
});

const externalProofFileSchema = Schema.Struct({
  id: Schema.BigInt,
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  storageKey: Schema.String,
  uploadedById: Schema.BigInt,
});

const externalRequestBaseFields = {
  adviserReviewReason: Schema.NullOr(Schema.String),
  company: externalRequestCompanySchema,
  companyId: Schema.BigInt,
  companyReviewStatus: externalCompanyReviewStatusSchema,
  createdAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  enrollmentId: Schema.NullOr(Schema.BigInt),
  expectedEndDate: Schema.NullOr(Schema.Date),
  expectedStartDate: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  managerReviewReason: Schema.NullOr(Schema.String),
  positionTitle: Schema.String,
  proofOfAcceptanceFile: Schema.NullOr(externalProofFileSchema),
  proofOfAcceptanceFileId: Schema.BigInt,
  responsibilities: Schema.NullOr(Schema.String),
  reviewedByAdviserId: Schema.NullOr(Schema.BigInt),
  reviewedByManagerId: Schema.NullOr(Schema.BigInt),
  schedule: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: externalRequestStatusSchema,
  studentNotes: Schema.NullOr(Schema.String),
  submittedAt: Schema.NullOr(Schema.Date),
  supervisorContact: Schema.NullOr(Schema.String),
  supervisorName: Schema.NullOr(Schema.String),
  updatedAt: Schema.Date,
  workArrangement: workArrangementSchema,
  workLocation: Schema.NullOr(Schema.String),
};

export const externalRequestDetailRowSchema = Schema.Struct({
  ...externalRequestBaseFields,
  placement: Schema.NullOr(
    Schema.Struct({
      adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
      confirmedAt: Schema.Date,
      requiredHoursSnapshot: Schema.Finite,
      slug: Schema.String,
      status: placementStatusSchema,
    })
  ),
});

export const externalRequestBasicRowSchema = Schema.Struct({
  ...externalRequestBaseFields,
});

export const verifiedCompanyRowSchema = Schema.Struct({
  address: Schema.String,
  contactEmail: Schema.String,
  contactPhone: Schema.String,
  description: Schema.NullOr(Schema.String),
  industry: Schema.String,
  registeredName: Schema.String,
  slug: Schema.String,
  website: Schema.NullOr(Schema.String),
});

export const externalRequestListRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  companyReviewStatus: externalCompanyReviewStatusSchema,
  positionTitle: Schema.String,
  slug: Schema.String,
  status: externalRequestStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  updatedAt: Schema.Date,
});

export const ongoingPlacementRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  status: placementStatusSchema,
});

export const ongoingExternalRequestRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  companyReviewStatus: externalCompanyReviewStatusSchema,
  positionTitle: Schema.String,
  slug: Schema.String,
  status: externalRequestStatusSchema,
});

export const proofFileRowSchema = Schema.Struct({
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  storageKey: Schema.String,
  uploadedById: Schema.BigInt,
});

export const competingApplicationRowSchema = Schema.Struct({
  posting: Schema.Struct({
    company: Schema.Struct({ registeredName: Schema.String }),
    positionTitle: Schema.String,
  }),
  slug: Schema.String,
  status: Schema.Literals([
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
  ]),
});

export const pendingOfferRowSchema = Schema.Struct({
  application: Schema.Struct({ slug: Schema.String }),
  slug: Schema.String,
  status: Schema.Literals([
    "pending",
    "accepted",
    "declined",
    "expired",
    "withdrawn",
  ]),
});

export const externalHistoryAuditRowSchema = Schema.Struct({
  action: Schema.String,
  createdAt: Schema.Date,
  newValues: Schema.NullOr(jsonObjectSchema),
  reason: Schema.NullOr(Schema.String),
});

export const proofHistoryAuditRowSchema = Schema.Struct({
  newValues: Schema.NullOr(jsonObjectSchema),
});

export const enrollmentHoursRowSchema = Schema.Struct({
  program: Schema.Struct({ requiredHoursDefault: Schema.Finite }),
});

export const userInstitutionRowSchema = Schema.Struct({
  institutionId: Schema.NullOr(Schema.BigInt),
});

export const proofVersionFileRowSchema = Schema.Struct({
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
});

export const proofDownloadFileRowSchema = Schema.Struct({
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  storageKey: Schema.String,
  uploadedById: Schema.BigInt,
});

export const externalPlacementRequestProofRowSchema = Schema.Struct({
  proofOfAcceptanceFile: Schema.NullOr(proofDownloadFileRowSchema),
});

export const companyIdentityRowSchema = Schema.Struct({
  address: Schema.String,
  contactEmail: Schema.String,
  contactPhone: Schema.String,
  description: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  industry: Schema.String,
  registeredName: Schema.String,
  slug: Schema.String,
  source: companySourceSchema,
  status: companyStatusSchema,
  submittedById: Schema.NullOr(Schema.BigInt),
  website: Schema.NullOr(Schema.String),
});

export const cleanupCompanyRowSchema = Schema.Struct({
  address: Schema.String,
  id: Schema.BigInt,
  registeredName: Schema.String,
  slug: Schema.String,
  source: companySourceSchema,
  status: companyStatusSchema,
  submittedById: Schema.NullOr(Schema.BigInt),
});

export const adviserScopeAssignmentSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  programId: Schema.NullOr(Schema.BigInt),
  sectionId: Schema.NullOr(Schema.BigInt),
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const adviserScopedAssignmentSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  programId: Schema.NullOr(Schema.BigInt),
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.BigInt,
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const simpleRoleStatusRowSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  banned: Schema.Boolean,
  role: userRoleSchema,
  status: userStatusSchema,
});

export const externalEnrollmentRowSchema = Schema.Struct({
  id: Schema.BigInt,
  program: Schema.Struct({
    requiredHoursDefault: Schema.Finite,
    status: Schema.Literals(["active", "inactive", "archived"]),
  }),
  programId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});

export const externalAdviserRowSchema = Schema.Struct({
  name: Schema.String,
});

export const convertedApplicationRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: Schema.Literals([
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
  ]),
});

export const convertedOfferRowSchema = Schema.Struct({
  application: Schema.Struct({ slug: Schema.String }),
  id: Schema.BigInt,
  slug: Schema.String,
  status: Schema.Literals([
    "pending",
    "accepted",
    "declined",
    "expired",
    "withdrawn",
  ]),
});

export const convertedRequestRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: externalRequestStatusSchema,
});

export const fileSlugRowSchema = Schema.Struct({ slug: Schema.String });

export const userInstitutionOnlyRowSchema = Schema.Struct({
  institutionId: Schema.NullOr(Schema.BigInt),
});

export const announcementFeedScopeRecordSchema = Schema.Struct({
  programId: Schema.NullOr(Schema.BigInt),
  scopeType: announcementScopeTypeSchema,
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.NullOr(Schema.BigInt),
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const resolvedSectionSchema = Schema.Struct({
  id: Schema.BigInt,
  programId: Schema.BigInt,
  slug: Schema.String,
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});

export const assignmentResolvedSectionLookupSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  section: Schema.NullOr(resolvedSectionSchema),
  sectionId: Schema.NullOr(Schema.BigInt),
});

export const programHoursRowSchema = Schema.Struct({
  requiredHoursDefault: Schema.Finite,
});

export const applicationForPlacementSchema = Schema.Struct({
  enrollmentId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  posting: Schema.Struct({
    companyId: Schema.BigInt,
    id: Schema.BigInt,
    location: Schema.String,
    positionTitle: Schema.String,
    postingPrograms: array(Schema.Struct({ programId: Schema.BigInt })),
    schedule: Schema.NullOr(Schema.String),
    workArrangement: Schema.Literals(["onsite"]),
  }),
  status: Schema.Literals([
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
  ]),
  studentId: Schema.BigInt,
});

export const deliveryApplicationRowSchema = Schema.Struct({
  posting: Schema.Struct({
    company: Schema.Struct({ registeredName: Schema.String }),
    positionTitle: Schema.String,
  }),
  slug: Schema.String,
  status: Schema.Literals([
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
  ]),
});

export const externalProofFileWithIdSchema = Schema.Struct({
  id: Schema.BigInt,
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  storageKey: Schema.String,
  uploadedById: Schema.BigInt,
});

export const externalOtherRequestRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  slug: Schema.String,
  status: externalRequestStatusSchema,
});

export const verifiedCompanyCandidateSchema = verifiedCompanyRowSchema;
