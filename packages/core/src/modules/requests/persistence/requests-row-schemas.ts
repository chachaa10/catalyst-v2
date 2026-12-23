import type { Prisma } from "@catalyst-v2/db/generated";
import { jsonObjectRowSchema } from "@core/shared/persistence-row";
import { Predicate, Schema } from "effect";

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

const placementRequestTypeSchema = Schema.Literals([
  "cancellation",
  "termination",
  "transfer",
  "detail_correction",
]);

const placementRequestStatusSchema = Schema.Literals([
  "pending",
  "under_review",
  "approved",
  "rejected",
  "cancelled",
]);

const protectedChangeStatusSchema = Schema.Literals([
  "pending",
  "under_review",
  "approved",
  "rejected",
  "cancelled",
  "superseded",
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

const complaintStatusSchema = Schema.Literals([
  "submitted",
  "under_investigation",
  "resolved",
  "dismissed",
]);

const threadStatusSchema = Schema.Literals(["open", "closed", "archived"]);

const threadSubjectTypeSchema = Schema.Literals([
  "document_submission",
  "company_verification",
  "internship_application",
  "time_record",
  "weekly_report",
  "account_correction",
  "company_complaint",
  "placement_request",
  "external_placement_request",
  "employer_claim",
  "posting",
  "announcement",
]);

const userRoleSchema = Schema.Literals([
  "admin",
  "auditor",
  "company_representative",
  "student",
  "adviser",
]);

export const idRowSchema = Schema.Struct({ id: Schema.BigInt });

export const slugRowSchema = Schema.Struct({ slug: Schema.String });

export const idSlugRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
});

export const threadLinkRowSchema = Schema.Struct({
  slug: Schema.String,
  status: threadStatusSchema,
});

export const threadRowSchema = Schema.Struct({
  slug: Schema.String,
  status: threadStatusSchema,
  subjectId: Schema.BigInt,
  subjectType: threadSubjectTypeSchema,
});

const jsonValueSchema = Schema.declare<Prisma.JsonValue>(
  (value): value is Prisma.JsonValue =>
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    Array.isArray(value) ||
    Predicate.isObject(value)
);

export const settingValueRowSchema = Schema.Struct({
  settingValue: jsonValueSchema,
});

export const prefillUserRowSchema = Schema.Struct({
  birthday: Schema.NullOr(Schema.Date),
  email: Schema.String,
  extensionName: Schema.NullOr(Schema.String),
  gender: Schema.NullOr(Schema.String),
  givenName: Schema.String,
  middleName: Schema.NullOr(Schema.String),
  role: userRoleSchema,
  staffProfile: Schema.NullOr(
    Schema.Struct({ employeeId: Schema.NullOr(Schema.String) })
  ),
  studentProfile: Schema.NullOr(Schema.Struct({ studentId: Schema.String })),
  surname: Schema.String,
});

export const requestPlacementRowSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  company: Schema.Struct({ registeredName: Schema.String }),
  positionTitle: Schema.String,
});

export const placementListRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  placement: requestPlacementRowSchema,
  requestType: placementRequestTypeSchema,
  slug: Schema.String,
  status: placementRequestStatusSchema,
});

export const correctionListRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  previousValues: Schema.NullOr(jsonObjectSchema),
  proposedChanges: Schema.NullOr(jsonObjectSchema),
  slug: Schema.String,
  status: protectedChangeStatusSchema,
});

export const privacyListRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  description: Schema.String,
  id: Schema.BigInt,
  requestType: privacyTypeSchema,
  slug: Schema.String,
  status: privacyStatusSchema,
});

export const complaintListRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  createdAt: Schema.Date,
  id: Schema.BigInt,
  slug: Schema.String,
  status: complaintStatusSchema,
  subject: Schema.String,
});

export const placementRequestDetailRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  decidedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  placement: Schema.Struct({
    adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
    company: Schema.Struct({ registeredName: Schema.String }),
    officialCompletionDate: Schema.NullOr(Schema.Date),
    officialStartDate: Schema.NullOr(Schema.Date),
    positionTitle: Schema.String,
    requiredHoursSnapshot: Schema.Finite,
    schedule: Schema.NullOr(Schema.String),
    status: placementStatusSchema,
    timeRecords: array(
      Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) })
    ),
  }),
  previousValues: Schema.NullOr(jsonObjectSchema),
  proposedChanges: Schema.NullOr(jsonObjectSchema),
  reason: Schema.String,
  requestType: placementRequestTypeSchema,
  reviewReason: Schema.NullOr(Schema.String),
  slug: Schema.String,
  status: placementRequestStatusSchema,
});

export const correctionDetailRowSchema = Schema.Struct({
  createdAt: Schema.Date,
  evidenceFile: Schema.NullOr(
    Schema.Struct({
      mimeType: Schema.String,
      originalFilename: Schema.String,
      sizeBytes: Schema.BigInt,
      slug: Schema.String,
    })
  ),
  id: Schema.BigInt,
  previousValues: Schema.NullOr(jsonObjectSchema),
  proposedChanges: Schema.NullOr(jsonObjectSchema),
  reason: Schema.String,
  reviewReason: Schema.NullOr(Schema.String),
  reviewedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: protectedChangeStatusSchema,
});

export const complaintDetailRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  createdAt: Schema.Date,
  details: Schema.String,
  id: Schema.BigInt,
  placement: Schema.NullOr(Schema.Struct({ positionTitle: Schema.String })),
  resolutionReason: Schema.NullOr(Schema.String),
  resolvedAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  status: complaintStatusSchema,
  subject: Schema.String,
});

export const placementRequestContextRowSchema = Schema.Struct({
  adviser: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  company: Schema.Struct({ registeredName: Schema.String }),
  officialStartDate: Schema.NullOr(Schema.Date),
  positionTitle: Schema.String,
  requiredHoursSnapshot: Schema.Finite,
  status: placementStatusSchema,
  timeRecords: array(
    Schema.Struct({ renderedMinutes: Schema.NullOr(Schema.Finite) })
  ),
});

export const companyOptionRowSchema = Schema.Struct({
  company: Schema.Struct({
    id: Schema.BigInt,
    registeredName: Schema.String,
  }),
});

export const placementContextRowSchema = Schema.Struct({
  id: Schema.BigInt,
  status: placementStatusSchema,
});

export const placementForRequestRowSchema = Schema.Struct({
  adviser: Schema.NullOr(
    Schema.Struct({
      archivedAt: Schema.NullOr(Schema.Date),
      id: Schema.BigInt,
      name: Schema.String,
      role: userRoleSchema,
    })
  ),
  company: Schema.Struct({ registeredName: Schema.String }),
  id: Schema.BigInt,
  officialCompletionDate: Schema.NullOr(Schema.Date),
  officialStartDate: Schema.NullOr(Schema.Date),
  positionTitle: Schema.String,
  schedule: Schema.NullOr(Schema.String),
  status: placementStatusSchema,
});

export const pendingPlacementRequestRowSchema = Schema.Struct({
  reason: Schema.String,
  requestType: placementRequestTypeSchema,
});

export const studentUserRowSchema = Schema.Struct({
  id: Schema.BigInt,
  studentProfile: Schema.NullOr(Schema.Struct({ id: Schema.BigInt })),
});

export const adminUserRowSchema = Schema.Struct({
  id: Schema.BigInt,
  role: userRoleSchema,
});

export const correctionActorRowSchema = Schema.Struct({
  id: Schema.BigInt,
  role: userRoleSchema,
  studentProfile: Schema.NullOr(Schema.Struct({ id: Schema.BigInt })),
});

export const complaintCreatedRowSchema = Schema.Struct({
  company: Schema.Struct({ registeredName: Schema.String }),
  slug: Schema.String,
  subject: Schema.String,
});

export const withdrawPlacementRowSchema = Schema.Struct({
  id: Schema.BigInt,
  placement: Schema.Struct({
    company: Schema.Struct({ registeredName: Schema.String }),
  }),
  requestType: placementRequestTypeSchema,
  slug: Schema.String,
  status: placementRequestStatusSchema,
});

export const withdrawCorrectionRowSchema = Schema.Struct({
  id: Schema.BigInt,
  slug: Schema.String,
  status: protectedChangeStatusSchema,
});

export const withdrawPrivacyRowSchema = Schema.Struct({
  status: privacyStatusSchema,
});

export const withdrawComplaintRowSchema = Schema.Struct({
  status: complaintStatusSchema,
});
