export type AdviserAssignmentStatus = "active" | "revoked" | "superseded";

export const AdviserAssignmentStatus = {
  active: "active",
  revoked: "revoked",
  superseded: "superseded",
} as const;

export type AllowanceCategory =
  | "with_allowance"
  | "without_allowance"
  | "to_be_discussed";

export const AllowanceCategory = {
  with_allowance: "with_allowance",
  without_allowance: "without_allowance",
  to_be_discussed: "to_be_discussed",
} as const;

export type AnnouncementScopeType =
  | "system_wide"
  | "term"
  | "program"
  | "year_level"
  | "section";

export const AnnouncementScopeType = {
  system_wide: "system_wide",
  term: "term",
  program: "program",
  year_level: "year_level",
  section: "section",
} as const;

export type AnnouncementStatus = "draft" | "published" | "archived";

export const AnnouncementStatus = {
  draft: "draft",
  published: "published",
  archived: "archived",
} as const;

export type ApplicationStatus =
  | "submitted"
  | "under_review"
  | "shortlisted"
  | "offered"
  | "rejected"
  | "withdrawn"
  | "closed"
  | "expired"
  | "offer_accepted"
  | "offer_declined";

export const ApplicationStatus = {
  submitted: "submitted",
  under_review: "under_review",
  shortlisted: "shortlisted",
  offered: "offered",
  rejected: "rejected",
  withdrawn: "withdrawn",
  closed: "closed",
  expired: "expired",
  offer_accepted: "offer_accepted",
  offer_declined: "offer_declined",
} as const;

export type CompanyDocumentStatus =
  | "submitted"
  | "accepted"
  | "rejected"
  | "superseded";

export const CompanyDocumentStatus = {
  submitted: "submitted",
  accepted: "accepted",
  rejected: "rejected",
  superseded: "superseded",
} as const;

export type CompanyDocumentType =
  | "business_permit"
  | "registration"
  | "tax_id"
  | "proof_of_authority"
  | "other";

export const CompanyDocumentType = {
  business_permit: "business_permit",
  registration: "registration",
  tax_id: "tax_id",
  proof_of_authority: "proof_of_authority",
  other: "other",
} as const;

export type CompanySource = "employer_registered" | "student_submitted";

export const CompanySource = {
  employer_registered: "employer_registered",
  student_submitted: "student_submitted",
} as const;

export type CompanyStatus =
  | "draft"
  | "pending_verification"
  | "needs_revision"
  | "verified"
  | "rejected"
  | "suspended"
  | "inactive"
  | "archived";

export const CompanyStatus = {
  draft: "draft",
  pending_verification: "pending_verification",
  needs_revision: "needs_revision",
  verified: "verified",
  rejected: "rejected",
  suspended: "suspended",
  inactive: "inactive",
  archived: "archived",
} as const;

export type ComplaintStatus =
  | "submitted"
  | "under_investigation"
  | "resolved"
  | "dismissed";

export const ComplaintStatus = {
  submitted: "submitted",
  under_investigation: "under_investigation",
  resolved: "resolved",
  dismissed: "dismissed",
} as const;

export type DocumentSubmissionStatus =
  | "pending_submission"
  | "submitted"
  | "under_review"
  | "needs_revision"
  | "approved"
  | "rejected"
  | "superseded"
  | "waived";

export const DocumentSubmissionStatus = {
  pending_submission: "pending_submission",
  submitted: "submitted",
  under_review: "under_review",
  needs_revision: "needs_revision",
  approved: "approved",
  rejected: "rejected",
  superseded: "superseded",
  waived: "waived",
} as const;

export type DuplicateReviewStatus = "possible" | "confirmed" | "dismissed";

export const DuplicateReviewStatus = {
  possible: "possible",
  confirmed: "confirmed",
  dismissed: "dismissed",
} as const;

export type EmployerClaimStatus =
  | "pending"
  | "needs_revision"
  | "approved"
  | "rejected"
  | "cancelled";

export const EmployerClaimStatus = {
  pending: "pending",
  needs_revision: "needs_revision",
  approved: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
} as const;

export type EnrollmentStatus =
  | "enrolled"
  | "inactive"
  | "graduated"
  | "withdrawn";

export const EnrollmentStatus = {
  enrolled: "enrolled",
  inactive: "inactive",
  graduated: "graduated",
  withdrawn: "withdrawn",
} as const;

export type ExternalCompanyReviewStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "revision_requested"
  | "not_required";

export const ExternalCompanyReviewStatus = {
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
  revision_requested: "revision_requested",
  not_required: "not_required",
} as const;

export type ExternalPlacementStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "needs_revision"
  | "approved"
  | "rejected"
  | "withdrawn"
  | "confirmed";

export const ExternalPlacementStatus = {
  draft: "draft",
  submitted: "submitted",
  under_review: "under_review",
  needs_revision: "needs_revision",
  approved: "approved",
  rejected: "rejected",
  withdrawn: "withdrawn",
  confirmed: "confirmed",
} as const;

export type FileVisibility = "private" | "public";

export const FileVisibility = {
  private: "private",
  public: "public",
} as const;

export type InterviewAttendanceOutcome = "completed" | "absent";

export const InterviewAttendanceOutcome = {
  completed: "completed",
  absent: "absent",
} as const;

export type InterviewCancellationKind =
  | "withdrawal"
  | "rejection"
  | "competing_closure"
  | "takedown"
  | "vacancy"
  | "representative";

export const InterviewCancellationKind = {
  withdrawal: "withdrawal",
  rejection: "rejection",
  competing_closure: "competing_closure",
  takedown: "takedown",
  vacancy: "vacancy",
  representative: "representative",
} as const;

export type InterviewMode = "onsite" | "phone" | "video";

export const InterviewMode = {
  onsite: "onsite",
  phone: "phone",
  video: "video",
} as const;

export type InterviewRescheduleStatus =
  | "pending"
  | "approved"
  | "alternative_proposed"
  | "declined"
  | "withdrawn"
  | "cancelled";

export const InterviewRescheduleStatus = {
  pending: "pending",
  approved: "approved",
  alternative_proposed: "alternative_proposed",
  declined: "declined",
  withdrawn: "withdrawn",
  cancelled: "cancelled",
} as const;

export type JobStatus =
  | "pending"
  | "processing"
  | "retry"
  | "completed"
  | "failed";

export const JobStatus = {
  pending: "pending",
  processing: "processing",
  retry: "retry",
  completed: "completed",
  failed: "failed",
} as const;

export type JobType =
  | "email_notification"
  | "file_scan"
  | "export_generation"
  | "storage_reconciliation"
  | "retention_purge"
  | "posting_deadline"
  | "offer_reminder";

export const JobType = {
  email_notification: "email_notification",
  file_scan: "file_scan",
  export_generation: "export_generation",
  storage_reconciliation: "storage_reconciliation",
  retention_purge: "retention_purge",
  posting_deadline: "posting_deadline",
  offer_reminder: "offer_reminder",
} as const;

export type JournalStatus = "draft" | "saved";

export const JournalStatus = {
  draft: "draft",
  saved: "saved",
} as const;

export type MoaProposalKind = "revision" | "company_terms";

export const MoaProposalKind = {
  revision: "revision",
  company_terms: "company_terms",
} as const;

export type MoaProposalStatus = "submitted" | "approved" | "rejected";

export const MoaProposalStatus = {
  submitted: "submitted",
  approved: "approved",
  rejected: "rejected",
} as const;

export type NotificationType =
  | "account_activation"
  | "correction_request"
  | "company_verification"
  | "employer_claim"
  | "posting_review"
  | "application"
  | "offer"
  | "external_placement"
  | "document_review"
  | "time_record_review"
  | "deadline"
  | "announcement"
  | "deployment"
  | "termination"
  | "completion"
  | "new_message"
  | "company_suspension"
  | "weekly_report_review";

export const NotificationType = {
  account_activation: "account_activation",
  correction_request: "correction_request",
  company_verification: "company_verification",
  employer_claim: "employer_claim",
  posting_review: "posting_review",
  application: "application",
  offer: "offer",
  external_placement: "external_placement",
  document_review: "document_review",
  time_record_review: "time_record_review",
  deadline: "deadline",
  announcement: "announcement",
  deployment: "deployment",
  termination: "termination",
  completion: "completion",
  new_message: "new_message",
  company_suspension: "company_suspension",
  weekly_report_review: "weekly_report_review",
} as const;

export type OfferExtensionStatus =
  | "pending"
  | "approved"
  | "denied"
  | "superseded";

export const OfferExtensionStatus = {
  pending: "pending",
  approved: "approved",
  denied: "denied",
  superseded: "superseded",
} as const;

export type OfferStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "expired"
  | "withdrawn";

export const OfferStatus = {
  pending: "pending",
  accepted: "accepted",
  declined: "declined",
  expired: "expired",
  withdrawn: "withdrawn",
} as const;

export type OvertimeAuthorizationStatus = "pending" | "approved" | "denied";

export const OvertimeAuthorizationStatus = {
  pending: "pending",
  approved: "approved",
  denied: "denied",
} as const;

export type ParticipantRole =
  | "requester"
  | "reviewer"
  | "adviser"
  | "company_representative"
  | "student"
  | "auditor"
  | "admin";

export const ParticipantRole = {
  requester: "requester",
  reviewer: "reviewer",
  adviser: "adviser",
  company_representative: "company_representative",
  student: "student",
  auditor: "auditor",
  admin: "admin",
} as const;

export type PlacementHoldSource = "school" | "company";

export const PlacementHoldSource = {
  school: "school",
  company: "company",
} as const;

export type PlacementHoldStatus = "active" | "released";

export const PlacementHoldStatus = {
  active: "active",
  released: "released",
} as const;

export type PlacementRequestStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "cancelled";

export const PlacementRequestStatus = {
  pending: "pending",
  under_review: "under_review",
  approved: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
} as const;

export type PlacementRequestType =
  | "cancellation"
  | "termination"
  | "transfer"
  | "detail_correction";

export const PlacementRequestType = {
  cancellation: "cancellation",
  termination: "termination",
  transfer: "transfer",
  detail_correction: "detail_correction",
} as const;

export type PlacementSource = "internal" | "external";

export const PlacementSource = {
  internal: "internal",
  external: "external",
} as const;

export type PlacementStatus =
  | "pending_requirements"
  | "pending_deployment"
  | "active"
  | "inactive"
  | "pending_completion_review"
  | "completed"
  | "cancelled"
  | "terminated";

export const PlacementStatus = {
  pending_requirements: "pending_requirements",
  pending_deployment: "pending_deployment",
  active: "active",
  inactive: "inactive",
  pending_completion_review: "pending_completion_review",
  completed: "completed",
  cancelled: "cancelled",
  terminated: "terminated",
} as const;

export type PolicyType = "terms_and_conditions" | "data_privacy_notice";

export const PolicyType = {
  terms_and_conditions: "terms_and_conditions",
  data_privacy_notice: "data_privacy_notice",
} as const;

export type PostingSkillType = "required" | "preferred";

export const PostingSkillType = {
  required: "required",
  preferred: "preferred",
} as const;

export type PostingStatus =
  | "draft"
  | "pending_review"
  | "needs_revision"
  | "approved"
  | "published"
  | "rejected"
  | "closed"
  | "inactive"
  | "archived";

export const PostingStatus = {
  draft: "draft",
  pending_review: "pending_review",
  needs_revision: "needs_revision",
  approved: "approved",
  published: "published",
  rejected: "rejected",
  closed: "closed",
  inactive: "inactive",
  archived: "archived",
} as const;

export type PrivacyRequestStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "fulfilled";

export const PrivacyRequestStatus = {
  pending: "pending",
  under_review: "under_review",
  approved: "approved",
  rejected: "rejected",
  fulfilled: "fulfilled",
} as const;

export type PrivacyRequestType =
  | "access"
  | "correction"
  | "objection"
  | "erasure_blocking"
  | "portability"
  | "consent_withdrawal";

export const PrivacyRequestType = {
  access: "access",
  correction: "correction",
  objection: "objection",
  erasure_blocking: "erasure_blocking",
  portability: "portability",
  consent_withdrawal: "consent_withdrawal",
} as const;

export type ProgramStatus = "active" | "inactive" | "archived";

export const ProgramStatus = {
  active: "active",
  inactive: "inactive",
  archived: "archived",
} as const;

export type ProtectedChangeStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "cancelled"
  | "superseded";

export const ProtectedChangeStatus = {
  pending: "pending",
  under_review: "under_review",
  approved: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
  superseded: "superseded",
} as const;

export type RepresentativeStatus = "active" | "replaced";

export const RepresentativeStatus = {
  active: "active",
  replaced: "replaced",
} as const;

export type RequirementFrequency = "once" | "daily" | "weekly";

export const RequirementFrequency = {
  once: "once",
  daily: "daily",
  weekly: "weekly",
} as const;

export type RequirementStage = "pre_deployment" | "during" | "completion";

export const RequirementStage = {
  pre_deployment: "pre_deployment",
  during: "during",
  completion: "completion",
} as const;

export type RequirementStatus = "active" | "archived";

export const RequirementStatus = {
  active: "active",
  archived: "archived",
} as const;

export type RequirementSubmissionMode =
  | "physical"
  | "digital"
  | "both"
  | "either";

export const RequirementSubmissionMode = {
  physical: "physical",
  digital: "digital",
  both: "both",
  either: "either",
} as const;

export type ScanStatus = "pending" | "clean" | "infected";

export const ScanStatus = {
  pending: "pending",
  clean: "clean",
  infected: "infected",
} as const;

export type SectionStatus = "active" | "archived";

export const SectionStatus = {
  active: "active",
  archived: "archived",
} as const;

export type Semester = "first" | "second" | "summer";

export const Semester = {
  first: "first",
  second: "second",
  summer: "summer",
} as const;

export type TermStatus = "upcoming" | "active" | "closed" | "archived";

export const TermStatus = {
  upcoming: "upcoming",
  active: "active",
  closed: "closed",
  archived: "archived",
} as const;

export type ThreadStatus = "open" | "closed" | "archived";

export const ThreadStatus = {
  open: "open",
  closed: "closed",
  archived: "archived",
} as const;

export type ThreadSubjectType =
  | "document_submission"
  | "company_verification"
  | "internship_application"
  | "time_record"
  | "account_correction"
  | "company_complaint"
  | "placement_request"
  | "external_placement_request"
  | "employer_claim"
  | "posting"
  | "weekly_report"
  | "announcement";

export const ThreadSubjectType = {
  document_submission: "document_submission",
  company_verification: "company_verification",
  internship_application: "internship_application",
  time_record: "time_record",
  account_correction: "account_correction",
  company_complaint: "company_complaint",
  placement_request: "placement_request",
  external_placement_request: "external_placement_request",
  employer_claim: "employer_claim",
  posting: "posting",
  weekly_report: "weekly_report",
  announcement: "announcement",
} as const;

export type TimeRecordStatus =
  | "draft"
  | "submitted"
  | "needs_revision"
  | "approved"
  | "rejected"
  | "voided";

export const TimeRecordStatus = {
  draft: "draft",
  submitted: "submitted",
  needs_revision: "needs_revision",
  approved: "approved",
  rejected: "rejected",
  voided: "voided",
} as const;

export type UserRole =
  | "admin"
  | "auditor"
  | "company_representative"
  | "student"
  | "adviser";

export const UserRole = {
  admin: "admin",
  auditor: "auditor",
  company_representative: "company_representative",
  student: "student",
  adviser: "adviser",
} as const;

export type UserStatus =
  | "pending_activation"
  | "active"
  | "deactivated"
  | "archived";

export const UserStatus = {
  pending_activation: "pending_activation",
  active: "active",
  deactivated: "deactivated",
  archived: "archived",
} as const;

export type VerificationDecision =
  | "approved"
  | "rejected"
  | "revision_requested"
  | "suspended"
  | "reactivated";

export const VerificationDecision = {
  approved: "approved",
  rejected: "rejected",
  revision_requested: "revision_requested",
  suspended: "suspended",
  reactivated: "reactivated",
} as const;

export type VerificationKind =
  | "registration"
  | "proposal"
  | "claim"
  | "replacement"
  | "change"
  | "renewal";

export const VerificationKind = {
  registration: "registration",
  proposal: "proposal",
  claim: "claim",
  replacement: "replacement",
  change: "change",
  renewal: "renewal",
} as const;

export type VerificationState =
  | "submitted"
  | "reviewing"
  | "revision"
  | "resubmitted"
  | "approved"
  | "rejected"
  | "withdrawn";

export const VerificationState = {
  submitted: "submitted",
  reviewing: "reviewing",
  revision: "revision",
  resubmitted: "resubmitted",
  approved: "approved",
  rejected: "rejected",
  withdrawn: "withdrawn",
} as const;

export type WeeklyReportStatus =
  | "draft"
  | "submitted"
  | "needs_revision"
  | "approved"
  | "rejected";

export const WeeklyReportStatus = {
  draft: "draft",
  submitted: "submitted",
  needs_revision: "needs_revision",
  approved: "approved",
  rejected: "rejected",
} as const;

export type WorkArrangement = "onsite";

export const WorkArrangement = {
  onsite: "onsite",
} as const;
