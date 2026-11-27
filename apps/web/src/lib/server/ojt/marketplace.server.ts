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
  ApplicationDetail,
  ApplicationRow,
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
import type {
  PostingDetail,
  PostingInput,
  PostingRow,
  ProgramOption,
  WorkMode,
} from "@catalyst-v2/core/internships";
import {
  evaluateRecruitmentGate,
  readRecruitmentClearance,
  recruitmentGateMessage,
} from "@catalyst-v2/core/verification";

import { runOjt } from "./result.server.js";
import type { OjtResult, UploadedFile } from "./result.server.js";
import { storePrivateUpload } from "./store-upload.server.js";

export { ojtFailureStatus, requireOjt } from "./result.server.js";

/**
 * The marketplace adapter for the Student and Employer posting and application
 * screens. It calls the existing public facades only:
 * `@catalyst-v2/internships`, `@catalyst-v2/applications`, and
 * `@catalyst-v2/academics` for the program list.
 *
 * The operation names and the screen shape follow the old gateway. The values
 * are the core DTOs, so a screen never sees a translated copy of a record.
 *
 * ## File transport
 *
 * The resume and the endorsement letter need a private upload and an audited
 * scoped read. The parent owns that transport. `applyToPosting` fails closed
 * until the upload helper exists, and this module never builds a file URL.
 */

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

/* ------------------------------------------------------------------ *
 * Programs
 * ------------------------------------------------------------------ */

/**
 * The programs that the posting form offers.
 * The read uses the `posting:create` grant that an employer already holds. It
 * returns the code, the name, and the id only, with no hours target.
 */
export const listPrograms = (input: {
  actor: Actor;
}): Promise<OjtResult<ProgramOption[]>> => runOjt(listPostingPrograms(input));

/* ------------------------------------------------------------------ *
 * Student
 * ------------------------------------------------------------------ */

/** The published postings of the own program and the active term. */
export const listOpenPostings = (input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<PostingRow[]>> =>
  runOjt(
    listPostings({
      actor: input.actor,
      search: input.search,
      status: "published",
    })
  );

export const getOpenPosting = (input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<PostingDetail>> => runOjt(getPosting(input));

/**
 * The student applies with a resume and an endorsement letter.
 * Each file is checked against the stored bytes, stored privately, and recorded
 * as a document before the application names it. A failed check writes nothing.
 */
export const applyToPosting = async (input: {
  actor: Actor;
  consent: boolean;
  endorsement: UploadedFile;
  postingId: string;
  resume: UploadedFile;
}): Promise<OjtResult<ApplicationRow>> => {
  const resume = await runOjt(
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
  const endorsement = await runOjt(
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
  return runOjt(
    coreApplyToPosting({
      actor: input.actor,
      consent: input.consent,
      endorsementDocumentId: endorsement.value.documentId,
      postingId: input.postingId,
      resumeDocumentId: resume.value.documentId,
    })
  );
};

export const listOwnApplications = (input: {
  actor: Actor;
  search: string;
  status?: ApplicationStatus;
}): Promise<OjtResult<ApplicationRow[]>> => runOjt(listApplications(input));

export const getOwnApplication = (input: {
  actor: Actor;
  applicationId: string;
}): Promise<OjtResult<ApplicationDetail>> => runOjt(getApplication(input));

/** The student answers one open offer. The core needs the offer id. */
export const respondToOwnOffer = (input: {
  actor: Actor;
  offerId: string;
  response: "accept" | "decline";
}): Promise<OjtResult<null>> =>
  runOjt(respondToOffer(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

export const withdrawOwnApplication = (input: {
  actor: Actor;
  applicationId: string;
  reason: string;
}): Promise<OjtResult<null>> =>
  runOjt(withdrawApplication(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

/* ------------------------------------------------------------------ *
 * Employer
 * ------------------------------------------------------------------ */

export const listOwnPostings = (input: {
  actor: Actor;
  search: string;
}): Promise<OjtResult<PostingRow[]>> => runOjt(listPostings(input));

export const getOwnPosting = (input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<PostingDetail>> => runOjt(getPosting(input));

const postingInput = (fields: PostingFields): PostingInput => ({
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

/** A new posting is a draft. It publishes only after the recruitment checks. */
export const saveOwnPosting = (input: {
  actor: Actor;
  fields: PostingFields;
  postingId: string | null;
}): Promise<OjtResult<{ postingId: string }>> => {
  const payload = postingInput(input.fields);

  if (input.postingId === null) {
    return runOjt(createPosting({ actor: input.actor, input: payload })).then(
      (result) =>
        result.ok ? { ok: true, value: { postingId: result.value.id } } : result
    );
  }

  return runOjt(
    updatePosting({
      actor: input.actor,
      input: payload,
      postingId: input.postingId,
    })
  ).then((result) =>
    result.ok ? { ok: true, value: { postingId: result.value.id } } : result
  );
};

export const publishOwnPosting = (input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<PostingDetail>> => runOjt(publishPosting(input));

/**
 * The exact recruitment block for an own company, or null when both checks
 * pass. The screen reuses the gate words, so it never invents a second copy.
 */
export const readPublishBlock = (input: {
  actor: Actor;
  companyId: string;
}): Promise<OjtResult<string | null>> =>
  runOjt(
    readRecruitmentClearance({
      companyId: input.companyId,
      userId: input.actor.userId,
    })
  ).then((result) => {
    if (!result.ok) {
      return result;
    }
    const gate = evaluateRecruitmentGate(result.value);
    return {
      ok: true,
      value: gate.allowed ? null : recruitmentGateMessage(gate.code),
    };
  });

export const closeOwnPosting = (input: {
  actor: Actor;
  postingId: string;
  reason: string;
}): Promise<OjtResult<PostingDetail>> => runOjt(closePosting(input));

export const reopenOwnPosting = (input: {
  actor: Actor;
  postingId: string;
}): Promise<OjtResult<PostingDetail>> => runOjt(reopenPosting(input));

export const listCompanyApplications = (input: {
  actor: Actor;
  search: string;
  status?: ApplicationStatus;
}): Promise<OjtResult<ApplicationRow[]>> => runOjt(listApplications(input));

export const getCompanyApplication = (input: {
  actor: Actor;
  applicationId: string;
}): Promise<OjtResult<ApplicationDetail>> => runOjt(getApplication(input));

/** The employer moves an application through the review states. */
export const reviewCompanyApplication = (input: {
  actor: Actor;
  applicationId: string;
  note: string | null;
  status: ApplicationStatus;
}): Promise<OjtResult<ApplicationDetail>> => runOjt(reviewApplication(input));

export const scheduleInterview = (input: {
  actor: Actor;
  applicationId: string;
  mode: InterviewMode;
  notes: string | null;
  scheduledAt: string;
}): Promise<OjtResult<ApplicationDetail>> =>
  runOjt(coreScheduleInterview(input));

export const sendOffer = (input: {
  actor: Actor;
  applicationId: string;
  responseDeadline: string;
}): Promise<OjtResult<{ applicationId: string; offerId: string }>> =>
  runOjt(coreSendOffer(input)).then((result) =>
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

/** A withdrawn offer returns the application to the shortlist. */
export const withdrawCompanyOffer = (input: {
  actor: Actor;
  offerId: string;
  reason: string;
}): Promise<OjtResult<null>> =>
  runOjt(withdrawOffer(input)).then((result) =>
    result.ok ? { ok: true, value: null } : result
  );

export type { ApplicationDetail, ApplicationRow, PostingDetail, PostingRow };
