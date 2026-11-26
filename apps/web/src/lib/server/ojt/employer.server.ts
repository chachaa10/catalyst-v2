import type { Actor } from "@catalyst-v2/core/identity";

import type {
  AdviserPlacementRow,
  ApplicationDetail,
  ApplicationRow,
  CompanyView,
  PostingDetail,
  PostingRow,
} from "#lib/ojt/views.js";

import { unwired } from "./result.server.js";
import type {
  ActorInput,
  OjtResult,
  DownloadedFile,
  UploadedFile,
} from "./result.server.js";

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
