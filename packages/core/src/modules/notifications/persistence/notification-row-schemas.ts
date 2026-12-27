import { Schema } from "effect";

const array = <S extends Schema.Constraint>(schema: S) =>
  Schema.mutable(Schema.Array(schema));

export const notificationTypeSchema = Schema.Literals([
  "account_activation",
  "correction_request",
  "company_verification",
  "company_suspension",
  "employer_claim",
  "posting_review",
  "application",
  "offer",
  "external_placement",
  "document_review",
  "time_record_review",
  "weekly_report_review",
  "deadline",
  "announcement",
  "deployment",
  "termination",
  "completion",
  "new_message",
]);

const jobStatusSchema = Schema.Literals([
  "pending",
  "processing",
  "retry",
  "completed",
  "failed",
]);

export const jobPayloadSchema = Schema.Struct({
  recipientEmail: Schema.optional(Schema.String),
  template: Schema.String,
  variables: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});

export const notificationRowRecordSchema = Schema.Struct({
  body: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  id: Schema.BigInt,
  isRead: Schema.Boolean,
  notificationType: notificationTypeSchema,
  readAt: Schema.NullOr(Schema.Date),
  recipient: Schema.Struct({ email: Schema.String }),
  recipientId: Schema.BigInt,
  slug: Schema.String,
  subjectSlug: Schema.NullOr(Schema.String),
  subjectType: Schema.NullOr(Schema.String),
  title: Schema.String,
});

export const jobRowRecordSchema = Schema.Struct({
  attempts: Schema.Finite,
  completedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  idempotencyKey: Schema.NullOr(Schema.String),
  lastError: Schema.NullOr(Schema.String),
  leaseExpiresAt: Schema.NullOr(Schema.Date),
  payload: jobPayloadSchema,
  status: jobStatusSchema,
});

export const jobRowWithSubjectSchema = Schema.Struct({
  attempts: Schema.Finite,
  completedAt: Schema.NullOr(Schema.Date),
  id: Schema.BigInt,
  idempotencyKey: Schema.NullOr(Schema.String),
  lastError: Schema.NullOr(Schema.String),
  leaseExpiresAt: Schema.NullOr(Schema.Date),
  payload: jobPayloadSchema,
  status: jobStatusSchema,
  subjectId: Schema.BigInt,
});

export const studentNotificationRowRecordSchema = Schema.Struct({
  body: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  id: Schema.BigInt,
  isRead: Schema.Boolean,
  notificationType: notificationTypeSchema,
  readAt: Schema.NullOr(Schema.Date),
  slug: Schema.String,
  subjectSlug: Schema.NullOr(Schema.String),
  subjectType: Schema.NullOr(Schema.String),
  title: Schema.String,
});

export const threadSubjectTypeSchema = Schema.Literals([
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

const threadStatusSchema = Schema.Literals(["open", "closed", "archived"]);

const participantRoleSchema = Schema.NullOr(
  Schema.Literals([
    "requester",
    "reviewer",
    "adviser",
    "company_representative",
    "student",
    "auditor",
    "admin",
  ])
);

export const inboxAudienceUserRowSchema = Schema.Struct({
  email: Schema.String,
  id: Schema.BigInt,
  name: Schema.NullOr(Schema.String),
  role: Schema.String,
});

export const inboxThreadRowRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.BigInt,
  slug: Schema.String,
  status: threadStatusSchema,
  subjectId: Schema.BigInt,
  subjectSlug: Schema.NullOr(Schema.String),
  subjectType: threadSubjectTypeSchema,
  threadMessages: array(
    Schema.Struct({
      body: Schema.String,
      createdAt: Schema.Date,
      sender: Schema.Struct({ name: Schema.String }),
      senderId: Schema.BigInt,
    })
  ),
  threadParticipants: array(
    Schema.Struct({
      participantRole: participantRoleSchema,
      userId: Schema.BigInt,
      user: Schema.Struct({
        email: Schema.String,
        name: Schema.String,
        role: Schema.String,
      }),
    })
  ),
  title: Schema.NullOr(Schema.String),
  updatedAt: Schema.Date,
});

export const inboxMessageRowRecordSchema = Schema.Struct({
  body: Schema.String,
  createdAt: Schema.Date,
  id: Schema.BigInt,
  sender: Schema.Struct({
    name: Schema.String,
    role: Schema.String,
  }),
  senderId: Schema.BigInt,
  slug: Schema.String,
  threadMessageFiles: array(
    Schema.Struct({
      file: Schema.Struct({
        mimeType: Schema.String,
        originalFilename: Schema.String,
        sizeBytes: Schema.BigInt,
        slug: Schema.String,
      }),
    })
  ),
});
