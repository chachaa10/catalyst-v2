import type { Actor } from "@catalyst-v2/core/identity";

import type {
  AnnouncementView,
  ApplicationDetail,
  ApplicationRow,
  ClearanceView,
  HoursProgress,
  JournalEntry,
  NarrativeRow,
  PlacementSummary,
  PostingDetail,
  PostingRow,
  RecordsView,
  TemplateView,
  WarWeekDetail,
  WarWeekRow,
} from "#lib/ojt/views.js";

import { unwired } from "./result.server.js";
import type {
  ActorInput,
  OjtResult,
  DownloadedFile,
  UploadedFile,
} from "./result.server.js";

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
