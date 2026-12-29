import { timeRecordStatuses } from "@core/modules/ojt-records/domain/time-record";
import {
  warDayStatusMapSchema,
  warReportStatuses,
} from "@core/modules/ojt-records/domain/war-report";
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

const placementSourceSchema = Schema.Literals(["internal", "external"]);

const timeRecordStatusSchema = Schema.Literals(timeRecordStatuses);

const weeklyReportStatusSchema = Schema.Literals(warReportStatuses);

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

const workArrangementSchema = Schema.NullOr(Schema.Literals(["onsite"]));

const scanStatusSchema = Schema.Literals(["pending", "clean", "infected"]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const nameRowSchema = Schema.Struct({ name: Schema.String });

export const versionNoRowSchema = Schema.Struct({
  versionNo: Schema.Finite,
});

export const workDateRowSchema = Schema.Struct({
  workDate: Schema.Date,
});

const placementViewRecordSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  adviserId: Schema.NullOr(Schema.BigInt),
  company: Schema.Struct({ registeredName: Schema.String }),
  companyId: Schema.BigInt,
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  positionTitle: Schema.String,
  schedule: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: placementStatusSchema,
  studentId: Schema.BigInt,
});

export const journalPlacementRecordSchema = placementViewRecordSchema;

export const timePlacementRecordSchema = placementViewRecordSchema;

export const journalEntryRowSchema = Schema.Struct({
  accomplishments: Schema.String,
  createdAt: Schema.Date,
  journalDate: Schema.Date,
  slug: Schema.String,
  updatedAt: Schema.Date,
});

export const journalOwnedRowSchema = Schema.Struct({
  accomplishments: Schema.String,
  id: Schema.BigInt,
  journalDate: Schema.Date,
  placementId: Schema.BigInt,
  slug: Schema.String,
});

export const journalExistingRowSchema = Schema.Struct({
  accomplishments: Schema.String,
  createdAt: Schema.Date,
  deletedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  journalDate: Schema.Date,
  slug: Schema.String,
  studentId: Schema.BigInt,
  updatedAt: Schema.Date,
});

export const timeRecordRowSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  reviewReason: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: timeRecordStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  timeIn: Schema.Date,
  timeOut: Schema.Date,
  updatedAt: Schema.Date,
  workDate: Schema.Date,
});

export const savedTimeRecordRowSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  slug: Schema.String,
  status: timeRecordStatusSchema,
  timeIn: Schema.Date,
  timeOut: Schema.Date,
  workDate: Schema.Date,
});

export const latestTimeRecordRowSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  timeIn: Schema.Date,
  timeOut: Schema.Date,
  workDate: Schema.Date,
});

export const ownedTimeRecordRowSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  id: Schema.BigInt,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  slug: Schema.String,
  status: timeRecordStatusSchema,
  timeIn: Schema.Date,
  timeOut: Schema.Date,
  workDate: Schema.Date,
});

export const timeActionRowSchema = Schema.Struct({
  slug: Schema.String,
  status: timeRecordStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  workDate: Schema.Date,
});

export const timeOwnedActionRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: timeRecordStatusSchema,
  workDate: Schema.Date,
});

export const timeVoidedRowSchema = Schema.Struct({
  slug: Schema.String,
  status: timeRecordStatusSchema,
  workDate: Schema.Date,
});

export const warFileRecordSchema = Schema.Struct({
  checksumSha256: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  originalFilename: Schema.String,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
});

export const warReportRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  dayStatuses: Schema.NullOr(warDayStatusMapSchema),
  id: Schema.BigInt,
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  reviewedBy: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  slug: Schema.String,
  status: weeklyReportStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  summary: Schema.String,
  supportingFile: Schema.NullOr(warFileRecordSchema),
  updatedAt: Schema.Date,
  weekEndDate: Schema.Date,
  weekStartDate: Schema.Date,
});

export const warPlacementRecordSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  company: Schema.Struct({ registeredName: Schema.String }),
  completedAt: Schema.NullOr(Schema.Date),
  confirmedAt: Schema.Date,
  endedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  positionTitle: Schema.String,
  program: Schema.Struct({
    abbreviation: Schema.String,
    institution: Schema.Struct({ name: Schema.String }),
    name: Schema.String,
  }),
  schedule: Schema.NullOr(Schema.String),
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  status: placementStatusSchema,
  student: Schema.Struct({
    name: Schema.String,
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  }),
  studentId: Schema.BigInt,
  supervisorName: Schema.NullOr(Schema.String),
  slug: Schema.String,
});

export const ownedPlacementRowSchema = Schema.Struct({
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  programId: Schema.BigInt,
  sectionId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: placementStatusSchema,
  studentId: Schema.BigInt,
});

export const warTimeRecordRowSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  slug: Schema.String,
  status: timeRecordStatusSchema,
  timeIn: Schema.Date,
  timeOut: Schema.Date,
  workDate: Schema.Date,
});

export const warHistoryRowSchema = Schema.Struct({
  action: Schema.String,
  actor: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  actorRole: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  entitySlug: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  newValues: Schema.NullOr(jsonObjectSchema),
  reason: Schema.NullOr(Schema.String),
});

export const warJournalRowSchema = Schema.Struct({
  accomplishments: Schema.String,
  journalDate: Schema.Date,
  slug: Schema.String,
  updatedAt: Schema.Date,
});

export const workflowFileRowSchema = Schema.Struct({
  checksumSha256: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  uploadedById: Schema.BigInt,
});

export const workflowPlacementRecordSchema = Schema.Struct({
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

export const workflowVersionSchema = Schema.Struct({
  createdAt: Schema.Date,
  file: Schema.Struct({
    originalFilename: Schema.String,
    sizeBytes: Schema.BigInt,
    slug: Schema.String,
  }),
  fileId: Schema.BigInt,
  id: Schema.BigInt,
  submissionNotes: Schema.NullOr(Schema.String),
  versionNo: Schema.Finite,
});

export const workflowSubmissionRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  documentSubmissionVersions: array(workflowVersionSchema),
  id: Schema.BigInt,
  placement: workflowPlacementRecordSchema,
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

export const workflowWeeklyRecordSchema = Schema.Struct({
  versions: Schema.Array(Schema.Struct({ revision: Schema.Finite })),
  dayStatuses: Schema.NullOr(warDayStatusMapSchema),
  id: Schema.BigInt,
  placement: Schema.Struct({
    adviserId: Schema.NullOr(Schema.BigInt),
    confirmedAt: Schema.Date,
    enrollment: Schema.NullOr(
      Schema.Struct({
        termId: Schema.BigInt,
      })
    ),
    id: Schema.BigInt,
    officialStartDate: Schema.NullOr(Schema.Date),
    programId: Schema.BigInt,
    sectionId: Schema.NullOr(Schema.BigInt),
    slug: Schema.String,
    student: Schema.Struct({
      email: Schema.String,
      id: Schema.BigInt,
      name: Schema.String,
    }),
  }),
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  reviewedById: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: weeklyReportStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  supportingFile: Schema.NullOr(workflowFileRowSchema),
  updatedAt: Schema.Date,
  weekEndDate: Schema.Date,
  weekStartDate: Schema.Date,
});

export const draftTimeRowSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  timeIn: Schema.Date,
  timeOut: Schema.Date,
});

export const warReportListRowSchema = Schema.Struct({
  slug: Schema.String,
  status: weeklyReportStatusSchema,
  updatedAt: Schema.Date,
  weekEndDate: Schema.Date,
  weekStartDate: Schema.Date,
});

export const warReportTimeRowSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  slug: Schema.String,
  timeIn: Schema.Date,
  timeOut: Schema.Date,
  workDate: Schema.Date,
});

export const warReportJournalRowSchema = Schema.Struct({
  accomplishments: Schema.String,
  journalDate: Schema.Date,
});

export const overviewPlacementRecordSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  carryOverMinutes: Schema.Finite,
  company: Schema.Struct({ registeredName: Schema.String }),
  completedAt: Schema.NullOr(Schema.Date),
  confirmedAt: Schema.Date,
  deployedAt: Schema.NullOr(Schema.Date),
  endReason: Schema.NullOr(Schema.String),
  endedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  positionTitle: Schema.String,
  program: Schema.Struct({
    abbreviation: Schema.String,
    name: Schema.String,
  }),
  requiredHoursSnapshot: Schema.Finite,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  slug: Schema.String,
  source: placementSourceSchema,
  status: placementStatusSchema,
});

export const linkedPlacementRecordSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  positionTitle: Schema.String,
  slug: Schema.String,
  status: placementStatusSchema,
});

export const changeRequestRecordSchema = Schema.Struct({
  carryOverMinutesApproved: Schema.NullOr(Schema.Finite),
  createdAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  placement: linkedPlacementRecordSchema,
  reason: Schema.String,
  requestedBy: Schema.Struct({ name: Schema.String }),
  requestType: Schema.Literals([
    "cancellation",
    "termination",
    "transfer",
    "detail_correction",
  ]),
  resultingPlacement: Schema.NullOr(linkedPlacementRecordSchema),
  reviewer: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  slug: Schema.String,
  status: Schema.Literals([
    "pending",
    "under_review",
    "approved",
    "rejected",
    "cancelled",
  ]),
});

export const groupedMinutesRowSchema = Schema.Struct({
  _sum: Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) }),
  placementId: Schema.BigInt,
  status: timeRecordStatusSchema,
});

export const hoursRowSchema = Schema.Struct({
  renderedMinutes: Schema.NullOr(Schema.Finite),
  status: timeRecordStatusSchema,
});

const detailFileSchema = Schema.Struct({
  originalFilename: Schema.String,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
});

export const detailTimeRecordSchema = Schema.Struct({
  breakMinutes: Schema.Finite,
  createdAt: Schema.Date,
  id: Schema.BigInt,
  renderedMinutes: Schema.NullOr(Schema.Finite),
  reviewReason: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  revisionOf: Schema.NullOr(
    Schema.Struct({
      renderedMinutes: Schema.NullOr(Schema.Finite),
      reviewReason: Schema.NullOr(Schema.String),
      slug: Schema.String,
      status: timeRecordStatusSchema,
      workDate: Schema.Date,
    })
  ),
  slug: Schema.String,
  status: timeRecordStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  timeIn: Schema.Date,
  timeOut: Schema.Date,
  workDate: Schema.Date,
});

export const detailWeeklyReportSchema = Schema.Struct({
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: weeklyReportStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  supportingFile: Schema.NullOr(detailFileSchema),
  supportingFileId: Schema.NullOr(Schema.BigInt),
  weekEndDate: Schema.Date,
  weekStartDate: Schema.Date,
});

export const detailSubmissionSchema = Schema.Struct({
  approvedVersion: Schema.NullOr(Schema.Struct({ file: detailFileSchema })),
  documentSubmissionVersions: array(Schema.Struct({ file: detailFileSchema })),
  id: Schema.BigInt,
  requirement: Schema.Struct({
    isRequired: Schema.Boolean,
    name: Schema.String,
    slug: Schema.String,
    stage: requirementStageSchema,
  }),
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  status: documentSubmissionStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
});

export const detailPlacementRecordSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  carryOverMinutes: Schema.Finite,
  company: Schema.Struct({ registeredName: Schema.String }),
  completedAt: Schema.NullOr(Schema.Date),
  confirmedAt: Schema.Date,
  deployedAt: Schema.NullOr(Schema.Date),
  certificateReceipts: array(
    Schema.Struct({
      certifiedHours: Schema.Int,
      receivedAt: Schema.Date,
    })
  ),
  documentSubmissions: array(detailSubmissionSchema),
  endReason: Schema.NullOr(Schema.String),
  endedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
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
  student: Schema.Struct({ name: Schema.String }),
  supervisorContact: Schema.NullOr(Schema.String),
  supervisorName: Schema.NullOr(Schema.String),
  timeRecords: array(detailTimeRecordSchema),
  weeklyReports: array(detailWeeklyReportSchema),
  workArrangement: workArrangementSchema,
  workLocation: Schema.NullOr(Schema.String),
});

export const weeklyOwnedRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: weeklyReportStatusSchema,
});

export const existingWarRowSchema = Schema.Struct({
  dayStatuses: Schema.NullOr(warDayStatusMapSchema),
  summary: Schema.String,
  id: Schema.BigInt,
  status: weeklyReportStatusSchema,
});

export const requirementStageRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  versionNo: Schema.Finite,
});

export const journalDeleteRowSchema = Schema.Struct({
  id: Schema.BigInt,
  journalDate: Schema.Date,
  slug: Schema.String,
});

export const weekStartDateRowSchema = Schema.Struct({
  weekStartDate: Schema.Date,
});

export const idSlugRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
});

export const warRowRecordSchema = Schema.Struct({
  reviewFeedback: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: weeklyReportStatusSchema,
  submittedAt: Schema.NullOr(Schema.Date),
  supportingFile: Schema.NullOr(workflowFileRowSchema),
  weekStartDate: Schema.Date,
});

export const warVersionLookupRowSchema = Schema.Struct({
  contentSha256: Schema.String,
  file: Schema.Struct({ checksumSha256: Schema.NullOr(Schema.String) }),
  id: Schema.BigInt,
  revision: Schema.Finite,
});

export const warTemplateRowSchema = Schema.Struct({
  id: Schema.BigInt,
  requirement: Schema.Struct({
    scopeProgramId: Schema.NullOr(Schema.BigInt),
    scopeSectionId: Schema.NullOr(Schema.BigInt),
  }),
  versionNo: Schema.Finite,
});
