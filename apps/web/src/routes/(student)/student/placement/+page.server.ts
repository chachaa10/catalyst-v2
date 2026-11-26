import type { Actor } from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";

import { checkFolderInput } from "#lib/ojt/clearance.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  getOwnClearance,
  getOwnPlacement,
  listOwnApplications,
  listSectionTemplates,
  ojtFailureStatus,
  submitClearance,
} from "#lib/server/ojt/gateway.server.js";
import type { UploadedFile } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

const receiptNotice =
  "The folder is with your OJT Adviser. Do not start OJT yet. The adviser must clear the folder first.";

const acceptedOfferFor = async (actor: Actor) => {
  const applications = await listOwnApplications({
    actor,
    search: "",
    status: "accepted",
  });
  return applications.ok ? applications.value[0] : undefined;
};

type FolderFiles =
  | {
      files: {
        companyAcceptance: UploadedFile;
        memorandum: UploadedFile;
        statementOfCoResponsibility: UploadedFile;
      };
      ok: true;
    }
  | { fieldErrors: Record<string, string>; ok: false };

const readFolderFiles = async (body: FormData): Promise<FolderFiles> => {
  const acceptance = await readPdfFrom(body, "companyAcceptance");
  const memorandum = await readPdfFrom(body, "memorandum");
  const statement = await readPdfFrom(body, "statementOfCoResponsibility");

  if (acceptance.ok && memorandum.ok && statement.ok) {
    return {
      files: {
        companyAcceptance: acceptance.file,
        memorandum: memorandum.file,
        statementOfCoResponsibility: statement.file,
      },
      ok: true,
    };
  }

  return {
    fieldErrors: {
      ...(acceptance.ok ? {} : { companyAcceptance: acceptance.message }),
      ...(memorandum.ok ? {} : { memorandum: memorandum.message }),
      ...(statement.ok
        ? {}
        : { statementOfCoResponsibility: statement.message }),
    },
    ok: false,
  };
};

/** STU-WF-003. The adviser alone clears the student to start. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [clearance, placement, applications, templates] = await Promise.all([
    getOwnClearance({ actor }),
    getOwnPlacement({ actor }),
    listOwnApplications({ actor, search: "", status: "accepted" }),
    listSectionTemplates({ actor }),
  ]);

  const first = applications.ok ? applications.value[0] : undefined;
  const acceptedOffer = first
    ? {
        applicationId: first.applicationId,
        companyName: first.companyName,
        postingTitle: first.postingTitle,
      }
    : null;

  return { acceptedOffer, clearance, placement, templates };
}) satisfies PageServerLoad;

export const actions = {
  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");

    // A repeat send returns the receipt that the adviser already holds.
    const current = await getOwnClearance({ actor });
    if (current.ok && current.value?.state === "needs_review") {
      const latest = current.value.submissions.at(-1);
      if (latest?.decision === "in_review") {
        return { notice: receiptNotice };
      }
    }

    const body = await request.formData();
    const acceptedOffer = await acceptedOfferFor(actor);
    const check = checkFolderInput(
      {
        companyAcceptance: body.get("companyAcceptance"),
        memorandum: body.get("memorandum"),
        outsideCompanyAddress: body.get("outsideCompanyAddress"),
        outsideCompanyName: body.get("outsideCompanyName"),
        route: body.get("route"),
        statementOfCoResponsibility: body.get("statementOfCoResponsibility"),
      },
      { hasAcceptedOffer: acceptedOffer !== undefined }
    );

    if (!check.ok || check.files === null) {
      return fail(400, {
        fieldErrors: check.fieldErrors,
        message: "Check the marked fields. Your other entries stay.",
        values: check.values,
      });
    }

    const uploads = await readFolderFiles(body);
    if (!uploads.ok) {
      return fail(400, {
        fieldErrors: uploads.fieldErrors,
        message: "Check the marked fields. Your other entries stay.",
        values: check.values,
      });
    }

    const portal = check.values.route === "portal";
    const result = await submitClearance({
      actor,
      applicationId: portal ? (acceptedOffer?.applicationId ?? null) : null,
      companyAcceptance: uploads.files.companyAcceptance,
      memorandum: uploads.files.memorandum,
      outsideCompanyAddress: portal ? null : check.values.outsideCompanyAddress,
      outsideCompanyName: portal ? null : check.values.outsideCompanyName,
      statementOfCoResponsibility: uploads.files.statementOfCoResponsibility,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        fieldErrors: {},
        message: result.failure.message,
        values: check.values,
      });
    }

    return { notice: receiptNotice };
  },
} satisfies Actions;
