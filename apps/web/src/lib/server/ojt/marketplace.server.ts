import { listPrograms as listAcademicPrograms } from "@catalyst-v2/core/academics";
import type { ProgramRow } from "@catalyst-v2/core/academics";
import {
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
  listPostings,
  publishPosting,
  reopenPosting,
  updatePosting,
} from "@catalyst-v2/core/internships";
import type {
  PostingDetail,
  PostingInput,
  PostingRow,
  WorkMode,
} from "@catalyst-v2/core/internships";

import { runOjt } from "./gateway.server.js";
import type { OjtResult } from "./gateway.server.js";

/**
 * The shared result helpers.
 *
 * `runOjt` and these two helpers belong in `result.server.ts`. Until the parent
 * publishes that file, this module re-exports them from the old gateway. Switch
 * the three imports to `./result.server.js` when it lands.
 */
export { ojtFailureStatus, requireOjt } from "./gateway.server.js";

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

/** A write that needs the private file transport. It never fakes a record. */
const unavailable = <T>(message: string): Promise<OjtResult<T>> =>
  Promise.resolve({ failure: { code: "UNAVAILABLE", message }, ok: false });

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
 * The core denies the read for an employer today. The screen shows the reason
 * and keeps the form closed, so it never invents a program id.
 */
export const listPrograms = (input: {
  actor: Actor;
}): Promise<OjtResult<ProgramRow[]>> => runOjt(listAcademicPrograms(input));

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
 * The student applies with the resume and endorsement that the private upload
 * already stored. It fails closed until the parent ships that upload helper.
 */
export const applyToPosting = (_input: {
  actor: Actor;
  consent: boolean;
  endorsementDocumentId: string;
  postingId: string;
  resumeDocumentId: string;
}): Promise<OjtResult<ApplicationRow>> =>
  unavailable(
    "The private upload for the resume and the endorsement letter is not live yet. Nothing was sent."
  );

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
