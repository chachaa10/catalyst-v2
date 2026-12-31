import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from "@prisma/orm-postgres/migration";

import type { Contract as End } from "../../snapshots/a7eedf3e227df40142b3b2103d1b1ee0b16035ab37865d057dc42048595f20fa/contract";
import endContract from "../../snapshots/a7eedf3e227df40142b3b2103d1b1ee0b16035ab37865d057dc42048595f20fa/contract.json" with { type: "json" };

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: "public" }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "AdviserAssignmentStatus",
        members: ["active", "revoked", "superseded"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "AllowanceCategory",
        members: ["with_allowance", "without_allowance", "to_be_discussed"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "AnnouncementScopeType",
        members: ["system_wide", "term", "program", "year_level", "section"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "AnnouncementStatus",
        members: ["draft", "published", "archived"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ApplicationStatus",
        members: [
          "submitted",
          "under_review",
          "shortlisted",
          "offered",
          "rejected",
          "withdrawn",
          "closed",
          "expired",
          "offer_accepted",
          "offer_declined",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "CompanyDocumentStatus",
        members: ["submitted", "accepted", "rejected", "superseded"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "CompanyDocumentType",
        members: [
          "business_permit",
          "registration",
          "tax_id",
          "proof_of_authority",
          "other",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "CompanySource",
        members: ["employer_registered", "student_submitted"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "CompanyStatus",
        members: [
          "draft",
          "pending_verification",
          "needs_revision",
          "verified",
          "rejected",
          "suspended",
          "inactive",
          "archived",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ComplaintStatus",
        members: ["submitted", "under_investigation", "resolved", "dismissed"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "DocumentSubmissionStatus",
        members: [
          "pending_submission",
          "submitted",
          "under_review",
          "needs_revision",
          "approved",
          "rejected",
          "superseded",
          "waived",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "DuplicateReviewStatus",
        members: ["possible", "confirmed", "dismissed"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "EmployerClaimStatus",
        members: [
          "pending",
          "needs_revision",
          "approved",
          "rejected",
          "cancelled",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "EnrollmentStatus",
        members: ["enrolled", "inactive", "graduated", "withdrawn"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ExternalCompanyReviewStatus",
        members: [
          "pending",
          "approved",
          "rejected",
          "revision_requested",
          "not_required",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ExternalPlacementStatus",
        members: [
          "draft",
          "submitted",
          "under_review",
          "needs_revision",
          "approved",
          "rejected",
          "withdrawn",
          "confirmed",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "FileVisibility",
        members: ["private", "public"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "InterviewAttendanceOutcome",
        members: ["completed", "absent"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "InterviewCancellationKind",
        members: [
          "withdrawal",
          "rejection",
          "competing_closure",
          "takedown",
          "vacancy",
          "representative",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "InterviewMode",
        members: ["onsite", "phone", "video"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "InterviewRescheduleStatus",
        members: [
          "pending",
          "approved",
          "alternative_proposed",
          "declined",
          "withdrawn",
          "cancelled",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "JobStatus",
        members: ["pending", "processing", "retry", "completed", "failed"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "JobType",
        members: [
          "email_notification",
          "file_scan",
          "export_generation",
          "storage_reconciliation",
          "retention_purge",
          "posting_deadline",
          "offer_reminder",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "JournalStatus",
        members: ["draft", "saved"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "MoaProposalKind",
        members: ["revision", "company_terms"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "MoaProposalStatus",
        members: ["submitted", "approved", "rejected"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "NotificationType",
        members: [
          "account_activation",
          "correction_request",
          "company_verification",
          "employer_claim",
          "posting_review",
          "application",
          "offer",
          "external_placement",
          "document_review",
          "time_record_review",
          "deadline",
          "announcement",
          "deployment",
          "termination",
          "completion",
          "new_message",
          "company_suspension",
          "weekly_report_review",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "OfferExtensionStatus",
        members: ["pending", "approved", "denied", "superseded"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "OfferStatus",
        members: ["pending", "accepted", "declined", "expired", "withdrawn"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "OvertimeAuthorizationStatus",
        members: ["pending", "approved", "denied"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ParticipantRole",
        members: [
          "requester",
          "reviewer",
          "adviser",
          "company_representative",
          "student",
          "auditor",
          "admin",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PlacementHoldSource",
        members: ["school", "company"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PlacementHoldStatus",
        members: ["active", "released"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PlacementRequestStatus",
        members: [
          "pending",
          "under_review",
          "approved",
          "rejected",
          "cancelled",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PlacementRequestType",
        members: [
          "cancellation",
          "termination",
          "transfer",
          "detail_correction",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PlacementSource",
        members: ["internal", "external"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PlacementStatus",
        members: [
          "pending_requirements",
          "pending_deployment",
          "active",
          "inactive",
          "pending_completion_review",
          "completed",
          "cancelled",
          "terminated",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PolicyType",
        members: ["terms_and_conditions", "data_privacy_notice"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PostingSkillType",
        members: ["required", "preferred"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PostingStatus",
        members: [
          "draft",
          "pending_review",
          "needs_revision",
          "approved",
          "published",
          "rejected",
          "closed",
          "inactive",
          "archived",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PrivacyRequestStatus",
        members: [
          "pending",
          "under_review",
          "approved",
          "rejected",
          "fulfilled",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "PrivacyRequestType",
        members: [
          "access",
          "correction",
          "objection",
          "erasure_blocking",
          "portability",
          "consent_withdrawal",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ProgramStatus",
        members: ["active", "inactive", "archived"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ProtectedChangeStatus",
        members: [
          "pending",
          "under_review",
          "approved",
          "rejected",
          "cancelled",
          "superseded",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "RepresentativeStatus",
        members: ["active", "replaced"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "RequirementFrequency",
        members: ["once", "daily", "weekly"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "RequirementStage",
        members: ["pre_deployment", "during", "completion"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "RequirementStatus",
        members: ["active", "archived"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "RequirementSubmissionMode",
        members: ["physical", "digital", "both", "either"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ScanStatus",
        members: ["pending", "clean", "infected"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "SectionStatus",
        members: ["active", "archived"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "Semester",
        members: ["first", "second", "summer"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "TermStatus",
        members: ["upcoming", "active", "closed", "archived"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ThreadStatus",
        members: ["open", "closed", "archived"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "ThreadSubjectType",
        members: [
          "document_submission",
          "company_verification",
          "internship_application",
          "time_record",
          "account_correction",
          "company_complaint",
          "placement_request",
          "external_placement_request",
          "employer_claim",
          "posting",
          "weekly_report",
          "announcement",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "TimeRecordStatus",
        members: [
          "draft",
          "submitted",
          "needs_revision",
          "approved",
          "rejected",
          "voided",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "UserRole",
        members: [
          "admin",
          "auditor",
          "company_representative",
          "student",
          "adviser",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "UserStatus",
        members: ["pending_activation", "active", "deactivated", "archived"],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "VerificationDecision",
        members: [
          "approved",
          "rejected",
          "revision_requested",
          "suspended",
          "reactivated",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "VerificationKind",
        members: [
          "registration",
          "proposal",
          "claim",
          "replacement",
          "change",
          "renewal",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "VerificationState",
        members: [
          "submitted",
          "reviewing",
          "revision",
          "resubmitted",
          "approved",
          "rejected",
          "withdrawn",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "WeeklyReportStatus",
        members: [
          "draft",
          "submitted",
          "needs_revision",
          "approved",
          "rejected",
        ],
      }),
      this.createNativeEnumType({
        schema: "public",
        typeName: "WorkArrangement",
        members: ["onsite"],
      }),
      this.createTable({
        schema: "public",
        table: "academic_terms",
        columns: [
          col("academic_year", "character varying(20)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 20 } },
          }),
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("auto_activate_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("auto_close_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("code", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("end_date", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("institution_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("name", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("semester", '"Semester"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "Semester" },
            },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("start_date", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("status", '"TermStatus"', {
            notNull: true,
            default: lit("upcoming"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "TermStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "account_correction_requests",
        columns: [
          col("applied_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("evidence_file_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("new_email_verified_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("previous_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("proposed_changes", "jsonb", {
            notNull: true,
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("reason", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("record_version", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("requester_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("review_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("reviewer_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"ProtectedChangeStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ProtectedChangeStatus" },
            },
          }),
          col("target_user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "accounts",
        columns: [
          col("access_token", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("access_token_expires_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("account_id", "character varying(255)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 255 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id_token", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("password", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("provider_id", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("refresh_token", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("refresh_token_expires_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("scope", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "adviser_assignments",
        columns: [
          col("adviser_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("assigned_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("program_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("revoke_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("revoked_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("section_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"AdviserAssignmentStatus"', {
            notNull: true,
            default: lit("active"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "AdviserAssignmentStatus" },
            },
          }),
          col("term_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("year_level", "int4", { codecRef: { codecId: "pg/int4@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "announcement_files",
        columns: [
          col("announcement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "announcement_receipts",
        columns: [
          col("acknowledged_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("announcement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("read_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "announcements",
        columns: [
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("audience_resolved", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("author_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("body", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("edited", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("expires_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("important", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("program_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("publish_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("requires_acknowledgment", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("scheduled_audience", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("scope_type", '"AnnouncementScopeType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "AnnouncementScopeType" },
            },
          }),
          col("section_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"AnnouncementStatus"', {
            notNull: true,
            default: lit("draft"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "AnnouncementStatus" },
            },
          }),
          col("term_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("title", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("year_level", "int4", { codecRef: { codecId: "pg/int4@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "application_drafts",
        columns: [
          col("branch_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("cover_note", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("endorsement_file_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("posting_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requirement_files", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("resume_file_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("step", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "applications",
        columns: [
          col("acknowledged_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("acknowledgment_text", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("acknowledgment_version", "character varying(20)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 20 } },
          }),
          col("applied_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("branch_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("cover_note", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("documents_snapshot", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("endorsement_file_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("enrollment_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("posting_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("read_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("record_version", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("rejection_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("resume_file_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"ApplicationStatus"', {
            notNull: true,
            default: lit("submitted"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ApplicationStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("terms_snapshot", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("withdrawal_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("withdrawn_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "audit_logs",
        columns: [
          col("action", "character varying(80)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 80 } },
          }),
          col("actor_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("actor_role", "character varying(30)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("entity_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("entity_slug", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("entity_type", "character varying(50)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 50 } },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("ip_address", "character varying(45)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 45 } },
          }),
          col("new_values", "jsonb", { codecRef: { codecId: "pg/jsonb@1" } }),
          col("previous_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("request_id", "uuid", { codecRef: { codecId: "pg/uuid@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "certificate_receipts",
        columns: [
          col("adviser_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("certified_hours", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("received_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "communication_threads",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"ThreadStatus"', {
            notNull: true,
            default: lit("open"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ThreadStatus" },
            },
          }),
          col("subject_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("subject_slug", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("subject_type", '"ThreadSubjectType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ThreadSubjectType" },
            },
          }),
          col("title", "character varying(200)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "companies",
        columns: [
          col("address", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("archived_from_status", '"CompanyStatus"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "CompanyStatus" },
            },
          }),
          col("assigned_manager_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("contact_email", "character varying(254)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 254 } },
          }),
          col("contact_phone", "character varying(30)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("description", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("employer_user_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("industry", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("institution_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("logo_file_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("merged_into_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("record_version", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("registered_name", "character varying(255)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 255 } },
          }),
          col("registration_number", "character varying(100)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("restoration_pending", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("source", '"CompanySource"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "CompanySource" },
            },
          }),
          col("status", '"CompanyStatus"', {
            notNull: true,
            default: lit("draft"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "CompanyStatus" },
            },
          }),
          col("status_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("submitted_by_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("suspended_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("vacancy_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("vacant_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("verified_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("verified_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("website", "character varying(255)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 255 } },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "company_branches",
        columns: [
          col("address", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "company_change_requests",
        columns: [
          col("applied_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("evidence_file_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("previous_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("proposed_changes", "jsonb", {
            notNull: true,
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("reason", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("record_version", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("requester_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requires_reverification", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("review_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("reviewer_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"ProtectedChangeStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ProtectedChangeStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "company_complaints",
        columns: [
          col("assigned_manager_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("complainant_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("details", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("placement_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("resolution_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("resolved_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"ComplaintStatus"', {
            notNull: true,
            default: lit("submitted"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ComplaintStatus" },
            },
          }),
          col("subject", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "company_documents",
        columns: [
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("document_type", '"CompanyDocumentType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "CompanyDocumentType" },
            },
          }),
          col("file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("review_feedback", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"CompanyDocumentStatus"', {
            notNull: true,
            default: lit("submitted"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "CompanyDocumentStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("version_no", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "company_duplicate_reviews",
        columns: [
          col("candidate_company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("institution_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reasons", "text[]", {
            codecRef: { codecId: "pg/text@1", many: true },
          }),
          col("reference", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("resolved_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("resolved_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("status", '"DuplicateReviewStatus"', {
            notNull: true,
            default: lit("possible"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "DuplicateReviewStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "company_representatives",
        columns: [
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("email", "character varying(254)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 254 } },
          }),
          col("full_name", "character varying(150)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 150 } },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("is_authorized_representative", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("job_title", "character varying(100)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("phone_number", "character varying(30)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"RepresentativeStatus"', {
            notNull: true,
            default: lit("active"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "RepresentativeStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("valid_from", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("valid_to", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "company_verification_reviews",
        columns: [
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decision", '"VerificationDecision"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "VerificationDecision" },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("new_status", "character varying(30)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("previous_status", "character varying(30)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewer_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "daily_journals",
        columns: [
          col("accomplishments", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("concerns", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("deleted_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("deleted_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("journal_date", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("skills_developed", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"JournalStatus"', {
            notNull: true,
            default: lit("draft"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "JournalStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "document_submission_versions",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("is_current", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("submission_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("submission_notes", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("uploaded_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("version_no", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "document_submissions",
        columns: [
          col("approved_version_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("due_date", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("physical_received_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("physical_received_by_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("physical_received_note", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requirement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requirement_template_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("review_feedback", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("reviewed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("reviewed_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"DocumentSubmissionStatus"', {
            notNull: true,
            default: lit("pending_submission"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "DocumentSubmissionStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("submitted_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "employer_claims",
        columns: [
          col("claim_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("claimant_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("proof_file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("review_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewer_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"EmployerClaimStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "EmployerClaimStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "enrollments",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("ended_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("enrolled_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("graduation_date", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("program_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("section_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"EnrollmentStatus"', {
            notNull: true,
            default: lit("enrolled"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "EnrollmentStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("term_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("year_level", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "evidence_obligations",
        columns: [
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("corrections", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("created_at", "timestamptz(3)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("expiry", "date", { codecRef: { codecId: "pg/date-string@1" } }),
          col("extension_start", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("feedback", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("name", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("pending", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("reference", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("required", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("rule_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("submitted", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("updated_at", "timestamptz(3)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("version", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "evidence_rules",
        columns: [
          col("actor_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("alternatives", "text", {
            notNull: true,
            default: lit(""),
            codecRef: { codecId: "pg/text@1" },
          }),
          col("applicability", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("correction_instructions", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("created_at", "timestamptz(3)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("formats", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("institution_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("instructions", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("justification", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("max_kb", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("name", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("organization_types", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("required", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("track_expiry", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("version", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "evidence_versions",
        columns: [
          col("decided_at", "timestamptz(3)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("expiry", "date", { codecRef: { codecId: "pg/date-string@1" } }),
          col("feedback", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("image", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("obligation_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("reference", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("revision", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("rule_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("rule_version", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("status", "text", {
            notNull: true,
            default: lit("submitted"),
            codecRef: { codecId: "pg/text@1" },
          }),
          col("submitted_at", "timestamptz(3)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "external_placement_requests",
        columns: [
          col("adviser_review_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("company_review_status", '"ExternalCompanyReviewStatus"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ExternalCompanyReviewStatus" },
            },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("enrollment_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("expected_end_date", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("expected_start_date", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("manager_review_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("position_title", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("proof_of_acceptance_file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("responsibilities", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("reviewed_by_adviser_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("reviewed_by_manager_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("schedule", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"ExternalPlacementStatus"', {
            notNull: true,
            default: lit("draft"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ExternalPlacementStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("student_notes", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("submitted_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("supervisor_contact", "character varying(100)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("supervisor_name", "character varying(150)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 150 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("work_arrangement", '"WorkArrangement"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "WorkArrangement" },
            },
          }),
          col("work_location", "character varying(200)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "feature_flags",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("description", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("enabled", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("flag_key", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "files",
        columns: [
          col("checksum_sha256", "character varying(64)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 64 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("mime_type", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("original_filename", "character varying(255)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 255 } },
          }),
          col("retention_expires_at", "timestamptz(6)", {
            default: fn(sql`(CURRENT_TIMESTAMP + '365 days'::interval)`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("scan_status", '"ScanStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ScanStatus" },
            },
          }),
          col("size_bytes", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("storage_key", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("uploaded_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("visibility", '"FileVisibility"', {
            notNull: true,
            default: lit("private"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "FileVisibility" },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "institutions",
        columns: [
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("name", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "interview_reschedule_requests",
        columns: [
          col("alternative_duration_minutes", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("alternative_starts_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("application_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("decision_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("interview_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("proposed_duration_minutes", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("proposed_starts_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("reason", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("requested_by_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requested_by_role", "character varying(30)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"InterviewRescheduleStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "InterviewRescheduleStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "interview_rounds",
        columns: [
          col("application_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("attendance_note", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("attendance_outcome", '"InterviewAttendanceOutcome"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "InterviewAttendanceOutcome" },
            },
          }),
          col("attendance_recorded_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("attendance_recorded_by_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("cancel_kind", '"InterviewCancellationKind"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "InterviewCancellationKind" },
            },
          }),
          col("cancel_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("cancelled_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("duration_minutes", "int4", {
            notNull: true,
            default: lit(30),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("instructions", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("location", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("mode", '"InterviewMode"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "InterviewMode" },
            },
          }),
          col("original_duration_minutes", "int4", {
            notNull: true,
            default: lit(30),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("original_starts_at", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("phone_contact", "character varying(80)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 80 } },
          }),
          col("round_number", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("rsvp_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("schedule_version", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("starts_at", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("title", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("video_link", "text", { codecRef: { codecId: "pg/text@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "jobs",
        columns: [
          col("attempts", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("completed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("idempotency_key", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("job_type", '"JobType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "JobType" },
            },
          }),
          col("last_error", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("lease_expires_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("next_attempt_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("payload", "jsonb", { codecRef: { codecId: "pg/jsonb@1" } }),
          col("status", '"JobStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "JobStatus" },
            },
          }),
          col("subject_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("subject_slug", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("subject_type", "character varying(40)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 40 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "moa_shared_agreements",
        columns: [
          col("agreement_reference", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("covered_from", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("covered_program_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("covered_until", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("covered_workplace", "character varying(200)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("document_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("is_active", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("notarized", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("notes", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "narrative_drafts",
        columns: [
          col("file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["placement_id"])],
      }),
      this.createTable({
        schema: "public",
        table: "narrative_reviews",
        columns: [
          col("action", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("adviser_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("feedback", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("reviewed_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("revision", "int4", { codecRef: { codecId: "pg/int4@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "notifications",
        columns: [
          col("body", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("is_read", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("notification_type", '"NotificationType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "NotificationType" },
            },
          }),
          col("read_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("recipient_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("subject_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("subject_slug", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("subject_type", "character varying(40)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 40 } },
          }),
          col("title", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "offer_extension_requests",
        columns: [
          col("application_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("decision_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("offer_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("requested_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requested_until", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"OfferExtensionStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "OfferExtensionStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "offers",
        columns: [
          col("accepted_branch_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("alternate_branch_consent_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("alternate_branch_consent_text", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("application_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("applied_branch_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("company_pdf_file_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decline_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("expires_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("letter_snapshot", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("offered_branch_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("offered_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("previous_offer_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("resolved_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("responded_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("sender_note", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"OfferStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "OfferStatus" },
            },
          }),
          col("terms_snapshot", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("version_no", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("withdrawn_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "overtime_authorizations",
        columns: [
          col("conditions", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("covered_from", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("covered_until", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("decision_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("document_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("idempotency_key", "character varying(120)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 120 } },
          }),
          col("max_minutes", "int4", { codecRef: { codecId: "pg/int4@1" } }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"OvertimeAuthorizationStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "OvertimeAuthorizationStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("submitted_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "pef_events",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("feedback", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("file_slug", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("kind", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("score", "int4", { codecRef: { codecId: "pg/int4@1" } }),
          col("slug", "uuid", {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: "pg/uuid@1" },
          }),
          col("storage_key", "text", { codecRef: { codecId: "pg/text@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "placement_change_requests",
        columns: [
          col("applied_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("carry_over_minutes_approved", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("previous_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("proposed_changes", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("reason", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("request_type", '"PlacementRequestType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PlacementRequestType" },
            },
          }),
          col("requested_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("resulting_placement_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("review_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewer_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"PlacementRequestStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PlacementRequestStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "placement_holds",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("ends_on", "date", { codecRef: { codecId: "pg/date-string@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("idempotency_key", "character varying(120)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 120 } },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("reason", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("release_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("released_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("released_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("source", '"PlacementHoldSource"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PlacementHoldSource" },
            },
          }),
          col("starts_on", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("status", '"PlacementHoldStatus"', {
            notNull: true,
            default: lit("active"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PlacementHoldStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "placement_ledgers",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("department_periods", "jsonb", {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("private_details", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "placement_moa_coverages",
        columns: [
          col("agreement_reference", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("covered_from", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("covered_program_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("covered_until", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("covered_workplace", "character varying(200)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("document_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("is_active", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("notarized", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("notes", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("proposal_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("shared_agreement_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("verified_at", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("verified_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "placement_moa_proposals",
        columns: [
          col("agreement_reference", "character varying(160)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("document_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("kind", '"MoaProposalKind"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "MoaProposalKind" },
            },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("review_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("reviewed_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"MoaProposalStatus"', {
            notNull: true,
            default: lit("submitted"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "MoaProposalStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("terms", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "placements",
        columns: [
          col("adviser_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("application_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("branch_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("carry_over_minutes", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("completed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("confirmed_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("credit_ceiling_hours_snapshot", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("credit_released_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("credit_target_reached_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("daily_limit_minutes_snapshot", "int4", {
            notNull: true,
            default: fn(sql`placement_daily_limit_minutes()`),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("deployed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("end_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("ended_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("enrollment_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("external_request_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("ledger_approved_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("narrative_approved_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("narrative_precheck", "text", {
            notNull: true,
            default: lit("optional"),
            codecRef: { codecId: "pg/text@1" },
          }),
          col("narrative_prechecked_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("narrative_recorded_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("official_completion_date", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("official_start_date", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("pef_threshold_hours_snapshot", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("pef_unlocked_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("position_title", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("posting_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("program_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("required_hours_snapshot", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("schedule", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("section_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("source", '"PlacementSource"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PlacementSource" },
            },
          }),
          col("status", '"PlacementStatus"', {
            notNull: true,
            default: lit("pending_requirements"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PlacementStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("supervisor_contact", "character varying(100)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("supervisor_name", "character varying(150)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 150 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("work_arrangement", '"WorkArrangement"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "WorkArrangement" },
            },
          }),
          col("work_location", "character varying(200)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "policy_acceptances",
        columns: [
          col("accepted_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("ip_address", "character varying(45)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 45 } },
          }),
          col("privacy_policy_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("terms_policy_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("user_agent", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "policy_documents",
        columns: [
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("content_url", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("effective_at", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("inline_body", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("is_current", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("policy_type", '"PolicyType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PolicyType" },
            },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("title", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("version", "character varying(30)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "posting_branches",
        columns: [
          col("close_reason", "character varying(500)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 500 } },
          }),
          col("closed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("kept_open_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("location_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("posting_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("target", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("target_reached_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "posting_programs",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("posting_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("program_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "posting_skills",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("posting_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("skill_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("skill_type", '"PostingSkillType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PostingSkillType" },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "postings",
        columns: [
          col("allow_reapply", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("allowance_category", '"AllowanceCategory"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "AllowanceCategory" },
            },
          }),
          col("allowance_centavos", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("application_requirements", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("available_slots", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("branch_based", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("closed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("current_version_no", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("deadline", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("department", "character varying(120)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 120 } },
          }),
          col("description", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("eligible_all_programs", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("expected_start_date", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("location", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("position_title", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("publication_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("publication_by_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("publication_failure", "character varying(200)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("published_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("qualifications", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("record_version", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("responsibilities", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("review_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewer_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("schedule", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"PostingStatus"', {
            notNull: true,
            default: lit("draft"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PostingStatus" },
            },
          }),
          col("takedown_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("takedown_category", "character varying(40)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 40 } },
          }),
          col("takedown_explanation", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("takedown_requested_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("takedown_review_note", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("takedown_reviewed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("takedown_reviewed_by_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("takedown_status", "character varying(20)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 20 } },
          }),
          col("taken_down_by_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("work_arrangement", '"WorkArrangement"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "WorkArrangement" },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "privacy_requests",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decided_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("decision_reason", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("description", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("handler_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("request_type", '"PrivacyRequestType"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PrivacyRequestType" },
            },
          }),
          col("requester_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"PrivacyRequestStatus"', {
            notNull: true,
            default: lit("pending"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "PrivacyRequestStatus" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "program_cohort_settings",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("credit_ceiling_hours", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("locked_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("locked_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("override_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("override_justification", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("pef_threshold_hours", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("program_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("required_hours", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("term_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "programs",
        columns: [
          col("abbreviation", "character varying(20)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 20 } },
          }),
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("institution_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("major", "character varying(100)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("name", "character varying(200)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 200 } },
          }),
          col("ojt_start_year", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("required_hours_default", "int4", {
            notNull: true,
            default: lit(300),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"ProgramStatus"', {
            notNull: true,
            default: lit("active"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ProgramStatus" },
            },
          }),
          col("total_year_levels", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "proposal_reviews",
        columns: [
          col("auditor_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("evidence", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("notes", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("reference", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("revision", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("source", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["reference", "revision"])],
      }),
      this.createTable({
        schema: "public",
        table: "rate_limits",
        columns: [
          col("count", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("last_request", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("rate_key", "character varying(255)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 255 } },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "registration_desks",
        columns: [
          col("applicant_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("blocked", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("draft", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("search", "text", { codecRef: { codecId: "pg/text@1" } }),
        ],
        constraints: [primaryKey(["applicant_id"])],
      }),
      this.createTable({
        schema: "public",
        table: "registration_versions",
        columns: [
          col("company_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("payload", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("reference", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("revision", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("submitted_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "requirement_templates",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requirement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("uploaded_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("variant", "character varying(40)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 40 } },
          }),
          col("version_no", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "requirements",
        columns: [
          col("allowed_file_formats", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("deadline", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("frequency", '"RequirementFrequency"', {
            notNull: true,
            default: lit("once"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "RequirementFrequency" },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("instructions", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("is_current", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("is_required", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("name", "character varying(150)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 150 } },
          }),
          col("scope_program_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("scope_section_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("scope_term_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("scope_year_level", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("stage", '"RequirementStage"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "RequirementStage" },
            },
          }),
          col("status", '"RequirementStatus"', {
            notNull: true,
            default: lit("active"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "RequirementStatus" },
            },
          }),
          col("submission_mode", '"RequirementSubmissionMode"', {
            notNull: true,
            default: lit("digital"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "RequirementSubmissionMode" },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("version_no", "int4", {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "sections",
        columns: [
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("generated_name", "character varying(30)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("program_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("section_identifier", "character varying(20)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 20 } },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"SectionStatus"', {
            notNull: true,
            default: lit("active"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "SectionStatus" },
            },
          }),
          col("term_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("year_level", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "sessions",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("expires_at", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("impersonated_by", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("ip_address", "character varying(45)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 45 } },
          }),
          col("token", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_agent", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "skills",
        columns: [
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("created_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("name", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "staff_profiles",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("employee_id", "character varying(50)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 50 } },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "student_bookmarks",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("posting_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "student_profiles",
        columns: [
          col("bio", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("preferred_locations", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("resume_file_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("student_id", "character varying(8)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 8 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "student_saved_searches",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("filters", "jsonb", {
            notNull: true,
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("name", "character varying(100)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "student_skills",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("skill_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "system_settings",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("setting_key", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("setting_value", "jsonb", {
            notNull: true,
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "thread_message_files",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("message_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "thread_messages",
        columns: [
          col("body", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("sender_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("thread_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "thread_participants",
        columns: [
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("joined_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("last_read_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("participant_role", '"ParticipantRole"', {
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "ParticipantRole" },
            },
          }),
          col("thread_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "time_records",
        columns: [
          col("break_minutes", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("journal_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("rendered_minutes", "int4", {
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("review_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reviewed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("reviewed_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("revision_of_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"TimeRecordStatus"', {
            notNull: true,
            default: lit("draft"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "TimeRecordStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("submitted_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("supporting_evidence_file_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("time_in", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("time_out", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("work_date", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "two_factors",
        columns: [
          col("backup_codes", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("failed_verification_count", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("locked_until", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("secret", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("user_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("verified", "bool", {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: "pg/bool@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "users",
        columns: [
          col("address", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("announcement_email", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("archive_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("archived_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("archived_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("ban_expires", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("ban_reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("banned", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("birthday", "date", {
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("email", "character varying(254)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 254 } },
          }),
          col("email_verified", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("extension_name", "character varying(30)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("gender", "character varying(30)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("given_name", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("image", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("institution_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("invitation_token_expires_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("invitation_token_hash", "character varying(64)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 64 } },
          }),
          col("middle_name", "character varying(100)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("must_change_password", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("name", "character varying(255)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 255 } },
          }),
          col("phone_number", "character varying(30)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 30 } },
          }),
          col("postal_code", "character varying(10)", {
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 10 } },
          }),
          col("role", '"UserRole"', {
            notNull: true,
            default: lit("student"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "UserRole" },
            },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"UserStatus"', {
            notNull: true,
            default: lit("pending_activation"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "UserStatus" },
            },
          }),
          col("surname", "character varying(100)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 100 } },
          }),
          col("terms_policy_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("two_factor_enabled", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "verification_events",
        columns: [
          col("action", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("actor_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("created_at", "timestamptz(3)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("new_values", "jsonb", { codecRef: { codecId: "pg/jsonb@1" } }),
          col("owner_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("previous_owner", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("previous_values", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("reason", "text", { codecRef: { codecId: "pg/text@1" } }),
          col("reference", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("text", "text", { codecRef: { codecId: "pg/text@1" } }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "verification_requests",
        columns: [
          col("activity_at", "timestamptz(3)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("applicant_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("city", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("company_name", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("completed_at", "timestamptz(3)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("duplicates", "text[]", {
            codecRef: { codecId: "pg/text@1", many: true },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("industry", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("institution_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("kind", '"VerificationKind"', {
            notNull: true,
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "VerificationKind" },
            },
          }),
          col("missing", "text[]", {
            codecRef: { codecId: "pg/text@1", many: true },
          }),
          col("organization_type", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("owner_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("province", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("reference", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("reminded", "bool", {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: "pg/bool@1" },
          }),
          col("resubmitted_at", "timestamptz(3)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("status", '"VerificationState"', {
            notNull: true,
            default: lit("submitted"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "VerificationState" },
            },
          }),
          col("submitted_at", "timestamptz(3)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 3 },
            },
          }),
          col("version", "int4", {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: "pg/int4@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "verifications",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("expires_at", "timestamptz(6)", {
            notNull: true,
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("identifier", "character varying(255)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 255 } },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("value", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "weekly_report_versions",
        columns: [
          col("content_sha256", "character varying(64)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 64 } },
          }),
          col("day_statuses", "jsonb", { codecRef: { codecId: "pg/jsonb@1" } }),
          col("file_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("report_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("requirement_template_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("revision", "int4", {
            notNull: true,
            codecRef: { codecId: "pg/int4@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("structured_snapshot", "jsonb", {
            codecRef: { codecId: "pg/jsonb@1" },
          }),
          col("submitted_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("submitted_by_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("summary", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.createTable({
        schema: "public",
        table: "weekly_reports",
        columns: [
          col("created_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("day_statuses", "jsonb", { codecRef: { codecId: "pg/jsonb@1" } }),
          col("id", "BIGSERIAL", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("placement_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("review_feedback", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("reviewed_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("reviewed_by_id", "int8", { codecRef: { codecId: "pg/int8@1" } }),
          col("skills_developed", "text", {
            codecRef: { codecId: "pg/text@1" },
          }),
          col("slug", "character varying(160)", {
            notNull: true,
            codecRef: { codecId: "sql/varchar@1", typeParams: { length: 160 } },
          }),
          col("status", '"WeeklyReportStatus"', {
            notNull: true,
            default: lit("draft"),
            codecRef: {
              codecId: "pg/enum@1",
              typeParams: { typeName: "WeeklyReportStatus" },
            },
          }),
          col("student_id", "int8", {
            notNull: true,
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("submitted_at", "timestamptz(6)", {
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("summary", "text", {
            notNull: true,
            codecRef: { codecId: "pg/text@1" },
          }),
          col("supporting_file_id", "int8", {
            codecRef: { codecId: "pg/int8@1" },
          }),
          col("updated_at", "timestamptz(6)", {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: "pg/timestamptz-date@1",
              typeParams: { precision: 6 },
            },
          }),
          col("week_end_date", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
          col("week_start_date", "date", {
            notNull: true,
            codecRef: { codecId: "pg/date-string@1" },
          }),
        ],
        constraints: [primaryKey(["id"])],
      }),
      this.addUnique({
        schema: "public",
        table: "company_branches",
        constraint: "company_branches_company_id_address_key",
        columns: ["company_id", "address"],
      }),
      this.addUnique({
        schema: "public",
        table: "company_branches",
        constraint: "company_branches_id_company_id_key",
        columns: ["id", "company_id"],
      }),
      this.addUnique({
        schema: "public",
        table: "narrative_drafts",
        constraint: "narrative_drafts_file_id_key",
        columns: ["file_id"],
      }),
      this.addUnique({
        schema: "public",
        table: "pef_events",
        constraint: "pef_events_file_slug_key",
        columns: ["file_slug"],
      }),
      this.addUnique({
        schema: "public",
        table: "pef_events",
        constraint: "pef_events_storage_key_key",
        columns: ["storage_key"],
      }),
      this.addUnique({
        schema: "public",
        table: "posting_branches",
        constraint: "posting_branches_posting_id_location_id_key",
        columns: ["posting_id", "location_id"],
      }),
      this.addUnique({
        schema: "public",
        table: "postings",
        constraint: "postings_id_company_id_key",
        columns: ["id", "company_id"],
      }),
      this.addUnique({
        schema: "public",
        table: "registration_versions",
        constraint: "registration_versions_reference_revision_key",
        columns: ["reference", "revision"],
      }),
      this.createIndex({
        schema: "public",
        table: "academic_terms",
        index: "academic_terms_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "academic_terms",
        index: "idx_academic_terms_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "academic_terms",
        index: "idx_academic_terms_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "academic_terms",
        index: "idx_academic_terms_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "academic_terms",
        index: "uq_institution_academic_term_year_semester",
        columns: ["institution_id", "academic_year", "semester"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "account_correction_requests",
        index: "account_correction_requests_reviewer_id_status_idx",
        columns: ["reviewer_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "account_correction_requests",
        index: "account_correction_requests_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "account_correction_requests",
        index: "account_correction_requests_target_user_id_status_idx",
        columns: ["target_user_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "account_correction_requests",
        index: "idx_account_correction_requests_evidence_file_id",
        columns: ["evidence_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "account_correction_requests",
        index: "idx_account_correction_requests_requester_id",
        columns: ["requester_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "accounts",
        index: "accounts_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "accounts",
        index: "uq_account_provider_identity",
        columns: ["provider_id", "account_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "adviser_assignments",
        index: "adviser_assignments_adviser_id_term_id_status_idx",
        columns: ["adviser_id", "term_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "adviser_assignments",
        index: "adviser_assignments_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "adviser_assignments",
        index: "idx_adviser_assignments_assigned_by_id",
        columns: ["assigned_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "adviser_assignments",
        index: "idx_adviser_assignments_program_id",
        columns: ["program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "adviser_assignments",
        index: "idx_adviser_assignments_section_id",
        columns: ["section_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "adviser_assignments",
        index: "idx_adviser_assignments_term_id",
        columns: ["term_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcement_files",
        index: "idx_announcement_files_file_id",
        columns: ["file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcement_files",
        index: "uq_announcement_file",
        columns: ["announcement_id", "file_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "announcement_receipts",
        index: "idx_announcement_receipts_user_id",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcement_receipts",
        index: "uq_announcement_receipt",
        columns: ["announcement_id", "user_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "announcements",
        index: "announcements_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "announcements",
        index: "announcements_status_publish_at_expires_at_idx",
        columns: ["status", "publish_at", "expires_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcements",
        index: "idx_announcements_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcements",
        index: "idx_announcements_author_id",
        columns: ["author_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcements",
        index: "idx_announcements_program_id",
        columns: ["program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcements",
        index: "idx_announcements_section_id",
        columns: ["section_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "announcements",
        index: "idx_announcements_term_id",
        columns: ["term_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "application_drafts",
        index: "idx_application_drafts_branch_id",
        columns: ["branch_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "application_drafts",
        index: "idx_application_drafts_endorsement_file_id",
        columns: ["endorsement_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "application_drafts",
        index: "idx_application_drafts_posting_id",
        columns: ["posting_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "application_drafts",
        index: "idx_application_drafts_resume_file_id",
        columns: ["resume_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "application_drafts",
        index: "uq_application_draft_student_posting",
        columns: ["student_id", "posting_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "applications_posting_id_status_idx",
        columns: ["posting_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "applications_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "applications_student_id_status_idx",
        columns: ["student_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "idx_applications_branch_id",
        columns: ["branch_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "idx_applications_decided_by_id",
        columns: ["decided_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "idx_applications_endorsement_file_id",
        columns: ["endorsement_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "idx_applications_enrollment_id",
        columns: ["enrollment_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "applications",
        index: "idx_applications_resume_file_id",
        columns: ["resume_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "audit_logs",
        index: "audit_logs_action_created_at_idx",
        columns: ["action", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "audit_logs",
        index: "audit_logs_actor_id_created_at_idx",
        columns: ["actor_id", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "audit_logs",
        index: "audit_logs_entity_type_entity_id_created_at_idx",
        columns: ["entity_type", "entity_id", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "certificate_receipts",
        index: "certificate_receipts_adviser_id_idx",
        columns: ["adviser_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "certificate_receipts",
        index: "certificate_receipts_placement_id_id_idx",
        columns: ["placement_id", "id"],
      }),
      this.createIndex({
        schema: "public",
        table: "communication_threads",
        index: "communication_threads_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "communication_threads",
        index: "communication_threads_subject_type_subject_id_idx",
        columns: ["subject_type", "subject_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "communication_threads",
        index: "idx_communication_threads_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "companies_registered_name_idx",
        columns: ["registered_name"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "companies_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "companies_status_idx",
        columns: ["status"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "idx_companies_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "idx_companies_assigned_manager_id",
        columns: ["assigned_manager_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "idx_companies_employer_user_id",
        columns: ["employer_user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "idx_companies_logo_file_id",
        columns: ["logo_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "idx_companies_merged_into_id",
        columns: ["merged_into_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "idx_companies_submitted_by_id",
        columns: ["submitted_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "idx_companies_verified_by_id",
        columns: ["verified_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "companies",
        index: "uq_company_employer_per_institution",
        columns: ["institution_id", "employer_user_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "company_change_requests",
        index: "company_change_requests_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "company_change_requests",
        index: "idx_company_change_requests_company_id",
        columns: ["company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_change_requests",
        index: "idx_company_change_requests_evidence_file_id",
        columns: ["evidence_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_change_requests",
        index: "idx_company_change_requests_requester_id",
        columns: ["requester_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_change_requests",
        index: "idx_company_change_requests_reviewer_id",
        columns: ["reviewer_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_complaints",
        index: "company_complaints_company_id_status_idx",
        columns: ["company_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_complaints",
        index: "company_complaints_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "company_complaints",
        index: "company_complaints_status_idx",
        columns: ["status"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_complaints",
        index: "idx_company_complaints_assigned_manager_id",
        columns: ["assigned_manager_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_complaints",
        index: "idx_company_complaints_complainant_id",
        columns: ["complainant_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_complaints",
        index: "idx_company_complaints_placement_id",
        columns: ["placement_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_documents",
        index: "company_documents_company_id_document_type_version_no_idx",
        columns: ["company_id", "document_type", "version_no"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_documents",
        index: "company_documents_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "company_documents",
        index: "idx_company_documents_file_id",
        columns: ["file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_duplicate_reviews",
        index: "company_duplicate_reviews_candidate_company_id_idx",
        columns: ["candidate_company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_duplicate_reviews",
        index: "company_duplicate_reviews_company_id_idx",
        columns: ["company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_duplicate_reviews",
        index: "company_duplicate_reviews_institution_id_reference_idx",
        columns: ["institution_id", "reference"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_duplicate_reviews",
        index: "company_duplicate_reviews_reference_candidate_company_id_key",
        columns: ["reference", "candidate_company_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "company_representatives",
        index: "company_representatives_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "company_representatives",
        index: "idx_company_representatives_company_id",
        columns: ["company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_representatives",
        index: "idx_company_representatives_user_id",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_verification_reviews",
        index: "company_verification_reviews_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "company_verification_reviews",
        index: "idx_company_verification_reviews_company_id",
        columns: ["company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "company_verification_reviews",
        index: "idx_company_verification_reviews_reviewer_id",
        columns: ["reviewer_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "daily_journals",
        index: "daily_journals_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "daily_journals",
        index: "idx_daily_journals_deleted_by_id",
        columns: ["deleted_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "daily_journals",
        index: "idx_daily_journals_student_id",
        columns: ["student_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "daily_journals",
        index: "uq_one_journal_per_day",
        columns: ["placement_id", "journal_date"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "document_submission_versions",
        index: "document_submission_versions_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "document_submission_versions",
        index: "idx_document_submission_versions_file_id",
        columns: ["file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submission_versions",
        index: "idx_document_submission_versions_uploaded_by_id",
        columns: ["uploaded_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submission_versions",
        index: "uq_document_submission_version",
        columns: ["submission_id", "version_no"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "document_submissions_placement_id_status_idx",
        columns: ["placement_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "document_submissions_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "document_submissions_student_id_status_idx",
        columns: ["student_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "idx_document_submissions_approved_version_id",
        columns: ["approved_version_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "idx_document_submissions_due_date",
        columns: ["due_date"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "idx_document_submissions_physical_received_by_id",
        columns: ["physical_received_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "idx_document_submissions_requirement_id",
        columns: ["requirement_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "idx_document_submissions_requirement_template_id",
        columns: ["requirement_template_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "document_submissions",
        index: "idx_document_submissions_reviewed_by_id",
        columns: ["reviewed_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "employer_claims",
        index: "employer_claims_claimant_id_status_idx",
        columns: ["claimant_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "employer_claims",
        index: "employer_claims_company_id_status_idx",
        columns: ["company_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "employer_claims",
        index: "employer_claims_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "employer_claims",
        index: "idx_employer_claims_proof_file_id",
        columns: ["proof_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "employer_claims",
        index: "idx_employer_claims_reviewer_id",
        columns: ["reviewer_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "enrollments",
        index: "enrollments_program_id_year_level_section_id_status_idx",
        columns: ["program_id", "year_level", "section_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "enrollments",
        index: "enrollments_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "enrollments",
        index: "idx_enrollments_section_id",
        columns: ["section_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "enrollments",
        index: "idx_enrollments_term_id",
        columns: ["term_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "enrollments",
        index: "uq_one_enrollment_per_student_term",
        columns: ["student_id", "term_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_obligations",
        index: "evidence_obligations_company_id_name_key",
        columns: ["company_id", "name"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_obligations",
        index: "evidence_obligations_reference_key",
        columns: ["reference"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_obligations",
        index: "evidence_obligations_rule_id_idx",
        columns: ["rule_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_rules",
        index: "evidence_rules_institution_id_name_idx",
        columns: ["institution_id", "name"],
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_rules",
        index: "evidence_rules_institution_id_name_version_key",
        columns: ["institution_id", "name", "version"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_versions",
        index: "evidence_versions_obligation_id_idx",
        columns: ["obligation_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_versions",
        index: "evidence_versions_reference_revision_key",
        columns: ["reference", "revision"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "evidence_versions",
        index: "evidence_versions_rule_id_idx",
        columns: ["rule_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "external_placement_requests",
        index: "external_placement_requests_company_id_status_idx",
        columns: ["company_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "external_placement_requests",
        index: "external_placement_requests_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "external_placement_requests",
        index: "external_placement_requests_student_id_status_idx",
        columns: ["student_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "external_placement_requests",
        index: "idx_external_placement_requests_enrollment_id",
        columns: ["enrollment_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "external_placement_requests",
        index: "idx_external_placement_requests_proof_of_acceptance_file_id",
        columns: ["proof_of_acceptance_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "external_placement_requests",
        index: "idx_external_placement_requests_reviewed_by_adviser_id",
        columns: ["reviewed_by_adviser_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "external_placement_requests",
        index: "idx_external_placement_requests_reviewed_by_manager_id",
        columns: ["reviewed_by_manager_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "feature_flags",
        index: "feature_flags_flag_key_key",
        columns: ["flag_key"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "feature_flags",
        index: "idx_feature_flags_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "files",
        index: "files_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "files",
        index: "files_storage_key_key",
        columns: ["storage_key"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "files",
        index: "files_uploaded_by_id_created_at_idx",
        columns: ["uploaded_by_id", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "institutions",
        index: "idx_institutions_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "institutions",
        index: "idx_institutions_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "institutions",
        index: "idx_institutions_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "institutions",
        index: "institutions_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "interview_reschedule_requests",
        index: "idx_interview_reschedule_requests_application_id",
        columns: ["application_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_reschedule_requests",
        index: "idx_interview_reschedule_requests_decided_by_id",
        columns: ["decided_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_reschedule_requests",
        index: "idx_interview_reschedule_requests_interview_created_at",
        columns: ["interview_id", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_reschedule_requests",
        index: "idx_interview_reschedule_requests_requested_by_id",
        columns: ["requested_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_reschedule_requests",
        index: "idx_interview_reschedule_requests_status",
        columns: ["status"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_reschedule_requests",
        index: "interview_reschedule_requests_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "interview_rounds",
        index: "idx_interview_rounds_application_starts_at",
        columns: ["application_id", "starts_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_rounds",
        index: "idx_interview_rounds_attendance_recorded_by_id",
        columns: ["attendance_recorded_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_rounds",
        index: "idx_interview_rounds_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_rounds",
        index: "idx_interview_rounds_starts_at",
        columns: ["starts_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "interview_rounds",
        index: "interview_rounds_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "interview_rounds",
        index: "uq_interview_round_application_round",
        columns: ["application_id", "round_number"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "jobs",
        index: "jobs_idempotency_key_key",
        columns: ["idempotency_key"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "jobs",
        index: "jobs_status_lease_idx",
        columns: ["status", "lease_expires_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "jobs",
        index: "jobs_subject_type_subject_id_idx",
        columns: ["subject_type", "subject_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "jobs",
        index: "jobs_type_status_next_attempt_idx",
        columns: ["job_type", "status", "next_attempt_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "moa_shared_agreements",
        index: "idx_moa_shared_agreements_company_id",
        columns: ["company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "moa_shared_agreements",
        index: "idx_moa_shared_agreements_covered_program_id",
        columns: ["covered_program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "moa_shared_agreements",
        index: "idx_moa_shared_agreements_document_id",
        columns: ["document_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "moa_shared_agreements",
        index: "moa_shared_agreements_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "narrative_reviews",
        index: "narrative_reviews_placement_id_id_idx",
        columns: ["placement_id", "id"],
      }),
      this.createIndex({
        schema: "public",
        table: "notifications",
        index: "notifications_recipient_id_is_read_created_at_idx",
        columns: ["recipient_id", "is_read", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "notifications",
        index: "notifications_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "offer_extension_requests",
        index: "idx_offer_extension_requests_application_id",
        columns: ["application_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offer_extension_requests",
        index: "idx_offer_extension_requests_decided_by_id",
        columns: ["decided_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offer_extension_requests",
        index: "idx_offer_extension_requests_requested_by_id",
        columns: ["requested_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offer_extension_requests",
        index: "offer_extension_requests_offer_id_status_idx",
        columns: ["offer_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "offer_extension_requests",
        index: "offer_extension_requests_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_accepted_branch_id",
        columns: ["accepted_branch_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_application_id",
        columns: ["application_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_applied_branch_id",
        columns: ["applied_branch_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_company_pdf_file_id",
        columns: ["company_pdf_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_offered_branch_id",
        columns: ["offered_branch_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_offered_by_id",
        columns: ["offered_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_previous_offer_id",
        columns: ["previous_offer_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "idx_offers_resolved_by_id",
        columns: ["resolved_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "offers_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "offers",
        index: "offers_status_expires_at_idx",
        columns: ["status", "expires_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "overtime_authorizations",
        index: "idx_overtime_authorizations_decided_by_id",
        columns: ["decided_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "overtime_authorizations",
        index: "idx_overtime_authorizations_document_id",
        columns: ["document_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "overtime_authorizations",
        index: "idx_overtime_authorizations_student_id",
        columns: ["student_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "overtime_authorizations",
        index: "overtime_authorizations_idempotency_key_key",
        columns: ["idempotency_key"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "overtime_authorizations",
        index: "overtime_authorizations_placement_id_status_idx",
        columns: ["placement_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "overtime_authorizations",
        index: "overtime_authorizations_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "pef_events",
        index: "pef_events_placement_id_id_idx",
        columns: ["placement_id", "id"],
      }),
      this.createIndex({
        schema: "public",
        table: "pef_events",
        index: "pef_events_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placement_change_requests",
        index: "idx_placement_change_requests_requested_by_id",
        columns: ["requested_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_change_requests",
        index: "idx_placement_change_requests_resulting_placement_id",
        columns: ["resulting_placement_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_change_requests",
        index: "idx_placement_change_requests_reviewer_id",
        columns: ["reviewer_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_change_requests",
        index: "placement_change_requests_placement_id_status_idx",
        columns: ["placement_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_change_requests",
        index: "placement_change_requests_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placement_holds",
        index: "idx_placement_holds_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_holds",
        index: "idx_placement_holds_released_by_id",
        columns: ["released_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_holds",
        index: "placement_holds_idempotency_key_key",
        columns: ["idempotency_key"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placement_holds",
        index: "placement_holds_placement_id_status_idx",
        columns: ["placement_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_holds",
        index: "placement_holds_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placement_holds",
        index: "placement_holds_starts_on_ends_on_idx",
        columns: ["starts_on", "ends_on"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_ledgers",
        index: "idx_placement_ledgers_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_ledgers",
        index: "placement_ledgers_placement_id_key",
        columns: ["placement_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placement_ledgers",
        index: "placement_ledgers_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "idx_placement_moa_coverages_agreement_reference",
        columns: ["agreement_reference"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "idx_placement_moa_coverages_company_id",
        columns: ["company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "idx_placement_moa_coverages_covered_program_id",
        columns: ["covered_program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "idx_placement_moa_coverages_document_id",
        columns: ["document_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "idx_placement_moa_coverages_proposal_id",
        columns: ["proposal_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "idx_placement_moa_coverages_shared_agreement_id",
        columns: ["shared_agreement_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "idx_placement_moa_coverages_verified_by_id",
        columns: ["verified_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "placement_moa_coverages_placement_id_covered_from_idx",
        columns: ["placement_id", "covered_from"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_coverages",
        index: "placement_moa_coverages_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_proposals",
        index: "idx_placement_moa_proposals_document_id",
        columns: ["document_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_proposals",
        index: "idx_placement_moa_proposals_placement_id",
        columns: ["placement_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_proposals",
        index: "idx_placement_moa_proposals_reviewed_by_id",
        columns: ["reviewed_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_proposals",
        index: "idx_placement_moa_proposals_student_id",
        columns: ["student_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placement_moa_proposals",
        index: "placement_moa_proposals_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "idx_placements_branch_id",
        columns: ["branch_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "idx_placements_enrollment_id",
        columns: ["enrollment_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "idx_placements_posting_id",
        columns: ["posting_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "idx_placements_program_id",
        columns: ["program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "idx_placements_section_id",
        columns: ["section_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "placements_adviser_id_status_idx",
        columns: ["adviser_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "placements_application_id_key",
        columns: ["application_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "placements_company_id_status_idx",
        columns: ["company_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "placements_external_request_id_key",
        columns: ["external_request_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "placements_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "placements",
        index: "placements_student_id_status_idx",
        columns: ["student_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "policy_acceptances",
        index: "idx_policy_acceptances_privacy_policy_id",
        columns: ["privacy_policy_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "policy_acceptances",
        index: "idx_policy_acceptances_terms_policy_id",
        columns: ["terms_policy_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "policy_acceptances",
        index: "uq_policy_acceptance_once",
        columns: ["user_id", "terms_policy_id", "privacy_policy_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "policy_documents",
        index: "idx_policy_documents_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "policy_documents",
        index: "idx_policy_documents_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "policy_documents",
        index: "idx_policy_documents_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "policy_documents",
        index: "policy_documents_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "policy_documents",
        index: "uq_policy_type_version",
        columns: ["policy_type", "version"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "posting_branches",
        index: "posting_branches_location_id_company_id_idx",
        columns: ["location_id", "company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "posting_programs",
        index: "idx_posting_programs_program_id",
        columns: ["program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "posting_programs",
        index: "uq_posting_program",
        columns: ["posting_id", "program_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "posting_skills",
        index: "idx_posting_skills_skill_id",
        columns: ["skill_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "posting_skills",
        index: "uq_posting_skill",
        columns: ["posting_id", "skill_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "postings",
        index: "idx_postings_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "postings",
        index: "idx_postings_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "postings",
        index: "idx_postings_reviewer_id",
        columns: ["reviewer_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "postings",
        index: "postings_company_id_status_idx",
        columns: ["company_id", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "postings",
        index: "postings_deadline_idx",
        columns: ["deadline"],
      }),
      this.createIndex({
        schema: "public",
        table: "postings",
        index: "postings_publication_at_idx",
        columns: ["publication_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "postings",
        index: "postings_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "privacy_requests",
        index: "idx_privacy_requests_handler_id",
        columns: ["handler_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "privacy_requests",
        index: "idx_privacy_requests_requester_id",
        columns: ["requester_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "privacy_requests",
        index: "privacy_requests_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "program_cohort_settings",
        index: "idx_program_cohort_settings_program_id",
        columns: ["program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "program_cohort_settings",
        index: "idx_program_cohort_settings_term_id",
        columns: ["term_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "program_cohort_settings",
        index: "program_cohort_settings_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "program_cohort_settings",
        index: "uq_program_cohort_settings_term_program",
        columns: ["term_id", "program_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "programs",
        index: "idx_programs_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "programs",
        index: "idx_programs_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "programs",
        index: "idx_programs_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "programs",
        index: "programs_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "programs",
        index: "uq_program_abbreviation_per_institution",
        columns: ["institution_id", "abbreviation"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "rate_limits",
        index: "idx_rate_limits_last_request",
        columns: ["last_request"],
      }),
      this.createIndex({
        schema: "public",
        table: "rate_limits",
        index: "rate_limits_rate_key_key",
        columns: ["rate_key"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "registration_versions",
        index: "registration_versions_company_id_idx",
        columns: ["company_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirement_templates",
        index: "idx_requirement_templates_file_id",
        columns: ["file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirement_templates",
        index: "idx_requirement_templates_uploaded_by_id",
        columns: ["uploaded_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirement_templates",
        index: "requirement_templates_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "requirement_templates",
        index: "uq_requirement_template_version",
        columns: ["requirement_id", "version_no"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "idx_requirements_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "idx_requirements_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "idx_requirements_scope_section_id",
        columns: ["scope_section_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "idx_requirements_scope_term_id",
        columns: ["scope_term_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "idx_requirements_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "requirements_scope_program_id_scope_year_level_stage_idx",
        columns: ["scope_program_id", "scope_year_level", "stage"],
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "requirements_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "requirements",
        index: "requirements_stage_status_idx",
        columns: ["stage", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "sections",
        index: "idx_sections_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "sections",
        index: "idx_sections_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "sections",
        index: "idx_sections_program_id",
        columns: ["program_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "sections",
        index: "idx_sections_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "sections",
        index: "sections_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "sections",
        index: "uq_section_per_term_program_year",
        columns: ["term_id", "program_id", "year_level", "section_identifier"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "sessions",
        index: "idx_sessions_impersonated_by",
        columns: ["impersonated_by"],
      }),
      this.createIndex({
        schema: "public",
        table: "sessions",
        index: "sessions_token_key",
        columns: ["token"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "sessions",
        index: "sessions_user_id_expires_at_idx",
        columns: ["user_id", "expires_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "skills",
        index: "idx_skills_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "skills",
        index: "idx_skills_created_by_id",
        columns: ["created_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "skills",
        index: "idx_skills_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "skills",
        index: "skills_name_key",
        columns: ["name"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "skills",
        index: "skills_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "staff_profiles",
        index: "staff_profiles_employee_id_key",
        columns: ["employee_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "staff_profiles",
        index: "staff_profiles_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "staff_profiles",
        index: "staff_profiles_user_id_key",
        columns: ["user_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "student_bookmarks",
        index: "idx_student_bookmarks_posting_id",
        columns: ["posting_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "student_bookmarks",
        index: "uq_student_bookmark",
        columns: ["student_id", "posting_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "student_profiles",
        index: "idx_student_profiles_resume_file_id",
        columns: ["resume_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "student_profiles",
        index: "student_profiles_student_id_key",
        columns: ["student_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "student_profiles",
        index: "student_profiles_user_id_key",
        columns: ["user_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "student_saved_searches",
        index: "idx_student_saved_searches_student_id_created_at",
        columns: ["student_id", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "student_skills",
        index: "idx_student_skills_skill_id",
        columns: ["skill_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "student_skills",
        index: "uq_student_skill",
        columns: ["student_id", "skill_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "system_settings",
        index: "idx_system_settings_updated_by_id",
        columns: ["updated_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "system_settings",
        index: "system_settings_setting_key_key",
        columns: ["setting_key"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "thread_message_files",
        index: "idx_thread_message_files_file_id",
        columns: ["file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "thread_message_files",
        index: "uq_thread_message_file",
        columns: ["message_id", "file_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "thread_messages",
        index: "idx_thread_messages_sender_id",
        columns: ["sender_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "thread_messages",
        index: "thread_messages_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "thread_messages",
        index: "thread_messages_thread_id_created_at_idx",
        columns: ["thread_id", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "thread_participants",
        index: "thread_participants_user_id_thread_id_idx",
        columns: ["user_id", "thread_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "thread_participants",
        index: "uq_thread_participant",
        columns: ["thread_id", "user_id"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "time_records",
        index: "idx_time_records_journal_id",
        columns: ["journal_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "time_records",
        index: "idx_time_records_reviewed_by_id",
        columns: ["reviewed_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "time_records",
        index: "idx_time_records_revision_of_id",
        columns: ["revision_of_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "time_records",
        index: "idx_time_records_student_id",
        columns: ["student_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "time_records",
        index: "idx_time_records_supporting_evidence_file_id",
        columns: ["supporting_evidence_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "time_records",
        index: "time_records_placement_id_work_date_status_idx",
        columns: ["placement_id", "work_date", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "time_records",
        index: "time_records_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "two_factors",
        index: "two_factors_secret_idx",
        columns: ["secret"],
      }),
      this.createIndex({
        schema: "public",
        table: "two_factors",
        index: "two_factors_user_id_idx",
        columns: ["user_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "users",
        index: "idx_users_archived_by_id",
        columns: ["archived_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "users",
        index: "idx_users_institution_id",
        columns: ["institution_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "users",
        index: "idx_users_terms_policy_id",
        columns: ["terms_policy_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "users",
        index: "users_email_key",
        columns: ["email"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "users",
        index: "users_role_status_idx",
        columns: ["role", "status"],
      }),
      this.createIndex({
        schema: "public",
        table: "users",
        index: "users_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "verification_events",
        index: "verification_events_reference_created_at_idx",
        columns: ["reference", "created_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "verification_requests",
        index: "verification_requests_completed_at_activity_at_idx",
        columns: ["completed_at", "activity_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "verification_requests",
        index: "verification_requests_institution_id_submitted_at_idx",
        columns: ["institution_id", "submitted_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "verification_requests",
        index: "verification_requests_reference_key",
        columns: ["reference"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "verifications",
        index: "verifications_identifier_expires_at_idx",
        columns: ["identifier", "expires_at"],
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_report_versions",
        index: "idx_weekly_report_versions_file_id",
        columns: ["file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_report_versions",
        index: "idx_weekly_report_versions_requirement_template_id",
        columns: ["requirement_template_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_report_versions",
        index: "idx_weekly_report_versions_submitted_by_id",
        columns: ["submitted_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_report_versions",
        index: "uq_weekly_report_version_revision",
        columns: ["report_id", "revision"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_report_versions",
        index: "weekly_report_versions_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_reports",
        index: "idx_weekly_reports_reviewed_by_id",
        columns: ["reviewed_by_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_reports",
        index: "idx_weekly_reports_student_id",
        columns: ["student_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_reports",
        index: "idx_weekly_reports_supporting_file_id",
        columns: ["supporting_file_id"],
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_reports",
        index: "uq_one_weekly_report_per_week",
        columns: ["placement_id", "week_start_date"],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: "public",
        table: "weekly_reports",
        index: "weekly_reports_slug_key",
        columns: ["slug"],
        extras: { unique: true },
      }),
      this.addForeignKey({
        schema: "public",
        table: "academic_terms",
        foreignKey: {
          name: "academic_terms_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "academic_terms",
        foreignKey: {
          name: "academic_terms_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "academic_terms",
        foreignKey: {
          name: "academic_terms_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "academic_terms",
        foreignKey: {
          name: "academic_terms_institution_id_fkey",
          columns: ["institution_id"],
          references: {
            schema: "public",
            table: "institutions",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "account_correction_requests",
        foreignKey: {
          name: "account_correction_requests_reviewer_id_fkey",
          columns: ["reviewer_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "account_correction_requests",
        foreignKey: {
          name: "account_correction_requests_target_user_id_fkey",
          columns: ["target_user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "account_correction_requests",
        foreignKey: {
          name: "account_correction_requests_evidence_file_id_fkey",
          columns: ["evidence_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "account_correction_requests",
        foreignKey: {
          name: "account_correction_requests_requester_id_fkey",
          columns: ["requester_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "accounts",
        foreignKey: {
          name: "accounts_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "adviser_assignments",
        foreignKey: {
          name: "adviser_assignments_adviser_id_fkey",
          columns: ["adviser_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "adviser_assignments",
        foreignKey: {
          name: "adviser_assignments_assigned_by_id_fkey",
          columns: ["assigned_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "adviser_assignments",
        foreignKey: {
          name: "adviser_assignments_program_id_fkey",
          columns: ["program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "adviser_assignments",
        foreignKey: {
          name: "adviser_assignments_section_id_fkey",
          columns: ["section_id"],
          references: { schema: "public", table: "sections", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "adviser_assignments",
        foreignKey: {
          name: "adviser_assignments_term_id_fkey",
          columns: ["term_id"],
          references: {
            schema: "public",
            table: "academic_terms",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcement_files",
        foreignKey: {
          name: "announcement_files_file_id_fkey",
          columns: ["file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcement_files",
        foreignKey: {
          name: "announcement_files_announcement_id_fkey",
          columns: ["announcement_id"],
          references: {
            schema: "public",
            table: "announcements",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcement_receipts",
        foreignKey: {
          name: "announcement_receipts_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcement_receipts",
        foreignKey: {
          name: "announcement_receipts_announcement_id_fkey",
          columns: ["announcement_id"],
          references: {
            schema: "public",
            table: "announcements",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcements",
        foreignKey: {
          name: "announcements_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcements",
        foreignKey: {
          name: "announcements_author_id_fkey",
          columns: ["author_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcements",
        foreignKey: {
          name: "announcements_program_id_fkey",
          columns: ["program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcements",
        foreignKey: {
          name: "announcements_section_id_fkey",
          columns: ["section_id"],
          references: { schema: "public", table: "sections", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "announcements",
        foreignKey: {
          name: "announcements_term_id_fkey",
          columns: ["term_id"],
          references: {
            schema: "public",
            table: "academic_terms",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "application_drafts",
        foreignKey: {
          name: "application_drafts_branch_id_fkey",
          columns: ["branch_id"],
          references: {
            schema: "public",
            table: "posting_branches",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "application_drafts",
        foreignKey: {
          name: "application_drafts_endorsement_file_id_fkey",
          columns: ["endorsement_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "application_drafts",
        foreignKey: {
          name: "application_drafts_posting_id_fkey",
          columns: ["posting_id"],
          references: { schema: "public", table: "postings", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "application_drafts",
        foreignKey: {
          name: "application_drafts_resume_file_id_fkey",
          columns: ["resume_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "application_drafts",
        foreignKey: {
          name: "application_drafts_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "applications",
        foreignKey: {
          name: "applications_posting_id_fkey",
          columns: ["posting_id"],
          references: { schema: "public", table: "postings", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "applications",
        foreignKey: {
          name: "applications_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "applications",
        foreignKey: {
          name: "applications_branch_id_fkey",
          columns: ["branch_id"],
          references: {
            schema: "public",
            table: "posting_branches",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "applications",
        foreignKey: {
          name: "applications_decided_by_id_fkey",
          columns: ["decided_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "applications",
        foreignKey: {
          name: "applications_endorsement_file_id_fkey",
          columns: ["endorsement_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "applications",
        foreignKey: {
          name: "applications_enrollment_id_fkey",
          columns: ["enrollment_id"],
          references: {
            schema: "public",
            table: "enrollments",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "applications",
        foreignKey: {
          name: "applications_resume_file_id_fkey",
          columns: ["resume_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "audit_logs",
        foreignKey: {
          name: "audit_logs_actor_id_fkey",
          columns: ["actor_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "certificate_receipts",
        foreignKey: {
          name: "certificate_receipts_adviser_id_fkey",
          columns: ["adviser_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "certificate_receipts",
        foreignKey: {
          name: "certificate_receipts_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "communication_threads",
        foreignKey: {
          name: "communication_threads_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_assigned_manager_id_fkey",
          columns: ["assigned_manager_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_employer_user_id_fkey",
          columns: ["employer_user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_logo_file_id_fkey",
          columns: ["logo_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_merged_into_id_fkey",
          columns: ["merged_into_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_submitted_by_id_fkey",
          columns: ["submitted_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_verified_by_id_fkey",
          columns: ["verified_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "companies",
        foreignKey: {
          name: "companies_institution_id_fkey",
          columns: ["institution_id"],
          references: {
            schema: "public",
            table: "institutions",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_change_requests",
        foreignKey: {
          name: "company_change_requests_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_change_requests",
        foreignKey: {
          name: "company_change_requests_evidence_file_id_fkey",
          columns: ["evidence_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_change_requests",
        foreignKey: {
          name: "company_change_requests_requester_id_fkey",
          columns: ["requester_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_change_requests",
        foreignKey: {
          name: "company_change_requests_reviewer_id_fkey",
          columns: ["reviewer_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_complaints",
        foreignKey: {
          name: "company_complaints_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_complaints",
        foreignKey: {
          name: "company_complaints_assigned_manager_id_fkey",
          columns: ["assigned_manager_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_complaints",
        foreignKey: {
          name: "company_complaints_complainant_id_fkey",
          columns: ["complainant_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_complaints",
        foreignKey: {
          name: "company_complaints_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_documents",
        foreignKey: {
          name: "company_documents_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_documents",
        foreignKey: {
          name: "company_documents_file_id_fkey",
          columns: ["file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_representatives",
        foreignKey: {
          name: "company_representatives_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_representatives",
        foreignKey: {
          name: "company_representatives_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_verification_reviews",
        foreignKey: {
          name: "company_verification_reviews_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "company_verification_reviews",
        foreignKey: {
          name: "company_verification_reviews_reviewer_id_fkey",
          columns: ["reviewer_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "daily_journals",
        foreignKey: {
          name: "daily_journals_deleted_by_id_fkey",
          columns: ["deleted_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "daily_journals",
        foreignKey: {
          name: "daily_journals_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "daily_journals",
        foreignKey: {
          name: "daily_journals_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submission_versions",
        foreignKey: {
          name: "document_submission_versions_file_id_fkey",
          columns: ["file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submission_versions",
        foreignKey: {
          name: "document_submission_versions_uploaded_by_id_fkey",
          columns: ["uploaded_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submission_versions",
        foreignKey: {
          name: "document_submission_versions_submission_id_fkey",
          columns: ["submission_id"],
          references: {
            schema: "public",
            table: "document_submissions",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submissions",
        foreignKey: {
          name: "document_submissions_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submissions",
        foreignKey: {
          name: "document_submissions_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submissions",
        foreignKey: {
          name: "document_submissions_approved_version_id_fkey",
          columns: ["approved_version_id"],
          references: {
            schema: "public",
            table: "document_submission_versions",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submissions",
        foreignKey: {
          name: "document_submissions_physical_received_by_id_fkey",
          columns: ["physical_received_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submissions",
        foreignKey: {
          name: "document_submissions_requirement_id_fkey",
          columns: ["requirement_id"],
          references: {
            schema: "public",
            table: "requirements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submissions",
        foreignKey: {
          name: "document_submissions_requirement_template_id_fkey",
          columns: ["requirement_template_id"],
          references: {
            schema: "public",
            table: "requirement_templates",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "document_submissions",
        foreignKey: {
          name: "document_submissions_reviewed_by_id_fkey",
          columns: ["reviewed_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "employer_claims",
        foreignKey: {
          name: "employer_claims_claimant_id_fkey",
          columns: ["claimant_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "employer_claims",
        foreignKey: {
          name: "employer_claims_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "employer_claims",
        foreignKey: {
          name: "employer_claims_proof_file_id_fkey",
          columns: ["proof_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "employer_claims",
        foreignKey: {
          name: "employer_claims_reviewer_id_fkey",
          columns: ["reviewer_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "enrollments",
        foreignKey: {
          name: "enrollments_program_id_fkey",
          columns: ["program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "enrollments",
        foreignKey: {
          name: "enrollments_section_id_fkey",
          columns: ["section_id"],
          references: { schema: "public", table: "sections", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "enrollments",
        foreignKey: {
          name: "enrollments_term_id_fkey",
          columns: ["term_id"],
          references: {
            schema: "public",
            table: "academic_terms",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "enrollments",
        foreignKey: {
          name: "enrollments_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "evidence_obligations",
        foreignKey: {
          name: "evidence_obligations_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "evidence_obligations",
        foreignKey: {
          name: "evidence_obligations_rule_id_fkey",
          columns: ["rule_id"],
          references: {
            schema: "public",
            table: "evidence_rules",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "external_placement_requests",
        foreignKey: {
          name: "external_placement_requests_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "external_placement_requests",
        foreignKey: {
          name: "external_placement_requests_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "external_placement_requests",
        foreignKey: {
          name: "external_placement_requests_enrollment_id_fkey",
          columns: ["enrollment_id"],
          references: {
            schema: "public",
            table: "enrollments",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "external_placement_requests",
        foreignKey: {
          name: "external_placement_requests_proof_of_acceptance_file_id_fkey",
          columns: ["proof_of_acceptance_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "external_placement_requests",
        foreignKey: {
          name: "external_placement_requests_reviewed_by_adviser_id_fkey",
          columns: ["reviewed_by_adviser_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "external_placement_requests",
        foreignKey: {
          name: "external_placement_requests_reviewed_by_manager_id_fkey",
          columns: ["reviewed_by_manager_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "feature_flags",
        foreignKey: {
          name: "feature_flags_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "files",
        foreignKey: {
          name: "files_uploaded_by_id_fkey",
          columns: ["uploaded_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "institutions",
        foreignKey: {
          name: "institutions_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "institutions",
        foreignKey: {
          name: "institutions_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "institutions",
        foreignKey: {
          name: "institutions_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "interview_reschedule_requests",
        foreignKey: {
          name: "interview_reschedule_requests_application_id_fkey",
          columns: ["application_id"],
          references: {
            schema: "public",
            table: "applications",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "interview_reschedule_requests",
        foreignKey: {
          name: "interview_reschedule_requests_decided_by_id_fkey",
          columns: ["decided_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "interview_reschedule_requests",
        foreignKey: {
          name: "interview_reschedule_requests_interview_id_fkey",
          columns: ["interview_id"],
          references: {
            schema: "public",
            table: "interview_rounds",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "interview_reschedule_requests",
        foreignKey: {
          name: "interview_reschedule_requests_requested_by_id_fkey",
          columns: ["requested_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "interview_rounds",
        foreignKey: {
          name: "interview_rounds_attendance_recorded_by_id_fkey",
          columns: ["attendance_recorded_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "interview_rounds",
        foreignKey: {
          name: "interview_rounds_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "interview_rounds",
        foreignKey: {
          name: "interview_rounds_application_id_fkey",
          columns: ["application_id"],
          references: {
            schema: "public",
            table: "applications",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "moa_shared_agreements",
        foreignKey: {
          name: "moa_shared_agreements_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "moa_shared_agreements",
        foreignKey: {
          name: "moa_shared_agreements_covered_program_id_fkey",
          columns: ["covered_program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "moa_shared_agreements",
        foreignKey: {
          name: "moa_shared_agreements_document_id_fkey",
          columns: ["document_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "narrative_drafts",
        foreignKey: {
          name: "narrative_drafts_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "narrative_drafts",
        foreignKey: {
          name: "narrative_drafts_file_id_fkey",
          columns: ["file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "narrative_reviews",
        foreignKey: {
          name: "narrative_reviews_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "narrative_reviews",
        foreignKey: {
          name: "narrative_reviews_adviser_id_fkey",
          columns: ["adviser_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "notifications",
        foreignKey: {
          name: "notifications_recipient_id_fkey",
          columns: ["recipient_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offer_extension_requests",
        foreignKey: {
          name: "offer_extension_requests_application_id_fkey",
          columns: ["application_id"],
          references: {
            schema: "public",
            table: "applications",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offer_extension_requests",
        foreignKey: {
          name: "offer_extension_requests_decided_by_id_fkey",
          columns: ["decided_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offer_extension_requests",
        foreignKey: {
          name: "offer_extension_requests_requested_by_id_fkey",
          columns: ["requested_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offer_extension_requests",
        foreignKey: {
          name: "offer_extension_requests_offer_id_fkey",
          columns: ["offer_id"],
          references: { schema: "public", table: "offers", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_accepted_branch_id_fkey",
          columns: ["accepted_branch_id"],
          references: {
            schema: "public",
            table: "posting_branches",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_application_id_fkey",
          columns: ["application_id"],
          references: {
            schema: "public",
            table: "applications",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_applied_branch_id_fkey",
          columns: ["applied_branch_id"],
          references: {
            schema: "public",
            table: "posting_branches",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_company_pdf_file_id_fkey",
          columns: ["company_pdf_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_offered_branch_id_fkey",
          columns: ["offered_branch_id"],
          references: {
            schema: "public",
            table: "posting_branches",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_offered_by_id_fkey",
          columns: ["offered_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_previous_offer_id_fkey",
          columns: ["previous_offer_id"],
          references: { schema: "public", table: "offers", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "offers",
        foreignKey: {
          name: "offers_resolved_by_id_fkey",
          columns: ["resolved_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "overtime_authorizations",
        foreignKey: {
          name: "overtime_authorizations_decided_by_id_fkey",
          columns: ["decided_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "overtime_authorizations",
        foreignKey: {
          name: "overtime_authorizations_document_id_fkey",
          columns: ["document_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "overtime_authorizations",
        foreignKey: {
          name: "overtime_authorizations_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "overtime_authorizations",
        foreignKey: {
          name: "overtime_authorizations_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "pef_events",
        foreignKey: {
          name: "pef_events_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "pef_events",
        foreignKey: {
          name: "pef_events_file_slug_fkey",
          columns: ["file_slug"],
          references: { schema: "public", table: "files", columns: ["slug"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_change_requests",
        foreignKey: {
          name: "placement_change_requests_requested_by_id_fkey",
          columns: ["requested_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_change_requests",
        foreignKey: {
          name: "placement_change_requests_resulting_placement_id_fkey",
          columns: ["resulting_placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_change_requests",
        foreignKey: {
          name: "placement_change_requests_reviewer_id_fkey",
          columns: ["reviewer_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_change_requests",
        foreignKey: {
          name: "placement_change_requests_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_holds",
        foreignKey: {
          name: "placement_holds_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_holds",
        foreignKey: {
          name: "placement_holds_released_by_id_fkey",
          columns: ["released_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_holds",
        foreignKey: {
          name: "placement_holds_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_ledgers",
        foreignKey: {
          name: "placement_ledgers_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_ledgers",
        foreignKey: {
          name: "placement_ledgers_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_coverages",
        foreignKey: {
          name: "placement_moa_coverages_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_coverages",
        foreignKey: {
          name: "placement_moa_coverages_covered_program_id_fkey",
          columns: ["covered_program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_coverages",
        foreignKey: {
          name: "placement_moa_coverages_document_id_fkey",
          columns: ["document_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_coverages",
        foreignKey: {
          name: "placement_moa_coverages_proposal_id_fkey",
          columns: ["proposal_id"],
          references: {
            schema: "public",
            table: "placement_moa_proposals",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_coverages",
        foreignKey: {
          name: "placement_moa_coverages_shared_agreement_id_fkey",
          columns: ["shared_agreement_id"],
          references: {
            schema: "public",
            table: "moa_shared_agreements",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_coverages",
        foreignKey: {
          name: "placement_moa_coverages_verified_by_id_fkey",
          columns: ["verified_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_coverages",
        foreignKey: {
          name: "placement_moa_coverages_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_proposals",
        foreignKey: {
          name: "placement_moa_proposals_document_id_fkey",
          columns: ["document_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_proposals",
        foreignKey: {
          name: "placement_moa_proposals_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_proposals",
        foreignKey: {
          name: "placement_moa_proposals_reviewed_by_id_fkey",
          columns: ["reviewed_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placement_moa_proposals",
        foreignKey: {
          name: "placement_moa_proposals_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_branch_id_fkey",
          columns: ["branch_id"],
          references: {
            schema: "public",
            table: "posting_branches",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_enrollment_id_fkey",
          columns: ["enrollment_id"],
          references: {
            schema: "public",
            table: "enrollments",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_posting_id_fkey",
          columns: ["posting_id"],
          references: { schema: "public", table: "postings", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_program_id_fkey",
          columns: ["program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_section_id_fkey",
          columns: ["section_id"],
          references: { schema: "public", table: "sections", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_adviser_id_fkey",
          columns: ["adviser_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_application_id_fkey",
          columns: ["application_id"],
          references: {
            schema: "public",
            table: "applications",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_external_request_id_fkey",
          columns: ["external_request_id"],
          references: {
            schema: "public",
            table: "external_placement_requests",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "placements",
        foreignKey: {
          name: "placements_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "policy_acceptances",
        foreignKey: {
          name: "policy_acceptances_privacy_policy_id_fkey",
          columns: ["privacy_policy_id"],
          references: {
            schema: "public",
            table: "policy_documents",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "policy_acceptances",
        foreignKey: {
          name: "policy_acceptances_terms_policy_id_fkey",
          columns: ["terms_policy_id"],
          references: {
            schema: "public",
            table: "policy_documents",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "policy_acceptances",
        foreignKey: {
          name: "policy_acceptances_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "policy_documents",
        foreignKey: {
          name: "policy_documents_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "policy_documents",
        foreignKey: {
          name: "policy_documents_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "policy_documents",
        foreignKey: {
          name: "policy_documents_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "posting_branches",
        foreignKey: {
          name: "posting_branches_location_id_company_id_fkey",
          columns: ["location_id", "company_id"],
          references: {
            schema: "public",
            table: "company_branches",
            columns: ["id", "company_id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "posting_branches",
        foreignKey: {
          name: "posting_branches_posting_id_company_id_fkey",
          columns: ["posting_id", "company_id"],
          references: {
            schema: "public",
            table: "postings",
            columns: ["id", "company_id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "posting_programs",
        foreignKey: {
          name: "posting_programs_program_id_fkey",
          columns: ["program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "posting_programs",
        foreignKey: {
          name: "posting_programs_posting_id_fkey",
          columns: ["posting_id"],
          references: { schema: "public", table: "postings", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "posting_skills",
        foreignKey: {
          name: "posting_skills_skill_id_fkey",
          columns: ["skill_id"],
          references: { schema: "public", table: "skills", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "posting_skills",
        foreignKey: {
          name: "posting_skills_posting_id_fkey",
          columns: ["posting_id"],
          references: { schema: "public", table: "postings", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "postings",
        foreignKey: {
          name: "postings_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "postings",
        foreignKey: {
          name: "postings_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "postings",
        foreignKey: {
          name: "postings_reviewer_id_fkey",
          columns: ["reviewer_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "postings",
        foreignKey: {
          name: "postings_company_id_fkey",
          columns: ["company_id"],
          references: { schema: "public", table: "companies", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "privacy_requests",
        foreignKey: {
          name: "privacy_requests_handler_id_fkey",
          columns: ["handler_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "privacy_requests",
        foreignKey: {
          name: "privacy_requests_requester_id_fkey",
          columns: ["requester_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "program_cohort_settings",
        foreignKey: {
          name: "program_cohort_settings_program_id_fkey",
          columns: ["program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "program_cohort_settings",
        foreignKey: {
          name: "program_cohort_settings_term_id_fkey",
          columns: ["term_id"],
          references: {
            schema: "public",
            table: "academic_terms",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "program_cohort_settings",
        foreignKey: {
          name: "program_cohort_settings_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "program_cohort_settings",
        foreignKey: {
          name: "program_cohort_settings_locked_by_id_fkey",
          columns: ["locked_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "program_cohort_settings",
        foreignKey: {
          name: "program_cohort_settings_override_by_id_fkey",
          columns: ["override_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "program_cohort_settings",
        foreignKey: {
          name: "program_cohort_settings_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "programs",
        foreignKey: {
          name: "programs_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "programs",
        foreignKey: {
          name: "programs_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "programs",
        foreignKey: {
          name: "programs_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "programs",
        foreignKey: {
          name: "programs_institution_id_fkey",
          columns: ["institution_id"],
          references: {
            schema: "public",
            table: "institutions",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirement_templates",
        foreignKey: {
          name: "requirement_templates_file_id_fkey",
          columns: ["file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirement_templates",
        foreignKey: {
          name: "requirement_templates_uploaded_by_id_fkey",
          columns: ["uploaded_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirement_templates",
        foreignKey: {
          name: "requirement_templates_requirement_id_fkey",
          columns: ["requirement_id"],
          references: {
            schema: "public",
            table: "requirements",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirements",
        foreignKey: {
          name: "requirements_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirements",
        foreignKey: {
          name: "requirements_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirements",
        foreignKey: {
          name: "requirements_scope_section_id_fkey",
          columns: ["scope_section_id"],
          references: { schema: "public", table: "sections", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirements",
        foreignKey: {
          name: "requirements_scope_term_id_fkey",
          columns: ["scope_term_id"],
          references: {
            schema: "public",
            table: "academic_terms",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirements",
        foreignKey: {
          name: "requirements_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "requirements",
        foreignKey: {
          name: "requirements_scope_program_id_fkey",
          columns: ["scope_program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sections",
        foreignKey: {
          name: "sections_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sections",
        foreignKey: {
          name: "sections_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sections",
        foreignKey: {
          name: "sections_program_id_fkey",
          columns: ["program_id"],
          references: { schema: "public", table: "programs", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sections",
        foreignKey: {
          name: "sections_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sections",
        foreignKey: {
          name: "sections_term_id_fkey",
          columns: ["term_id"],
          references: {
            schema: "public",
            table: "academic_terms",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sessions",
        foreignKey: {
          name: "sessions_impersonated_by_fkey",
          columns: ["impersonated_by"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "sessions",
        foreignKey: {
          name: "sessions_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "skills",
        foreignKey: {
          name: "skills_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "skills",
        foreignKey: {
          name: "skills_created_by_id_fkey",
          columns: ["created_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "skills",
        foreignKey: {
          name: "skills_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "staff_profiles",
        foreignKey: {
          name: "staff_profiles_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "student_bookmarks",
        foreignKey: {
          name: "student_bookmarks_posting_id_fkey",
          columns: ["posting_id"],
          references: { schema: "public", table: "postings", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "student_bookmarks",
        foreignKey: {
          name: "student_bookmarks_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "student_profiles",
        foreignKey: {
          name: "student_profiles_resume_file_id_fkey",
          columns: ["resume_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "student_profiles",
        foreignKey: {
          name: "student_profiles_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "student_saved_searches",
        foreignKey: {
          name: "student_saved_searches_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "student_skills",
        foreignKey: {
          name: "student_skills_skill_id_fkey",
          columns: ["skill_id"],
          references: { schema: "public", table: "skills", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "student_skills",
        foreignKey: {
          name: "student_skills_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "system_settings",
        foreignKey: {
          name: "system_settings_updated_by_id_fkey",
          columns: ["updated_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "thread_message_files",
        foreignKey: {
          name: "thread_message_files_file_id_fkey",
          columns: ["file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "thread_message_files",
        foreignKey: {
          name: "thread_message_files_message_id_fkey",
          columns: ["message_id"],
          references: {
            schema: "public",
            table: "thread_messages",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "thread_messages",
        foreignKey: {
          name: "thread_messages_sender_id_fkey",
          columns: ["sender_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "thread_messages",
        foreignKey: {
          name: "thread_messages_thread_id_fkey",
          columns: ["thread_id"],
          references: {
            schema: "public",
            table: "communication_threads",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "thread_participants",
        foreignKey: {
          name: "thread_participants_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "thread_participants",
        foreignKey: {
          name: "thread_participants_thread_id_fkey",
          columns: ["thread_id"],
          references: {
            schema: "public",
            table: "communication_threads",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "time_records",
        foreignKey: {
          name: "time_records_journal_id_fkey",
          columns: ["journal_id"],
          references: {
            schema: "public",
            table: "daily_journals",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "time_records",
        foreignKey: {
          name: "time_records_reviewed_by_id_fkey",
          columns: ["reviewed_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "time_records",
        foreignKey: {
          name: "time_records_revision_of_id_fkey",
          columns: ["revision_of_id"],
          references: {
            schema: "public",
            table: "time_records",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "time_records",
        foreignKey: {
          name: "time_records_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "time_records",
        foreignKey: {
          name: "time_records_supporting_evidence_file_id_fkey",
          columns: ["supporting_evidence_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "time_records",
        foreignKey: {
          name: "time_records_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "two_factors",
        foreignKey: {
          name: "two_factors_user_id_fkey",
          columns: ["user_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "users",
        foreignKey: {
          name: "users_archived_by_id_fkey",
          columns: ["archived_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "users",
        foreignKey: {
          name: "users_institution_id_fkey",
          columns: ["institution_id"],
          references: {
            schema: "public",
            table: "institutions",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "users",
        foreignKey: {
          name: "users_terms_policy_id_fkey",
          columns: ["terms_policy_id"],
          references: {
            schema: "public",
            table: "policy_documents",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "verification_events",
        foreignKey: {
          name: "verification_events_reference_fkey",
          columns: ["reference"],
          references: {
            schema: "public",
            table: "verification_requests",
            columns: ["reference"],
          },
          onDelete: "restrict",
          onUpdate: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_report_versions",
        foreignKey: {
          name: "weekly_report_versions_file_id_fkey",
          columns: ["file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_report_versions",
        foreignKey: {
          name: "weekly_report_versions_requirement_template_id_fkey",
          columns: ["requirement_template_id"],
          references: {
            schema: "public",
            table: "requirement_templates",
            columns: ["id"],
          },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_report_versions",
        foreignKey: {
          name: "weekly_report_versions_submitted_by_id_fkey",
          columns: ["submitted_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_report_versions",
        foreignKey: {
          name: "weekly_report_versions_report_id_fkey",
          columns: ["report_id"],
          references: {
            schema: "public",
            table: "weekly_reports",
            columns: ["id"],
          },
          onDelete: "cascade",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_reports",
        foreignKey: {
          name: "weekly_reports_reviewed_by_id_fkey",
          columns: ["reviewed_by_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_reports",
        foreignKey: {
          name: "weekly_reports_student_id_fkey",
          columns: ["student_id"],
          references: { schema: "public", table: "users", columns: ["id"] },
          onDelete: "restrict",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_reports",
        foreignKey: {
          name: "weekly_reports_supporting_file_id_fkey",
          columns: ["supporting_file_id"],
          references: { schema: "public", table: "files", columns: ["id"] },
          onDelete: "setNull",
        },
      }),
      this.addForeignKey({
        schema: "public",
        table: "weekly_reports",
        foreignKey: {
          name: "weekly_reports_placement_id_fkey",
          columns: ["placement_id"],
          references: {
            schema: "public",
            table: "placements",
            columns: ["id"],
          },
          onDelete: "restrict",
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
