/**
 * The one server adapter for the OJT role portals.
 *
 * Every role route calls this module. A route never imports a core use case,
 * and it never reads the database. `packages/core` owns the rules, the
 * permission checks, and the writes.
 *
 * ## Wiring
 *
 * The backend worker adds the core facade operations that this file lists.
 * Each operation names its expected core call in its doc comment. To wire one
 * operation, replace the `unwired(...)` call with `runOjt(...)`:
 *
 * ```ts
 * // before
 * export const listOwnWarWeeks = (input: ActorInput) => unwired("placements.listOwnWarWeeks", ...);
 *
 * // after
 * export const listOwnWarWeeks = (input: ActorInput) =>
 *   runOjt(placements.listOwnWarWeeks({ actor: input.actor }));
 * ```
 *
 * A view model may need a small mapper from the core DTO to the shape in
 * `$lib/ojt/views.ts`.
 *
 * ## Fail closed
 *
 * An unwired operation returns the code `UNAVAILABLE`. It never returns empty
 * data and it never writes. The screen shows the reason and the next step.
 * No operation in this file trusts a screen value for identity or scope. The
 * actor comes from the session.
 */

import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import { AppError } from "@catalyst-v2/core/shared/errors";
import { error } from "@sveltejs/kit";
import type { Effect } from "effect";

import type {
  AdviserClearanceDetail,
  AdviserClearanceRow,
  AdviserDashboardView,
  AdviserNarrativeRow,
  AdviserPlacementDetail,
  AdviserPlacementRow,
  AnnouncementView,
  ApplicationDetail,
  ApplicationRow,
  ClearanceView,
  CompanyView,
  HoursProgress,
  JournalEntry,
  NarrativeRow,
  PlacementSummary,
  PostingDetail,
  PostingRow,
  ProgramTargetRow,
  RecordsView,
  ReviewRequestDetail,
  ReviewRequestRow,
  SectionCourseRow,
  TemplateView,
  WarWeekDetail,
  WarWeekRow,
} from "#lib/ojt/views.js";

import { runServerEffect } from "../effect-result.server.js";

export interface ActorInput {
  actor: Actor;
}

export type OjtFailureCode =
  | "UNAVAILABLE"
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "DATABASE"
  | "INTERNAL";

export interface OjtFailure {
  code: OjtFailureCode;
  message: string;
}

export type OjtResult<T> =
  | { readonly failure: OjtFailure; readonly ok: false }
  | { readonly ok: true; readonly value: T };

export interface DownloadedFile {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
}

/** A file that the browser sends in a multipart form. */
export interface UploadedFile {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
  sizeBytes: number;
}

const codeByAppError: Record<string, OjtFailureCode> = {
  CONFLICT: "CONFLICT",
  DATABASE: "DATABASE",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  UNAUTHORIZED: "UNAUTHORIZED",
  VALIDATION: "VALIDATION",
};

const failureOf = (cause: unknown): OjtFailure => {
  if (cause instanceof AppError) {
    return {
      code: codeByAppError[cause.code] ?? "INTERNAL",
      message: cause.message,
    };
  }

  return {
    code: "INTERNAL",
    message: "The request failed. Try again.",
  };
};

/** Run one core operation and return a plain result. */
export const runOjt = async <A, E>(
  effect: Effect.Effect<A, E, AppServices>
): Promise<OjtResult<A>> => {
  const result = await runServerEffect(effect);

  return result.ok
    ? { ok: true, value: result.value }
    : { failure: failureOf(result.error), ok: false };
};

/**
 * A stop for an operation that the server cannot serve yet.
 * The message states the truth: nothing was saved.
 */
const unwired = <T>(operation: string): Promise<OjtResult<T>> =>
  Promise.resolve({
    failure: {
      code: "UNAVAILABLE",
      message: `The ${operation} step is not connected to the server yet. Nothing was saved. Ask the school to finish the server setup, then try again.`,
    },
    ok: false,
  });

export const unavailableMessage = (failure: OjtFailure) => failure.message;

export const isUnavailable = (failure: OjtFailure) =>
  failure.code === "UNAVAILABLE";

const statusByCode: Record<OjtFailureCode, number> = {
  CONFLICT: 409,
  DATABASE: 503,
  FORBIDDEN: 403,
  INTERNAL: 500,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  UNAVAILABLE: 503,
  VALIDATION: 400,
};

/**
 * Use this in `load`. It turns a failure into a SvelteKit error page with the
 * real code and message. An unwired step fails closed with 503.
 */
export const requireOjt = <T>(result: OjtResult<T>): T => {
  if (result.ok) {
    return result.value;
  }

  error(statusByCode[result.failure.code], result.failure.message);
};

/** Use this in an action when a failure blocks the write. */
export const ojtFailureStatus = (failure: OjtFailure) =>
  statusByCode[failure.code];

/* ------------------------------------------------------------------ *
 * Student
 * ------------------------------------------------------------------ */

/** core: placements.getOwnPlacement({ actor }) -> PlacementSummary | null */
export const getOwnPlacement = (
  _input: ActorInput
): Promise<OjtResult<PlacementSummary | null>> => unwired("placement record");

/** core: placements.getOwnHours({ actor }) -> HoursProgress */
export const getOwnHours = (
  _input: ActorInput
): Promise<OjtResult<HoursProgress>> => unwired("recorded hours");

/** core: placements.listOwnJournal({ actor }) -> JournalEntry[] */
export const listOwnJournal = (
  _input: ActorInput
): Promise<OjtResult<JournalEntry[]>> => unwired("journal");

/** core: placements.saveJournalEntry({ actor, entry }) -> JournalEntry */
export const saveJournalEntry = (_input: {
  actor: Actor;
  body: string;
  entryDate: string;
  entryId: string | null;
}): Promise<OjtResult<JournalEntry>> => unwired("journal note");

/** core: placements.deleteJournalEntry({ actor, entryId }) */
export const deleteJournalEntry = (_input: {
  actor: Actor;
  entryId: string;
}): Promise<OjtResult<null>> => unwired("journal note");

/** core: placements.listOwnWarWeeks({ actor }) -> WarWeekRow[] */
export const listOwnWarWeeks = (
  _input: ActorInput
): Promise<OjtResult<WarWeekRow[]>> => unwired("weekly report list");

/** core: placements.getOwnWarWeek({ actor, reportId }) -> WarWeekDetail */
export const getOwnWarWeek = (_input: {
  actor: Actor;
  reportId: string;
}): Promise<OjtResult<WarWeekDetail>> => unwired("weekly report");

/** core: placements.saveWarDraft({ actor, draft }) -> { reportId } */
export const saveWarDraft = (_input: {
  actor: Actor;
  days: {
    accomplishments: string;
    netMinutes: number;
    timeRanges: { endMinute: number; startMinute: number }[];
    workDate: string;
  }[];
  department: string;
  reportId: string | null;
  supervisorContact: string;
  supervisorName: string;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}): Promise<OjtResult<{ reportId: string }>> => unwired("weekly report draft");

/** core: placements.deleteWarDraft({ actor, reportId }) */
export const deleteWarDraft = (_input: {
  actor: Actor;
  reportId: string;
}): Promise<OjtResult<null>> => unwired("weekly report draft");

/** core: placements.submitSignedWar({ actor, submission }) -> { submissionId } */
export const submitSignedWar = (_input: {
  actor: Actor;
  file: UploadedFile;
  reportId: string | null;
  weekEnd: string;
  weekNumber: number;
  weekStart: string;
}): Promise<OjtResult<{ reportId: string }>> => unwired("signed weekly report");

/** core: documents.readWarFile({ actor, reportId, submissionId }) */
export const readWarFile = (_input: {
  actor: Actor;
  reportId: string;
  submissionId: string;
}): Promise<OjtResult<DownloadedFile>> => unwired("signed weekly report file");

/** core: placements.getOwnClearance({ actor }) -> ClearanceView | null */
export const getOwnClearance = (
  _input: ActorInput
): Promise<OjtResult<ClearanceView | null>> => unwired("initial folder");

/** core: placements.submitClearance({ actor, files }) -> ClearanceView */
export const submitClearance = (_input: {
  actor: Actor;
  companyAcceptance: UploadedFile;
  memorandum: UploadedFile;
  outsideCompanyAddress: string | null;
  outsideCompanyName: string | null;
  statementOfCoResponsibility: UploadedFile;
}): Promise<OjtResult<null>> => unwired("initial folder");

/** core: placements.listSectionTemplates({ actor }) -> TemplateView[] */
export const listSectionTemplates = (
  _input: ActorInput
): Promise<OjtResult<TemplateView[]>> => unwired("school templates");

/** core: placements.listSectionAnnouncements({ actor }) -> AnnouncementView[] */
export const listSectionAnnouncements = (
  _input: ActorInput
): Promise<OjtResult<AnnouncementView[]>> => unwired("adviser announcements");

/** core: placements.getOwnRecords({ actor }) -> RecordsView */
export const getOwnRecords = (
  _input: ActorInput
): Promise<OjtResult<RecordsView>> => unwired("OJT records");

/** core: placements.submitNarrativeReport({ actor, file }) -> NarrativeRow */
export const submitNarrativeReport = (_input: {
  actor: Actor;
  file: UploadedFile;
}): Promise<OjtResult<NarrativeRow>> => unwired("OJT Narrative Report");

/** core: documents.readNarrativeFile({ actor, submissionId }) */
export const readNarrativeFile = (_input: {
  actor: Actor;
  submissionId: string;
}): Promise<OjtResult<DownloadedFile>> => unwired("OJT Narrative Report file");

/** core: documents.readTemplateFile({ actor, templateId }) */
export const readTemplateFile = (_input: {
  actor: Actor;
  kind: string;
}): Promise<OjtResult<DownloadedFile>> => unwired("school template file");

/** core: internships.listOpenPostings({ actor, search }) -> PostingRow[] */
export const listOpenPostings = (_input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<PostingRow[]>> => unwired("posting list");

/** core: internships.getOpenPosting({ actor, postingId }) -> PostingDetail */
export const getOpenPosting = (_input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<PostingDetail>> => unwired("posting");

/** core: applications.applyToPosting({ actor, application }) */
export const applyToPosting = (_input: {
  actor: Actor;
  endorsement: UploadedFile;
  postingId: string;
  resume: UploadedFile;
}): Promise<OjtResult<{ applicationId: string }>> => unwired("application");

/** core: applications.listOwnApplications({ actor }) -> ApplicationRow[] */
export const listOwnApplications = (
  _input: ActorInput
): Promise<OjtResult<ApplicationRow[]>> => unwired("application list");

/** core: applications.getOwnApplication({ actor, applicationId }) */
export const getOwnApplication = (_input: {
  actor: Actor;
  applicationId: string;
}): Promise<OjtResult<ApplicationDetail>> => unwired("application");

/** core: applications.respondToOwnOffer({ actor, applicationId, decision }) */
export const respondToOwnOffer = (_input: {
  actor: Actor;
  applicationId: string;
  decision: "accept" | "decline";
}): Promise<OjtResult<null>> => unwired("offer");

/** core: applications.withdrawOwnApplication({ actor, applicationId, reason }) */
export const withdrawOwnApplication = (_input: {
  actor: Actor;
  applicationId: string;
  reason: string;
}): Promise<OjtResult<null>> => unwired("application");

/* ------------------------------------------------------------------ *
 * Adviser
 * ------------------------------------------------------------------ */

/** core: placements.readAdviserDashboard({ actor }) -> AdviserDashboardView */
export const readAdviserDashboard = (
  _input: ActorInput
): Promise<OjtResult<AdviserDashboardView>> => unwired("adviser queue");

/** core: placements.listAdviserWarQueue({ actor, search }) -> WarWeekRow[] */
export const listAdviserWarQueue = (_input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<WarWeekRow[]>> => unwired("weekly report queue");

/** core: placements.getAdviserWar({ actor, submissionId }) -> WarWeekDetail */
export const getAdviserWar = (_input: {
  actor: Actor;
  submissionId: string;
}): Promise<OjtResult<WarWeekDetail>> => unwired("weekly report review");

/** core: placements.recordWarHours({ actor, submissionId, minutes }) */
export const recordWarHours = (_input: {
  actor: Actor;
  minutes: number;
  submissionId: string;
}): Promise<OjtResult<null>> => unwired("recorded hours");

/** core: placements.returnWar({ actor, submissionId, reason }) */
export const returnWar = (_input: {
  actor: Actor;
  reason: string;
  submissionId: string;
}): Promise<OjtResult<null>> => unwired("weekly report review");

/** core: placements.listAdviserPlacements({ actor }) -> AdviserPlacementRow[] */
export const listAdviserPlacements = (
  _input: ActorInput
): Promise<OjtResult<AdviserPlacementRow[]>> => unwired("student folder list");

/** core: placements.getAdviserClearance({ actor, clearanceId }) */
export const getAdviserClearance = (_input: {
  actor: Actor;
  clearanceId: string;
}): Promise<OjtResult<AdviserClearanceDetail>> => unwired("initial folder");

/** core: placements.getAdviserPlacement({ actor, placementId }) */
export const getAdviserPlacement = (_input: {
  actor: Actor;
  placementId: string;
}): Promise<OjtResult<AdviserPlacementDetail>> => unwired("student folder");

/** core: placements.decideClearance({ actor, clearanceId, decision, reason }) */
export const decideClearance = (_input: {
  actor: Actor;
  clearanceId: string;
  decision: "cleared" | "returned";
  reason: string;
}): Promise<OjtResult<null>> => unwired("initial folder check");

/** core: placements.decideNarrativeReport({ actor, submissionId, decision, reason }) */
export const decideNarrativeReport = (_input: {
  actor: Actor;
  decision: "accepted" | "returned";
  reason: string;
  submissionId: string;
}): Promise<OjtResult<null>> => unwired("Narrative Report review");

/** core: placements.listAdviserClearances({ actor }) -> AdviserClearanceRow[] */
export const listAdviserClearances = (
  _input: ActorInput
): Promise<OjtResult<AdviserClearanceRow[]>> => unwired("initial folder queue");

/** core: placements.listAdviserNarratives({ actor }) -> AdviserNarrativeRow[] */
export const listAdviserNarratives = (
  _input: ActorInput
): Promise<OjtResult<AdviserNarrativeRow[]>> =>
  unwired("Narrative Report queue");

/** core: documents.readAdviserFile({ actor, submissionId, kind }) */
export const readAdviserFile = (_input: {
  actor: Actor;
  kind: "narrative" | "war";
  submissionId: string;
}): Promise<OjtResult<DownloadedFile>> => unwired("student file");

/** core: academics.listAdviserSectionCourses({ actor }) -> SectionCourseRow[] */
export const listAdviserSectionCourses = (
  _input: ActorInput
): Promise<OjtResult<SectionCourseRow[]>> => unwired("section courses");

/** core: academics.listAdviserPrograms({ actor }) -> ProgramTargetRow[] */
export const listAdviserPrograms = (
  _input: ActorInput
): Promise<OjtResult<ProgramTargetRow[]>> => unwired("program hours target");

/** core: academics.setProgramHoursTarget({ actor, programId, minutes }) */
export const setProgramHoursTarget = (_input: {
  actor: Actor;
  minutes: number;
  programId: string;
}): Promise<OjtResult<null>> => unwired("program hours target");

/** core: placements.postAnnouncement({ actor, announcement }) */
export const postAnnouncement = (_input: {
  actor: Actor;
  body: string;
  endsAt: string | null;
  sectionCourseId: string;
  title: string;
}): Promise<OjtResult<null>> => unwired("announcement");

/** core: placements.listAdviserAnnouncements({ actor }) -> AnnouncementView[] */
export const listAdviserAnnouncements = (
  _input: ActorInput
): Promise<OjtResult<AnnouncementView[]>> => unwired("announcement list");

/** core: placements.removeAnnouncement({ actor, announcementId, reason }) */
export const removeAnnouncement = (_input: {
  actor: Actor;
  announcementId: string;
  reason: string;
}): Promise<OjtResult<null>> => unwired("announcement");

/** core: placements.publishSectionTemplate({ actor, template }) */
export const publishSectionTemplate = (_input: {
  actor: Actor;
  file: UploadedFile;
  instructions: string;
  kind: string;
}): Promise<OjtResult<null>> => unwired("school template");

/* ------------------------------------------------------------------ *
 * Employer
 * ------------------------------------------------------------------ */

/** core: organizations.getOwnCompany({ actor }) -> CompanyView */
export const getOwnCompany = (
  _input: ActorInput
): Promise<OjtResult<CompanyView>> => unwired("company record");

/** core: organizations.saveOwnCompany({ actor, profile }) */
export const saveOwnCompany = (_input: {
  actor: Actor;
  address: string;
  contactEmail: string;
  name: string;
}): Promise<OjtResult<null>> => unwired("company record");

/** core: organizations.requestCompanyMembership({ actor, companyName }) */
export const requestCompanyMembership = (_input: {
  actor: Actor;
  companyName: string;
}): Promise<OjtResult<null>> => unwired("company membership");

/** core: organizations.uploadRegistrationEvidence({ actor, file }) */
export const uploadRegistrationEvidence = (_input: {
  actor: Actor;
  file: UploadedFile;
}): Promise<OjtResult<null>> => unwired("registration evidence");

/** core: organizations.readCompanyEvidence({ actor, documentId }) */
export const readCompanyEvidence = (_input: {
  actor: Actor;
  documentId: string;
}): Promise<OjtResult<DownloadedFile>> => unwired("registration evidence");

/** core: internships.listOwnPostings({ actor }) -> PostingRow[] */
export const listOwnPostings = (
  _input: ActorInput
): Promise<OjtResult<PostingRow[]>> => unwired("posting list");

/** core: internships.getOwnPosting({ actor, postingId }) -> PostingDetail */
export const getOwnPosting = (_input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<PostingDetail>> => unwired("posting");

/** core: internships.saveOwnPosting({ actor, posting }) */
export const saveOwnPosting = (_input: {
  actor: Actor;
  applicationDeadline: string;
  conditions: string;
  description: string;
  endsAt: string;
  location: string;
  postingId: string | null;
  slots: number;
  startsAt: string;
  title: string;
  workMode: "hybrid" | "onsite" | "remote";
}): Promise<OjtResult<{ postingId: string }>> => unwired("posting");

/** core: internships.publishOwnPosting({ actor, postingId }) */
export const publishOwnPosting = (_input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<null>> => unwired("posting");

/** core: internships.closeOwnPosting({ actor, postingId, reason }) */
export const closeOwnPosting = (_input: {
  actor: Actor;
  postingId: string;
  reason: string;
}): Promise<OjtResult<null>> => unwired("posting");

/** core: internships.reopenOwnPosting({ actor, postingId }) */
export const reopenOwnPosting = (_input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<null>> => unwired("posting");

/** core: applications.listCompanyApplications({ actor }) -> ApplicationRow[] */
export const listCompanyApplications = (
  _input: ActorInput
): Promise<OjtResult<ApplicationRow[]>> => unwired("application queue");

/** core: applications.getCompanyApplication({ actor, applicationId }) */
export const getCompanyApplication = (_input: {
  actor: Actor;
  applicationId: string;
}): Promise<OjtResult<ApplicationDetail>> => unwired("application");

/** core: applications.readApplicantFile({ actor, applicationId, kind }) */
export const readApplicantFile = (_input: {
  actor: Actor;
  applicationId: string;
  kind: "endorsement" | "resume";
}): Promise<OjtResult<DownloadedFile>> => unwired("applicant file");

/** core: applications.scheduleInterview({ actor, interview }) */
export const scheduleInterview = (_input: {
  actor: Actor;
  applicationId: string;
  location: string;
  mode: "hybrid" | "onsite" | "phone" | "remote" | "video";
  scheduledAt: string;
}): Promise<OjtResult<null>> => unwired("interview");

/** core: applications.sendOffer({ actor, applicationId, responseDeadline }) */
export const sendOffer = (_input: {
  actor: Actor;
  applicationId: string;
  responseDeadline: string;
}): Promise<OjtResult<null>> => unwired("offer");

/** core: applications.rejectCompanyApplication({ actor, applicationId, reason }) */
export const rejectCompanyApplication = (_input: {
  actor: Actor;
  applicationId: string;
  reason: string;
}): Promise<OjtResult<null>> => unwired("application");

/** core: applications.withdrawCompanyOffer({ actor, applicationId, reason }) */
export const withdrawCompanyOffer = (_input: {
  actor: Actor;
  applicationId: string;
  reason: string;
}): Promise<OjtResult<null>> => unwired("offer");

/** core: placements.listCompanyPlacements({ actor }) -> AdviserPlacementRow[] */
export const listCompanyPlacements = (
  _input: ActorInput
): Promise<OjtResult<AdviserPlacementRow[]>> => unwired("placement list");

/** core: placements.savePlacementSupervisor({ actor, placementId, supervisor }) */
export const savePlacementSupervisor = (_input: {
  actor: Actor;
  placementId: string;
  supervisorContact: string;
  supervisorName: string;
}): Promise<OjtResult<null>> => unwired("placement record");

/** core: placements.noteSupervisorEvaluation({ actor, placementId, note }) */
export const noteSupervisorEvaluation = (_input: {
  actor: Actor;
  note: string;
  placementId: string;
}): Promise<OjtResult<null>> => unwired("placement record");

/* ------------------------------------------------------------------ *
 * Company Auditor
 * ------------------------------------------------------------------ */

/** core: verification.listAuditorQueue({ actor, search }) -> ReviewRequestRow[] */
export const listAuditorQueue = (_input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<ReviewRequestRow[]>> => unwired("review queue");

/** core: verification.getReviewRequest({ actor, caseId }) */
export const getReviewRequest = (_input: {
  actor: Actor;
  caseId: string;
}): Promise<OjtResult<ReviewRequestDetail>> => unwired("review request");

/** core: verification.claimReviewRequest({ actor, caseId }) */
export const claimReviewRequest = (_input: {
  actor: Actor;
  caseId: string;
}): Promise<OjtResult<null>> => unwired("review request");

/** core: verification.decideReviewRequest({ actor, caseId, decision, reason }) */
export const decideReviewRequest = (_input: {
  actor: Actor;
  caseId: string;
  decision: "approved" | "rejected" | "returned";
  reason: string;
}): Promise<OjtResult<null>> => unwired("review request");

/** core: verification.declareConflict({ actor, caseId, reason }) */
export const declareConflict = (_input: {
  actor: Actor;
  caseId: string;
  reason: string;
}): Promise<OjtResult<null>> => unwired("review request");

/** core: documents.readEvidenceFile({ actor, caseId, documentId }) */
export const readEvidenceFile = (_input: {
  actor: Actor;
  caseId: string;
  documentId: string;
}): Promise<OjtResult<DownloadedFile>> => unwired("review evidence");
