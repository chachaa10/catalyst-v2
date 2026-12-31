import { Predicate, Schema } from "effect";

const dateFromRow = Schema.Union([Schema.Date, Schema.DateFromString]);

const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));

const isJsonObject = (value: unknown): value is Schema.JsonObject =>
  Predicate.isObject(value) &&
  !Array.isArray(value) &&
  Schema.is(Schema.Json)(value);

const jsonObjectSchema = Schema.declare<Schema.JsonObject>(isJsonObject);

export const applicationDatabaseStatusSchema = Schema.Literals([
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

export const offerDatabaseStatusSchema = Schema.Literals([
  "pending",
  "accepted",
  "declined",
  "expired",
  "withdrawn",
]);

const enrollmentStatusSchema = Schema.Literals([
  "enrolled",
  "inactive",
  "graduated",
  "withdrawn",
]);

const termStatusSchema = Schema.Literals([
  "upcoming",
  "active",
  "closed",
  "archived",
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

const postingSkillTypeSchema = Schema.Literals(["required", "preferred"]);

const postingTakedownStatusSchema = Schema.NullOr(
  Schema.Literals([
    "taken_down",
    "pending_review",
    "returned",
    "approved",
    "cleared",
  ])
);

const workArrangementSchema = Schema.Literals(["onsite"]);

const scanStatusSchema = Schema.Literals(["pending", "clean", "infected"]);

const programSchema = Schema.Struct({
  abbreviation: Schema.String,
  id: Schema.BigInt,
  name: Schema.String,
  ojtStartYear: Schema.Finite,
  requiredHoursDefault: Schema.Finite,
  slug: Schema.String,
});

const applicationProgramSchema = Schema.Struct({
  abbreviation: Schema.String,
  id: Schema.BigInt,
  name: Schema.String,
  ojtStartYear: Schema.Finite,
  requiredHoursDefault: Schema.Finite,
  slug: Schema.String,
});

const applicationEnrollmentSchema = Schema.Struct({
  program: applicationProgramSchema,
  programId: Schema.BigInt,
  section: Schema.NullOr(Schema.Struct({ generatedName: Schema.String })),
  yearLevel: Schema.Finite,
});

const applicationOfferSchema = Schema.Struct({
  createdAt: Schema.Date,
  declineReason: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  offeredBranchId: Schema.NullOr(Schema.BigInt),
  previousOfferId: Schema.NullOr(Schema.BigInt),
  respondedAt: Schema.NullOr(Schema.Date),
  senderNote: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: offerDatabaseStatusSchema,
  versionNo: Schema.Finite,
  withdrawnReason: Schema.NullOr(Schema.String),
});

export const offerExtensionRequestSchema = Schema.Struct({
  createdAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  decisionReason: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  reason: Schema.NullOr(Schema.String),
  requestedUntil: Schema.Date,
  slug: Schema.String,
  status: Schema.Literals(["pending", "approved", "denied", "superseded"]),
});

const applicationPostingSchema = Schema.Struct({
  allowReapply: Schema.Boolean,
  archivedAt: Schema.NullOr(Schema.Date),
  branchBased: Schema.Boolean,
  branches: array(
    Schema.Struct({
      targetReachedAt: Schema.NullOr(Schema.Date),
      keptOpenAt: Schema.NullOr(Schema.Date),
      closedAt: Schema.NullOr(Schema.Date),
      closeReason: Schema.NullOr(Schema.String),
      id: Schema.BigInt,
      location: Schema.Struct({ address: Schema.String }),
      target: Schema.Finite,
    })
  ),
  company: Schema.Struct({
    registeredName: Schema.String,
    vacantAt: Schema.NullOr(Schema.Date),
  }),
  companyId: Schema.BigInt,
  deadline: Schema.Date,
  id: Schema.BigInt,
  positionTitle: Schema.String,
  postingPrograms: array(Schema.Struct({ program: applicationProgramSchema })),
  postingSkills: array(
    Schema.Struct({
      skill: Schema.Struct({ name: Schema.String, slug: Schema.String }),
      skillType: Schema.Literals(["required", "preferred"]),
    })
  ),
  slug: Schema.String,
  status: postingStatusSchema,
  takedownStatus: postingTakedownStatusSchema,
});

const applicationStudentSkillSchema = Schema.Struct({
  skill: Schema.Struct({
    archivedAt: Schema.NullOr(Schema.Date),
    name: Schema.String,
    slug: Schema.String,
  }),
});

export const applicationRecordSchema = Schema.Struct({
  acknowledgedAt: Schema.NullOr(Schema.Date),
  acknowledgmentText: Schema.NullOr(Schema.String),
  acknowledgmentVersion: Schema.NullOr(Schema.String),
  appliedAt: Schema.Date,
  branch: Schema.NullOr(
    Schema.Struct({
      id: Schema.BigInt,
      location: Schema.Struct({ address: Schema.String }),
    })
  ),
  branchId: Schema.NullOr(Schema.BigInt),
  coverNote: Schema.NullOr(Schema.String),
  decidedAt: Schema.NullOr(Schema.Date),
  decidedById: Schema.NullOr(Schema.BigInt),
  documentsSnapshot: Schema.NullOr(jsonObjectSchema),
  endorsementFile: Schema.NullOr(
    Schema.Struct({
      createdAt: Schema.Date,
      id: Schema.BigInt,
      originalFilename: Schema.String,
      slug: Schema.String,
    })
  ),
  endorsementFileId: Schema.NullOr(Schema.BigInt),
  enrollment: Schema.NullOr(applicationEnrollmentSchema),
  enrollmentId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  offers: array(applicationOfferSchema),
  posting: applicationPostingSchema,
  readAt: Schema.NullOr(Schema.Date),
  recordVersion: Schema.Finite,
  rejectionReason: Schema.NullOr(Schema.String),
  resumeFile: Schema.NullOr(
    Schema.Struct({
      createdAt: Schema.Date,
      id: Schema.BigInt,
      originalFilename: Schema.String,
      scanStatus: scanStatusSchema,
      slug: Schema.String,
    })
  ),
  resumeFileId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: applicationDatabaseStatusSchema,
  student: Schema.Struct({
    email: Schema.String,
    id: Schema.BigInt,
    name: Schema.String,
    phoneNumber: Schema.NullOr(Schema.String),
    studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
    studentSkills: array(applicationStudentSkillSchema),
  }),
  studentId: Schema.BigInt,
  termsSnapshot: Schema.NullOr(jsonObjectSchema),
  withdrawalReason: Schema.NullOr(Schema.String),
  withdrawnAt: Schema.NullOr(Schema.Date),
});

export const offerRecordSchema = Schema.Struct({
  acceptedBranchId: Schema.NullOr(Schema.BigInt),
  alternateBranchConsentAt: Schema.NullOr(Schema.Date),
  alternateBranchConsentText: Schema.NullOr(Schema.String),
  application: Schema.Struct({
    branchId: Schema.NullOr(Schema.BigInt),
    id: Schema.BigInt,
    posting: Schema.Struct({
      company: Schema.Struct({
        registeredName: Schema.String,
        slug: Schema.String,
      }),
      companyId: Schema.BigInt,
      id: Schema.BigInt,
      positionTitle: Schema.String,
      slug: Schema.String,
    }),
    slug: Schema.String,
    status: applicationDatabaseStatusSchema,
    student: Schema.Struct({
      email: Schema.String,
      id: Schema.BigInt,
      name: Schema.String,
    }),
    studentId: Schema.BigInt,
  }),
  applicationId: Schema.BigInt,
  appliedBranchId: Schema.NullOr(Schema.BigInt),
  companyPdfFileId: Schema.NullOr(Schema.BigInt),
  createdAt: Schema.Date,
  declineReason: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  letterSnapshot: Schema.NullOr(jsonObjectSchema),
  offeredBranchId: Schema.NullOr(Schema.BigInt),
  previousOffer: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  previousOfferId: Schema.NullOr(Schema.BigInt),
  respondedAt: Schema.NullOr(Schema.Date),
  resolvedById: Schema.NullOr(Schema.BigInt),
  senderNote: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: offerDatabaseStatusSchema,
  termsSnapshot: Schema.NullOr(jsonObjectSchema),
  versionNo: Schema.Finite,
  withdrawnReason: Schema.NullOr(Schema.String),
});

const allowanceCategorySchema = Schema.NullOr(
  Schema.Literals(["with_allowance", "without_allowance", "to_be_discussed"])
);

export const studentPostingRecordSchema = Schema.Struct({
  applicationRequirements: Schema.NullOr(
    array(
      Schema.Struct({
        instructions: Schema.NullOr(Schema.String),
        key: Schema.String,
        label: Schema.String,
      })
    )
  ),
  branches: array(
    Schema.Struct({
      targetReachedAt: Schema.NullOr(Schema.Date),
      keptOpenAt: Schema.NullOr(Schema.Date),
      closedAt: Schema.NullOr(Schema.Date),
      closeReason: Schema.NullOr(Schema.String),
      id: Schema.BigInt,
      location: Schema.Struct({ address: Schema.String }),
      target: Schema.Finite,
    })
  ),
  allowanceCategory: allowanceCategorySchema,
  allowanceCentavos: Schema.NullOr(Schema.BigInt),
  allowReapply: Schema.Boolean,
  archivedAt: Schema.NullOr(Schema.Date),
  availableSlots: Schema.Finite,
  branchBased: Schema.Boolean,
  company: Schema.Struct({
    address: Schema.String,
    archivedAt: Schema.NullOr(Schema.Date),
    companyRepresentatives: array(Schema.Struct({ fullName: Schema.String })),
    contactEmail: Schema.String,
    contactPhone: Schema.String,
    description: Schema.NullOr(Schema.String),
    employerUserId: Schema.NullOr(Schema.BigInt),
    evidenceObligations: array(
      Schema.Struct({
        corrections: Schema.Finite,
        expiry: Schema.NullOr(dateFromRow),
        extensionStart: Schema.NullOr(dateFromRow),
        pending: Schema.Boolean,
        required: Schema.Boolean,
        submitted: Schema.NullOr(dateFromRow),
      })
    ),
    id: Schema.BigInt,
    industry: Schema.String,
    registeredName: Schema.String,
    slug: Schema.String,
    status: companyStatusSchema,
    suspendedAt: Schema.NullOr(Schema.Date),
    vacantAt: Schema.NullOr(Schema.Date),
    website: Schema.NullOr(Schema.String),
  }),
  companyId: Schema.BigInt,
  deadline: dateFromRow,
  department: Schema.NullOr(Schema.String),
  description: Schema.String,
  eligibleAllPrograms: Schema.Boolean,
  expectedStartDate: Schema.NullOr(dateFromRow),
  id: Schema.BigInt,
  location: Schema.String,
  positionTitle: Schema.String,
  postingPrograms: array(
    Schema.Struct({
      program: programSchema,
      programId: Schema.BigInt,
    })
  ),
  postingSkills: array(
    Schema.Struct({
      skill: Schema.Struct({ name: Schema.String, slug: Schema.String }),
      skillType: postingSkillTypeSchema,
    })
  ),
  qualifications: Schema.NullOr(Schema.String),
  responsibilities: Schema.NullOr(Schema.String),
  reviewReason: Schema.NullOr(Schema.String),
  schedule: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: postingStatusSchema,
  takedownStatus: postingTakedownStatusSchema,
  workArrangement: workArrangementSchema,
});

export const attemptSummaryRowSchema = Schema.Struct({
  appliedAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  rejectionReason: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: applicationDatabaseStatusSchema,
  withdrawalReason: Schema.NullOr(Schema.String),
});

export const enrollmentRecordSchema = Schema.Struct({
  id: Schema.BigInt,
  program: programSchema,
  programId: Schema.BigInt,
  section: Schema.NullOr(
    Schema.Struct({
      generatedName: Schema.String,
      id: Schema.BigInt,
      slug: Schema.String,
    })
  ),
  sectionId: Schema.NullOr(Schema.BigInt),
  status: enrollmentStatusSchema,
  term: Schema.Struct({
    id: Schema.BigInt,
    name: Schema.String,
    status: termStatusSchema,
  }),
  termId: Schema.BigInt,
  yearLevel: Schema.Finite,
});

export const studentApplicationRecordSchema = Schema.Struct({
  acknowledgedAt: Schema.NullOr(Schema.Date),
  acknowledgmentText: Schema.NullOr(Schema.String),
  acknowledgmentVersion: Schema.NullOr(Schema.String),
  appliedAt: Schema.Date,
  branch: Schema.NullOr(
    Schema.Struct({
      id: Schema.BigInt,
      location: Schema.Struct({ address: Schema.String }),
    })
  ),
  branchId: Schema.NullOr(Schema.BigInt),
  coverNote: Schema.NullOr(Schema.String),
  decidedAt: Schema.NullOr(Schema.Date),
  documentsSnapshot: Schema.NullOr(jsonObjectSchema),
  endorsementFile: Schema.NullOr(
    Schema.Struct({
      createdAt: Schema.Date,
      id: Schema.BigInt,
      originalFilename: Schema.String,
      slug: Schema.String,
    })
  ),
  endorsementFileId: Schema.NullOr(Schema.BigInt),
  enrollment: Schema.NullOr(enrollmentRecordSchema),
  enrollmentId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  offers: array(applicationOfferSchema),
  placement: Schema.NullOr(
    Schema.Struct({
      adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
      id: Schema.BigInt,
      requiredHoursSnapshot: Schema.Finite,
      slug: Schema.String,
      status: placementStatusSchema,
    })
  ),
  posting: studentPostingRecordSchema,
  postingId: Schema.BigInt,
  rejectionReason: Schema.NullOr(Schema.String),
  resumeFile: Schema.NullOr(
    Schema.Struct({
      createdAt: Schema.Date,
      id: Schema.BigInt,
      originalFilename: Schema.String,
      scanStatus: scanStatusSchema,
      sizeBytes: Schema.BigInt,
      slug: Schema.String,
    })
  ),
  resumeFileId: Schema.NullOr(Schema.BigInt),
  slug: Schema.String,
  status: applicationDatabaseStatusSchema,
  student: Schema.Struct({
    email: Schema.String,
    givenName: Schema.String,
    id: Schema.BigInt,
    name: Schema.String,
    phoneNumber: Schema.NullOr(Schema.String),
    slug: Schema.String,
    surname: Schema.String,
  }),
  studentId: Schema.BigInt,
  termsSnapshot: Schema.NullOr(jsonObjectSchema),
  withdrawalReason: Schema.NullOr(Schema.String),
});

export const studentOfferRecordSchema = Schema.Struct({
  acceptedBranchId: Schema.NullOr(Schema.BigInt),
  alternateBranchConsentAt: Schema.NullOr(Schema.Date),
  alternateBranchConsentText: Schema.NullOr(Schema.String),
  application: Schema.Struct({
    branch: Schema.NullOr(
      Schema.Struct({
        id: Schema.BigInt,
        location: Schema.Struct({ address: Schema.String }),
      })
    ),
    branchId: Schema.NullOr(Schema.BigInt),
    enrollmentId: Schema.NullOr(Schema.BigInt),
    id: Schema.BigInt,
    posting: studentPostingRecordSchema,
    slug: Schema.String,
    status: applicationDatabaseStatusSchema,
    student: Schema.Struct({
      email: Schema.String,
      id: Schema.BigInt,
      name: Schema.String,
    }),
    studentId: Schema.BigInt,
  }),
  applicationId: Schema.BigInt,
  appliedBranchId: Schema.NullOr(Schema.BigInt),
  companyPdfFile: Schema.NullOr(
    Schema.Struct({
      originalFilename: Schema.String,
      scanStatus: scanStatusSchema,
      slug: Schema.String,
    })
  ),
  companyPdfFileId: Schema.NullOr(Schema.BigInt),
  createdAt: Schema.Date,
  declineReason: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.Date),
  extensionRequests: array(offerExtensionRequestSchema),
  id: Schema.BigInt,
  letterSnapshot: Schema.NullOr(jsonObjectSchema),
  offeredBranchId: Schema.NullOr(Schema.BigInt),
  previousOffer: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  previousOfferId: Schema.NullOr(Schema.BigInt),
  respondedAt: Schema.NullOr(Schema.Date),
  resolvedById: Schema.NullOr(Schema.BigInt),
  senderNote: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: offerDatabaseStatusSchema,
  termsSnapshot: Schema.NullOr(jsonObjectSchema),
  versionNo: Schema.Finite,
  withdrawnReason: Schema.NullOr(Schema.String),
});

export const offerRowSourceSchema = Schema.Struct({
  applicationSlug: Schema.String,
  createdAt: Schema.Date,
  expiresAt: Schema.NullOr(Schema.Date),
  previousOfferId: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: offerDatabaseStatusSchema,
  targetWarning: Schema.NullOr(
    Schema.Struct({
      confirmedPlacements: Schema.Finite,
      exceedsTarget: Schema.Boolean,
      pendingOffers: Schema.Finite,
      projectedTotal: Schema.Finite,
      proposedOffers: Schema.Finite,
      target: Schema.Finite,
    })
  ),
  versionNo: Schema.Finite,
});

export const offerReminderJobPayloadSchema = Schema.Struct({
  applicationSlug: Schema.String,
  companyName: Schema.String,
  deadline: Schema.String,
  kind: Schema.String,
  offerSlug: Schema.String,
  recipientEmail: Schema.String,
  role: Schema.String,
});

export const offerReminderJobRowSchema = Schema.Struct({
  id: Schema.BigInt,
  payload: Schema.NullOr(jsonObjectSchema),
});

export const offerReminderOfferRowSchema = Schema.Struct({
  application: Schema.Struct({
    slug: Schema.String,
    status: applicationDatabaseStatusSchema,
    student: Schema.Struct({ email: Schema.String, id: Schema.BigInt }),
  }),
  expiresAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  slug: Schema.String,
  status: offerDatabaseStatusSchema,
});

export const offerGateFactsRowSchema = Schema.Struct({
  application: Schema.Struct({
    posting: Schema.Struct({
      company: Schema.Struct({ slug: Schema.String }),
    }),
  }),
  offeredById: Schema.BigInt,
});

export const offerContextBranchRowSchema = Schema.Struct({
  targetReachedAt: Schema.NullOr(Schema.Date),
  keptOpenAt: Schema.NullOr(Schema.Date),
  closedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  location: Schema.Struct({ address: Schema.String }),
  target: Schema.Finite,
});

export const offerContextApplicationRowSchema = Schema.Struct({
  branchId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  posting: Schema.Struct({
    branches: array(offerContextBranchRowSchema),
    company: Schema.Struct({ registeredName: Schema.String }),
    companyId: Schema.BigInt,
    id: Schema.BigInt,
    location: Schema.String,
    positionTitle: Schema.String,
    slug: Schema.String,
  }),
  slug: Schema.String,
  status: applicationDatabaseStatusSchema,
  studentId: Schema.BigInt,
  termsSnapshot: Schema.NullOr(jsonObjectSchema),
});

export const offerExtensionDecisionRowSchema = Schema.Struct({
  applicationId: Schema.BigInt,
  id: Schema.BigInt,
  offerId: Schema.BigInt,
  reason: Schema.NullOr(Schema.String),
  requestedUntil: Schema.Date,
  slug: Schema.String,
  status: Schema.Literals(["pending", "approved", "denied", "superseded"]),
});

export const auditWithActorSchema = Schema.Struct({
  action: Schema.String,
  actor: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  actorId: Schema.NullOr(Schema.BigInt),
  actorRole: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  entitySlug: Schema.NullOr(Schema.String),
  id: Schema.BigInt,
  newValues: Schema.NullOr(jsonObjectSchema),
  reason: Schema.NullOr(Schema.String),
});

export const uploadAuditRowSchema = Schema.Struct({
  entityId: Schema.NullOr(Schema.BigInt),
  entitySlug: Schema.NullOr(Schema.String),
  newValues: Schema.NullOr(jsonObjectSchema),
});

export const auditNewValuesRowSchema = Schema.Struct({
  newValues: Schema.NullOr(jsonObjectSchema),
});

export const interviewAuditRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  newValues: Schema.NullOr(jsonObjectSchema),
});

export const interviewApplicationRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: applicationDatabaseStatusSchema,
  studentId: Schema.BigInt,
});

export const studentApplicationDocumentRowSchema = Schema.Struct({
  documentsSnapshot: Schema.NullOr(jsonObjectSchema),
  id: Schema.BigInt,
  resumeFile: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  slug: Schema.String,
  studentId: Schema.BigInt,
});

export const placementSummarySchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: placementStatusSchema,
});

export const adviserAssignmentScopeSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  programId: Schema.NullOr(Schema.BigInt),
  sectionId: Schema.NullOr(Schema.BigInt),
  yearLevel: Schema.NullOr(Schema.Finite),
});

export const applicationTermsSnapshotSchema = Schema.Struct({
  allowanceCategory: Schema.NullOr(Schema.String),
  allowanceCentavos: Schema.NullOr(Schema.Finite),
  allowanceContext: Schema.String,
  applicationRequirements: array(
    Schema.Struct({
      instructions: Schema.NullOr(Schema.String),
      key: Schema.String,
      label: Schema.String,
    })
  ),
  branchId: Schema.NullOr(Schema.String),
  branchName: Schema.NullOr(Schema.String),
  companyName: Schema.String,
  companySlug: Schema.String,
  deadline: Schema.String,
  description: Schema.String,
  eligibleAllPrograms: Schema.Boolean,
  expectedStartDate: Schema.NullOr(Schema.String),
  location: Schema.String,
  programLabel: Schema.String,
  qualifications: Schema.NullOr(Schema.String),
  responsibilities: Schema.NullOr(Schema.String),
  schedule: Schema.NullOr(Schema.String),
  title: Schema.String,
  workArrangement: Schema.String,
});

export const applicationSubmittedDocumentSchema = Schema.Struct({
  documentId: Schema.String,
  fileName: Schema.String,
  key: Schema.String,
  kind: Schema.Literals([
    "resume",
    "endorsement_letter",
    "additional_document",
  ]),
  label: Schema.String,
  requirementKey: Schema.NullOr(Schema.String),
  uploadedAt: Schema.String,
});

export const applicationDocumentsSnapshotSchema = Schema.Struct({
  entries: array(applicationSubmittedDocumentSchema),
});

export const applicationDraftRecordSchema = Schema.Struct({
  branch: Schema.NullOr(
    Schema.Struct({
      id: Schema.BigInt,
      location: Schema.Struct({ address: Schema.String }),
    })
  ),
  branchId: Schema.NullOr(Schema.BigInt),
  coverNote: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  endorsementFile: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  endorsementFileId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  posting: Schema.Struct({
    company: Schema.Struct({ registeredName: Schema.String }),
    location: Schema.String,
    positionTitle: Schema.String,
    slug: Schema.String,
  }),
  postingId: Schema.BigInt,
  requirementFiles: Schema.NullOr(Schema.Record(Schema.String, Schema.String)),
  resumeFile: Schema.NullOr(Schema.Struct({ slug: Schema.String })),
  resumeFileId: Schema.NullOr(Schema.BigInt),
  step: Schema.Literals([1, 2, 3]),
  studentId: Schema.BigInt,
  updatedAt: Schema.Date,
});

export const studentDocumentFileRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  sizeBytes: Schema.BigInt,
  slug: Schema.String,
  uploadedById: Schema.BigInt,
});

export const applicationDocumentFileRowSchema = Schema.Struct({
  mimeType: Schema.String,
  originalFilename: Schema.String,
  scanStatus: scanStatusSchema,
  storageKey: Schema.String,
});

export const expiredOfferDueRowSchema = Schema.Struct({
  application: Schema.Struct({
    slug: Schema.String,
    student: Schema.Struct({
      email: Schema.String,
      id: Schema.BigInt,
    }),
  }),
  expiresAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
});

const externalPlacementStatusSchema = Schema.Literals([
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
  "rejected",
  "withdrawn",
  "confirmed",
]);

export const expiredOfferRowSchema = Schema.Struct({
  application: Schema.Struct({
    id: Schema.BigInt,
    slug: Schema.String,
    student: Schema.Struct({
      email: Schema.String,
      id: Schema.BigInt,
    }),
  }),
  expiresAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  slug: Schema.String,
});

export const offerStudentInitialRowSchema = Schema.Struct({
  application: Schema.Struct({
    postingId: Schema.BigInt,
    studentId: Schema.BigInt,
  }),
  id: Schema.BigInt,
});

export const competingApplicationRowSchema = Schema.Struct({
  id: Schema.BigInt,
  posting: Schema.Struct({
    company: Schema.Struct({ registeredName: Schema.String }),
    positionTitle: Schema.String,
  }),
  slug: Schema.String,
  status: applicationDatabaseStatusSchema,
});

export const competingOfferRowSchema = Schema.Struct({
  application: Schema.Struct({
    posting: Schema.Struct({
      company: Schema.Struct({ registeredName: Schema.String }),
      positionTitle: Schema.String,
    }),
  }),
  expiresAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
});

export const pendingCompetingOfferRowSchema = Schema.Struct({
  application: Schema.Struct({
    posting: Schema.Struct({
      company: Schema.Struct({ registeredName: Schema.String }),
      positionTitle: Schema.String,
    }),
    slug: Schema.String,
  }),
  id: Schema.BigInt,
  slug: Schema.String,
});

export const externalRequestSummaryRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  positionTitle: Schema.String,
  slug: Schema.String,
  status: externalPlacementStatusSchema,
});

export const outstandingExternalRequestRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  id: Schema.BigInt,
  positionTitle: Schema.String,
  slug: Schema.String,
  status: externalPlacementStatusSchema,
});

export const adviserNameRowSchema = Schema.Struct({
  name: Schema.String,
});
