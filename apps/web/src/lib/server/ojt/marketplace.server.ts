import {
  applyToPosting as coreApplyToPosting,
  getApplication,
  listApplications,
  respondToOffer,
  reviewApplication,
  scheduleInterview as coreScheduleInterview,
  sendOffer as coreSendOffer,
  withdrawApplication,
  withdrawOffer,
} from "@catalyst-v2/core/applications";
import type {
  ApplicationStatus,
  InterviewMode,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  closePosting,
  createPosting,
  getPosting,
  listPostingPrograms,
  listPostings,
  publishPosting,
  reopenPosting,
  updatePosting,
} from "@catalyst-v2/core/internships";
import type { PostingDetail, WorkMode } from "@catalyst-v2/core/internships";
import {
  evaluateRecruitmentGate,
  readRecruitmentClearance,
  recruitmentGateMessage,
} from "@catalyst-v2/core/verification";
import { Result, Schema } from "effect";

import { runOjt } from "./result.server.js";
import type { OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

export { ojtFailureStatus, requireOjt } from "./result.server.js";

const recruitmentGateCodeSchema = Schema.Literals([
  "allowed",
  "company_review_missing",
  "company_review_open",
  "company_review_rejected",
  "company_review_returned",
  "company_suspended",
  "membership_inactive",
  "representative_vacant",
  "evidence_restricted",
  "representative_review_missing",
  "representative_review_open",
  "representative_review_rejected",
  "representative_review_returned",
]);

export interface PostingFields {
  applicationDeadline: string;
  conditions: string | null;
  description: string;
  endsAt: string;
  location: string;
  programId: string;
  slots: number;
  startsAt: string;
  title: string;
  workMode: WorkMode;
}

export const listPrograms = async (input: { actor: Actor }) =>
  await runOjt(listPostingPrograms(input));

export const listOpenPostings = async (input: {
  actor: Actor;
  scope?: "all" | "mine";
  search: string;
}) =>
  await runOjt(
    listPostings({
      actor: input.actor,
      scope: input.scope ?? "mine",
      search: input.search,
      status: "published",
    })
  );

export const getOpenPosting = async (input: {
  actor: Actor;
  postingId: string;
}) => await runOjt(getPosting(input));

export const applyToPosting = async (input: {
  actor: Actor;
  consent: boolean;
  endorsement: UploadedFile;
  postingId: string;
  resume: UploadedFile;
}) => {
  const resume = await runOjt<{ documentId: string }, unknown>(
    storePrivateUpload({
      actor: input.actor,
      file: input.resume,
      ownerType: "student_profile",
      type: "resume",
    })
  );

  if (!resume.ok) {
    return resume;
  }

  const endorsement = await runOjt<{ documentId: string }, unknown>(
    storePrivateUpload({
      actor: input.actor,
      file: input.endorsement,
      ownerType: "student_profile",
      type: "endorsement_letter",
    })
  );

  if (!endorsement.ok) {
    return endorsement;
  }

  return await runOjt(
    coreApplyToPosting({
      actor: input.actor,
      consent: input.consent,
      endorsementDocumentId: endorsement.value.documentId,
      postingId: input.postingId,
      resumeDocumentId: resume.value.documentId,
    })
  );
};

export const listOwnApplications = async (input: {
  actor: Actor;
  search: string;
  status?: ApplicationStatus;
}) => await runOjt(listApplications(input));

export const getOwnApplication = async (input: {
  actor: Actor;
  applicationId: string;
}) => await runOjt(getApplication(input));

export const respondToOwnOffer = async (input: {
  actor: Actor;
  offerId: string;
  response: "accept" | "decline";
}) =>
  await runOjt(respondToOffer(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

export const withdrawOwnApplication = async (input: {
  actor: Actor;
  applicationId: string;
  reason: string;
}) =>
  await runOjt(withdrawApplication(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

export const listOwnPostings = async (input: {
  actor: Actor;
  search: string;
}) => await runOjt(listPostings(input));

export const getOwnPosting: (input: {
  actor: Actor;
  postingId: string;
}) => Promise<OjtResult<PostingDetail>> = async (input) =>
  await runOjt(getPosting(input));

const postingInput = (fields: PostingFields) => ({
  applicationDeadline: fields.applicationDeadline,
  conditions: fields.conditions,
  description: fields.description,
  endsAt: fields.endsAt,
  location: fields.location,
  programId: fields.programId,
  slots: fields.slots,
  startsAt: fields.startsAt,
  title: fields.title,
  workMode: fields.workMode,
});

export const saveOwnPosting = async (input: {
  actor: Actor;
  fields: PostingFields;
  postingId: string | null;
}) => {
  const payload = postingInput(input.fields);

  if (input.postingId === null) {
    const created: OjtResult<{ id: string }> = await runOjt(
      createPosting({ actor: input.actor, input: payload })
    );

    return created.ok
      ? { ok: true, value: { postingId: created.value.id } }
      : created;
  }

  const updated: OjtResult<{ id: string }> = await runOjt(
    updatePosting({
      actor: input.actor,
      input: payload,
      postingId: input.postingId,
    })
  );

  return updated.ok
    ? { ok: true, value: { postingId: updated.value.id } }
    : updated;
};

export const publishOwnPosting = async (input: {
  actor: Actor;
  postingId: string;
}) => await runOjt(publishPosting(input));

export const readPublishBlock = async (input: {
  actor: Actor;
  companyId: string;
}) =>
  await runOjt(
    readRecruitmentClearance({
      companyId: input.companyId,
      userId: input.actor.userId,
    })
  ).then((result) => {
    if (!result.ok) {
      return result;
    }

    const gate = evaluateRecruitmentGate(result.value);

    const code = Schema.decodeUnknownResult(recruitmentGateCodeSchema)(
      gate.code
    );

    return {
      ok: true,
      value: gate.allowed
        ? null
        : recruitmentGateMessage(
            Result.isSuccess(code) ? code.success : "company_review_missing"
          ),
    };
  });

export const closeOwnPosting = async (input: {
  actor: Actor;
  postingId: string;
  reason: string;
}) => await runOjt(closePosting(input));

export const reopenOwnPosting = async (input: {
  actor: Actor;
  postingId: string;
}) => await runOjt(reopenPosting(input));

export const listCompanyApplications = async (input: {
  actor: Actor;
  search: string;
  status?: ApplicationStatus;
}) => await runOjt(listApplications(input));

export const getCompanyApplication = async (input: {
  actor: Actor;
  applicationId: string;
}) => await runOjt(getApplication(input));

export const reviewCompanyApplication = async (input: {
  actor: Actor;
  applicationId: string;
  note: string | null;
  status: ApplicationStatus;
}) => await runOjt(reviewApplication(input));

export const scheduleInterview = async (input: {
  actor: Actor;
  applicationId: string;
  mode: InterviewMode;
  notes: string | null;
  scheduledAt: string;
}) => await runOjt(coreScheduleInterview(input));

export const sendOffer = async (input: {
  actor: Actor;
  applicationId: string;
  responseDeadline: string;
}) =>
  await runOjt(coreSendOffer(input)).then((result) =>
    result.ok
      ? {
          ok: true,
          value: {
            applicationId: result.value.application.applicationId,
            offerId: result.value.offer.id,
          },
        }
      : result
  );

export const withdrawCompanyOffer = async (input: {
  actor: Actor;
  offerId: string;
  reason: string;
}) =>
  await runOjt(withdrawOffer(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

export type { PostingDetail } from "@catalyst-v2/core/internships";
