// Routes use these adapters to call the business modules.
export {
  getOwnPlacement,
  getOwnHours,
  listOwnJournal,
  saveJournalEntry,
  deleteJournalEntry,
  listOwnWarWeeks,
  getOwnWarWeek,
  saveWarDraft,
  deleteWarDraft,
  submitSignedWar,
  getOwnClearance,
  submitClearance,
  getOwnFolderDraft,
  saveOwnFolderDraft,
  deleteOwnFolderDraft,
  listSectionTemplates,
  listSectionAnnouncements,
  getOwnRecords,
  submitNarrativeReport,
} from "./student.server.js";

// The marketplace screens and the student posting screens share one adapter.
export {
  applyToPosting,
  getOpenPosting,
  getOwnApplication,
  listOpenPostings,
  listOwnApplications,
  respondToOwnOffer,
  withdrawOwnApplication,
} from "./marketplace.server.js";
export {
  readAdviserDashboard,
  listAdviserWarQueue,
  getAdviserWar,
  recordWarHours,
  returnWar,
  listAdviserPlacements,
  getAdviserClearance,
  getAdviserPlacement,
  decideClearance,
  decideNarrativeReport,
  listAdviserClearances,
  listAdviserNarratives,
  readAdviserReviewQueue,
  readAdviserFile,
  listAdviserSectionCourses,
  listAdviserPrograms,
  setProgramHoursTarget,
  postAnnouncement,
  listAdviserAnnouncements,
  removeAnnouncement,
  publishSectionTemplate,
} from "./adviser.server.js";
export {
  getOwnCompany,
  saveOwnCompany,
  requestCompanyMembership,
  listOwnMembershipRequests,
  uploadRegistrationEvidence,
  readCompanyEvidence,
  readApplicantFile,
  listCompanyPlacements,
} from "./employer.server.js";
export {
  closeOwnPosting,
  getCompanyApplication,
  getOwnPosting,
  listCompanyApplications,
  listOwnPostings,
  listPrograms,
  publishOwnPosting,
  reopenOwnPosting,
  reviewCompanyApplication,
  saveOwnPosting,
  scheduleInterview,
  sendOffer,
  withdrawCompanyOffer,
} from "./marketplace.server.js";
export {
  listAuditorQueue,
  getReviewRequest,
  claimReviewRequest,
  decideReviewRequest,
  declareConflict,
  readEvidenceFile,
} from "./auditor.server.js";
export {
  runOjt,
  unavailableMessage,
  isUnavailable,
  requireOjt,
  ojtFailureStatus,
} from "./result.server.js";
export type {
  ActorInput,
  OjtFailureCode,
  OjtFailure,
  OjtResult,
  DownloadedFile,
  UploadedFile,
} from "./result.server.js";
export type {
  FolderSavedSlot,
  FolderSlot,
  FolderSlotInput,
} from "./student.server.js";
