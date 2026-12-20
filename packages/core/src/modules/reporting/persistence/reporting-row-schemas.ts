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

const weeklyReportStatusSchema = Schema.Literals([
  "draft",
  "submitted",
  "needs_revision",
  "approved",
  "rejected",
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

const privacyStatusSchema = Schema.Literals([
  "pending",
  "under_review",
  "approved",
  "rejected",
  "fulfilled",
]);

const privacyTypeSchema = Schema.Literals([
  "access",
  "correction",
  "objection",
  "erasure_blocking",
  "portability",
  "consent_withdrawal",
]);

const termStatusSchema = Schema.Literals([
  "upcoming",
  "active",
  "closed",
  "archived",
]);

const semesterSchema = Schema.Literals(["first", "second", "summer"]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const termWindowRowSchema = Schema.Struct({
  endDate: Schema.Date,
  startDate: Schema.Date,
});

const termLikeSchema = Schema.Struct({
  academicYear: Schema.String,
  semester: semesterSchema,
});

export const ojtPlacementSchema = Schema.Struct({
  enrollment: Schema.NullOr(
    Schema.Struct({
      term: Schema.Struct({
        academicYear: Schema.String,
        semester: semesterSchema,
        slug: Schema.String,
      }),
    })
  ),
  program: Schema.Struct({
    abbreviation: Schema.String,
    requiredHoursDefault: Schema.Finite,
    slug: Schema.String,
  }),
  status: placementStatusSchema,
  timeRecords: array(
    Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) })
  ),
});

export const studentProgressPlacementSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  confirmedAt: Schema.Date,
  documentSubmissions: array(
    Schema.Struct({ status: documentSubmissionStatusSchema })
  ),
  endedAt: Schema.NullOr(Schema.Date),
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  program: Schema.Struct({ abbreviation: Schema.String }),
  requiredHoursSnapshot: Schema.Finite,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  status: placementStatusSchema,
  student: Schema.Struct({
    name: Schema.String,
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  }),
  timeRecords: array(
    Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) })
  ),
  updatedAt: Schema.Date,
});

export const companyEngagementSchema = Schema.Struct({
  placements: array(Schema.Struct({ status: placementStatusSchema })),
  postings: array(
    Schema.Struct({
      applications: array(
        Schema.Struct({
          offers: array(Schema.Struct({ id: Schema.BigInt })),
        })
      ),
      status: postingStatusSchema,
    })
  ),
  registeredName: Schema.String,
  status: companyStatusSchema,
  updatedAt: Schema.Date,
});

export const adviserWorkloadPlacementSchema = Schema.Struct({
  adviser: Schema.NullOr(
    Schema.Struct({
      id: Schema.BigInt,
      name: Schema.String,
    })
  ),
  documentSubmissions: array(
    Schema.Struct({ status: documentSubmissionStatusSchema })
  ),
  section: Schema.NullOr(
    Schema.Struct({
      generatedName: Schema.String,
      id: Schema.BigInt,
    })
  ),
  status: placementStatusSchema,
  updatedAt: Schema.Date,
  weeklyReports: array(
    Schema.Struct({
      status: weeklyReportStatusSchema,
      weekEndDate: Schema.Date,
    })
  ),
});

export const accreditationCompanySchema = Schema.Struct({
  companyRepresentatives: array(Schema.Struct({ fullName: Schema.String })),
  employerUser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  placements: array(
    Schema.Struct({
      enrollment: Schema.NullOr(
        Schema.Struct({
          term: Schema.Struct({
            academicYear: Schema.String,
            semester: semesterSchema,
            slug: Schema.String,
          }),
        })
      ),
      program: Schema.Struct({
        abbreviation: Schema.String,
        id: Schema.BigInt,
        slug: Schema.String,
      }),
    })
  ),
  postings: array(
    Schema.Struct({
      postingPrograms: array(Schema.Struct({ programId: Schema.BigInt })),
    })
  ),
  registeredName: Schema.String,
  status: companyStatusSchema,
  updatedAt: Schema.Date,
  verifiedAt: Schema.NullOr(Schema.Date),
});

export const programGroupRowSchema = Schema.Struct({
  _count: Schema.Struct({ _all: Schema.Finite }),
  programId: Schema.BigInt,
});

export const companyStatusGroupRowSchema = Schema.Struct({
  _count: Schema.Struct({ _all: Schema.Finite }),
  status: companyStatusSchema,
});

export const placementStatusGroupRowSchema = Schema.Struct({
  _count: Schema.Struct({ _all: Schema.Finite }),
  status: placementStatusSchema,
});

export const termPlacementRowSchema = Schema.Struct({
  enrollment: Schema.NullOr(
    Schema.Struct({
      term: termLikeSchema,
    })
  ),
});

export const updatedAtAggregateRowSchema = Schema.Struct({
  _max: Schema.Struct({ updatedAt: Schema.NullOr(Schema.Date) }),
});

export const programLabelRowSchema = Schema.Struct({
  abbreviation: Schema.String,
  id: Schema.BigInt,
});

export const adminTermRowSchema = Schema.Struct({
  academicYear: Schema.String,
  endDate: Schema.Date,
  semester: semesterSchema,
  slug: Schema.String,
  startDate: Schema.Date,
  status: termStatusSchema,
});

export const endDateRowSchema = Schema.Struct({ endDate: Schema.Date });

export const privacyRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  decisionReason: Schema.NullOr(Schema.String),
  description: Schema.String,
  handler: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  id: Schema.BigInt,
  requestType: privacyTypeSchema,
  requester: Schema.Struct({
    name: Schema.String,
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  }),
  requesterId: Schema.BigInt,
  slug: Schema.String,
  status: privacyStatusSchema,
});

export const requesterStudentRowSchema = Schema.Struct({
  studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
});

export const adminEmailRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
});

export const archivedTermItemSchema = Schema.Struct({
  academicYear: Schema.String,
  archivedAt: Schema.NullOr(Schema.Date),
  semester: semesterSchema,
  slug: Schema.String,
  status: termStatusSchema,
});

export const archivedSectionItemSchema = Schema.Struct({
  archivedAt: Schema.NullOr(Schema.Date),
  generatedName: Schema.String,
  program: Schema.Struct({ abbreviation: Schema.String }),
  slug: Schema.String,
  term: termLikeSchema,
});

export const archivedPlacementItemSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  completedAt: Schema.NullOr(Schema.Date),
  endedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: placementStatusSchema,
  student: Schema.Struct({
    name: Schema.String,
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  }),
  updatedAt: Schema.Date,
});

export const archiveAuditEventSchema = Schema.Struct({
  action: Schema.String,
  createdAt: Schema.Date,
  entityId: Schema.NullOr(Schema.BigInt),
  entitySlug: Schema.NullOr(Schema.String),
  entityType: Schema.String,
  id: Schema.BigInt,
  newValues: Schema.NullOr(jsonObjectSchema),
});

export const archivedPlacementRecordSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  completedAt: Schema.NullOr(Schema.Date),
  documentSubmissions: array(
    Schema.Struct({ approvedVersionId: Schema.NullOr(Schema.BigInt) })
  ),
  endedAt: Schema.NullOr(Schema.Date),
  enrollment: Schema.NullOr(Schema.Struct({ term: termLikeSchema })),
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  program: Schema.Struct({ abbreviation: Schema.String }),
  requiredHoursSnapshot: Schema.Finite,
  slug: Schema.String,
  status: placementStatusSchema,
  student: Schema.Struct({
    name: Schema.String,
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  }),
  updatedAt: Schema.Date,
  weeklyReports: array(
    Schema.Struct({ supportingFileId: Schema.NullOr(Schema.BigInt) })
  ),
});

export const archivedTermRecordSchema = Schema.Struct({
  _count: Schema.Struct({ sections: Schema.Finite }),
  academicYear: Schema.String,
  archivedAt: Schema.NullOr(Schema.Date),
  endDate: Schema.Date,
  semester: semesterSchema,
  slug: Schema.String,
  startDate: Schema.Date,
  status: termStatusSchema,
});

export const archivedSectionRecordSchema = Schema.Struct({
  _count: Schema.Struct({ enrollments: Schema.Finite }),
  archivedAt: Schema.NullOr(Schema.Date),
  generatedName: Schema.String,
  program: Schema.Struct({ abbreviation: Schema.String }),
  slug: Schema.String,
  term: termLikeSchema,
  yearLevel: Schema.Finite,
});

export const archivedAuditRecordSchema = Schema.Struct({
  action: Schema.String,
  createdAt: Schema.Date,
  entityId: Schema.NullOr(Schema.BigInt),
  entitySlug: Schema.NullOr(Schema.String),
  entityType: Schema.String,
  id: Schema.BigInt,
  newValues: Schema.NullOr(jsonObjectSchema),
  reason: Schema.NullOr(Schema.String),
});
