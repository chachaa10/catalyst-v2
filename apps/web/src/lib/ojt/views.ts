interface FileRef {
  fileName: string;
  href: string;
  sizeBytes: number;
}

type PlacementRoute = "outside" | "portal";

export type PlacementStatus = "active" | "completed" | "ended";

export type ClearanceState = "cleared" | "needs_review" | "none" | "returned";

export type ClearanceDocKind =
  | "company_acceptance"
  | "memorandum_of_agreement"
  | "statement_of_co_responsibility";

export type WarStatus =
  | "draft"
  | "hours_recorded"
  | "in_review"
  | "none"
  | "returned";

export type NarrativeStatus = "accepted" | "in_review" | "none" | "returned";

export type ApplicationStatus =
  | "submitted"
  | "under_review"
  | "shortlisted"
  | "interview"
  | "offered"
  | "accepted"
  | "rejected"
  | "withdrawn";

export type OfferStatus =
  | "open"
  | "accepted"
  | "declined"
  | "expired"
  | "withdrawn";

export type PostingStatus = "closed" | "draft" | "published";

export type ReviewRequestStatus =
  | "draft"
  | "in_review"
  | "approved"
  | "rejected"
  | "returned";

interface WarTimeRange {
  startMinute: number;
  endMinute: number;
}

interface WarDay {
  accomplishments: string;
  netMinutes: number;
  timeRanges: WarTimeRange[];
  workDate: string;
}

export interface HoursProgress {
  targetMinutes: number | null;
  recordedMinutes: number;
}

export interface JournalEntry {
  body: string;
  entryDate: string;
  id: string;
  updatedAt: string;
}

interface WarHistoryRow {
  decidedAt: string | null;
  decision: "in_review" | "recorded" | "returned";
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  signedFile: FileRef | null;
  submittedAt: string;
}

export interface WarWeekRow {
  decidedAt: string | null;
  id: string;
  returnReason: string | null;
  revision: number;
  signedFile: FileRef | null;
  status: WarStatus;
  studentName: string;
  submittedAt: string | null;
  totalMinutes: number | null;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}

export interface WarWeekDetail extends WarWeekRow {
  canEditDraft: boolean;
  days: WarDay[];
  department: string | null;
  draftTotalMinutes: number;
  history: WarHistoryRow[];
  hostName: string | null;
  supervisorContact: string | null;
  supervisorName: string | null;
}

interface ClearanceEvidenceRow {
  file: FileRef;
  kind: ClearanceDocKind;
}

export interface ClearanceSubmissionRow {
  decidedAt: string | null;
  decision: "cleared" | "in_review" | "returned";
  evidence: ClearanceEvidenceRow[];
  id: string;
  returnReason: string | null;
  revision: number;
  submittedAt: string;
}

export interface ClearanceView {
  adviserName: string | null;
  hostName: string;
  requiredKinds: ClearanceDocKind[];
  route: PlacementRoute;
  state: ClearanceState;
  submissions: ClearanceSubmissionRow[];
}

export interface FolderDraftFileView {
  documentId: string;
  fileName: string;
  kind: ClearanceDocKind;
  sizeBytes: number;
}

export interface FolderDraftView {
  files: FolderDraftFileView[];
  outsideCompanyAddress: string;
  outsideCompanyName: string;
  route: PlacementRoute | null;
  savedAt: string;
}

type FolderDraftHeldReason = "cleared" | "in_review";

export interface FolderDraftRead {
  draft: FolderDraftView | null;
  heldReason: FolderDraftHeldReason | null;

  open: boolean;

  restore: boolean;
}

export interface AnnouncementView {
  adviserName: string;
  body: string;

  endsAt: string | null;
  id: string;
  postedAt: string;
  removedAt: string | null;
  sectionCourseCode: string;
  sectionCourseId: string;
  status: "posted" | "removed" | "expired";
  title: string;
}

export type CompanyStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "returned"
  | "rejected"
  | "suspended";

export type MembershipStatus = "active" | "none" | "pending" | "revoked";

export interface CompanyEvidenceRow {
  file: FileRef;
  label: string;
  returnReason: string | null;
  status: "pending" | "verified" | "returned" | "rejected";
}

export interface CompanyView {
  address: string;
  blockedReason: string | null;
  canRecruit: boolean;

  checks: CompanyCheckView[];
  contactEmail: string | null;
  evidence: CompanyEvidenceRow[];
  id: string | null;
  membershipStatus: MembershipStatus;
  name: string;
  representativeStatus: "pending" | "verified" | "returned" | "rejected";
  status: CompanyStatus;
}

export interface NoticeView {
  createdAt: string;
  id: string;
  readAt: string | null;
  relatedId: string | null;
  relatedType: string | null;
  status: "queued" | "sent" | "failed";
  subject: string;
  template: string;
}

export interface OwnMembershipView {
  companyName: string;
  decidedAt: string | null;
  id: string;
  reason: string | null;
  requestedAt: string;
  status: "pending" | "active" | "revoked";
}

export interface CompanyCheckView {
  key: "company_registration" | "representative_authority";
  label: string;

  ownerName: string | null;

  reason: string | null;

  state: "missing" | "in_review" | "returned" | "approved" | "rejected";
  submittedAt: string | null;
}

export interface ReviewRequestRow {
  company_managerName: string | null;
  claimedByMe: boolean;
  companyName: string;
  id: string;
  kind: "company" | "representative";

  kindLabel: string;

  latestRevision: number | null;
  status: ReviewRequestStatus;
  submittedAt: string;
}

export interface ReviewRequestDetail extends ReviewRequestRow {
  canClaim: boolean;
  canDecide: boolean;
  canDeclareConflict: boolean;
  evidence: CompanyEvidenceRow[];
  history: {
    action: string;
    actorName: string;
    at: string;
    id: string;
    reason: string | null;
  }[];
  legalName: string;
  registrationNumber: string | null;
  representativeEmail: string | null;
  representativeName: string;
}

export interface AdviserClearanceRow {
  companyName: string;
  id: string;
  returnReason: string | null;
  revision: number;
  route: PlacementRoute;
  state: ClearanceState;
  studentName: string | null;
  submittedAt: string;
}

export interface AdviserNarrativeRow {
  companyName: string;
  decidedAt: string | null;
  placementId: string;
  file: FileRef;
  id: string;
  recordedMinutes: number | null;
  returnReason: string | null;
  revision: number;
  status: NarrativeStatus;
  studentName: string;
  submittedAt: string;
  targetMinutes: number | null;
}

export interface AdviserDashboardView {
  clearances: AdviserClearanceRow[];
  counts: {
    clearances: number;
    narratives: number;
    war: number;
  };
  narratives: AdviserNarrativeRow[];
  warQueue: WarWeekRow[];
}

export interface ProgramTargetRow {
  code: string;
  id: string;
  name: string;
  studentCount: number;
  targetMinutes: number | null;
}
