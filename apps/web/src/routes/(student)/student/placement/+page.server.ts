import type { Actor } from "@catalyst-v2/core/identity";
import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
import { fill } from "#lib/feedback/register.ts";
import {
  checkFolderInput,
  folderFileProblem,
  folderSlotKinds,
  folderSlotMarkers,
} from "#lib/ojt/clearance.js";
import type { FolderSlotKey } from "#lib/ojt/clearance.js";
import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  deleteOwnFolderDraft,
  getOwnClearance,
  getOwnFolderDraft,
  getOwnPlacement,
  listOwnApplications,
  listSectionTemplates,
  ojtFailureStatus,
  saveOwnFolderDraft,
  submitClearance,
} from "#lib/server/ojt/gateway.server.js";
import type { FolderSlotInput } from "#lib/server/ojt/gateway.server.js";
import type { UploadedFile } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import { studentFeedback } from "../feedback.js";
import type { Actions, PageServerLoad } from "./$types";

const receiptNotice = withoutBracketHint(studentFeedback.sendFolder.success);

const folderTextSchema = z.object({
  outsideCompanyAddress: z.string().trim().max(200),
  outsideCompanyName: z.string().trim().max(200),
  route: z.enum(["portal", "outside", ""]),
});

const acceptedOfferFor = async (actor: Actor) => {
  const applications = await listOwnApplications({
    actor,
    search: "",
    status: "accepted",
  });
  return applications.ok ? applications.value[0] : undefined;
};

/** The saved draft files, by slot. The ids never come from the browser. */
type HeldDraft = Partial<Record<FolderSlotKey, string>>;

const heldDraftOf = async (actor: Actor): Promise<HeldDraft> => {
  const result = await getOwnFolderDraft({ actor });
  if (!result.ok || result.value.draft === null) {
    return {};
  }
  const held: HeldDraft = {};
  for (const file of result.value.draft.files) {
    const slot = folderSlotMarkers.find(
      (row) => folderSlotKinds[row.field] === file.kind
    );
    if (slot) {
      held[slot.field] = file.documentId;
    }
  }
  return held;
};

/**
 * The slots that the form marks as kept, but only when the saved draft holds
 * a file for them. A marker without a held file needs a new file.
 */
const keptSlots = (body: FormData, held: HeldDraft): FolderSlotKey[] =>
  folderSlotMarkers
    .filter(
      (row) => body.get(row.marker) === "draft" && held[row.field] !== undefined
    )
    .map((row) => row.field);

/** The new files that the form posts. A slot with no file stays null. */
const postedFiles = async (
  body: FormData
): Promise<
  | { ok: true; files: Partial<Record<FolderSlotKey, UploadedFile>> }
  | { fieldErrors: Record<string, string>; ok: false }
> => {
  const posted = folderSlotMarkers.flatMap((row) => {
    const value = body.get(row.field);
    if (!(value instanceof File) || value.size === 0) {
      return [];
    }
    const problem = folderFileProblem(value, row.field);
    return [{ field: row.field, problem }];
  });
  const broken = posted.filter((row) => row.problem !== null);
  if (broken.length > 0) {
    const fieldErrors: Record<string, string> = {};
    for (const row of broken) {
      fieldErrors[row.field] = row.problem ?? "Choose a PDF file.";
    }
    return { fieldErrors, ok: false };
  }

  const reads = await Promise.all(
    posted.map(async (row) => ({
      field: row.field,
      read: await readPdfFrom(body, row.field),
    }))
  );
  const files: Partial<Record<FolderSlotKey, UploadedFile>> = {};
  const fieldErrors: Record<string, string> = {};
  for (const row of reads) {
    if (row.read.ok) {
      files[row.field] = row.read.file;
    } else {
      fieldErrors[row.field] = row.read.message;
    }
  }
  return Object.keys(fieldErrors).length > 0
    ? { fieldErrors, ok: false }
    : { files, ok: true };
};

/** One folder slot for the send: the new file, the kept file, or nothing. */
interface SendFiles {
  companyAcceptance: FolderSlotInput;
  memorandum: FolderSlotInput;
  statementOfCoResponsibility: FolderSlotInput;
}

const sendFilesOf = (
  files: Partial<Record<FolderSlotKey, UploadedFile>>,
  kept: readonly FolderSlotKey[],
  held: HeldDraft
): SendFiles | null => {
  const slot = (key: FolderSlotKey): FolderSlotInput | null => {
    const file = files[key];
    if (file) {
      return file;
    }
    const documentId = held[key];
    if (kept.includes(key) && documentId) {
      return { documentId };
    }
    return null;
  };
  const companyAcceptance = slot("companyAcceptance");
  const memorandum = slot("memorandum");
  const statementOfCoResponsibility = slot("statementOfCoResponsibility");
  if (!companyAcceptance || !memorandum || !statementOfCoResponsibility) {
    return null;
  }
  return { companyAcceptance, memorandum, statementOfCoResponsibility };
};

/** STU-WF-003. The adviser alone clears the student to start. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [clearance, draft, placement, applications, templates] =
    await Promise.all([
      getOwnClearance({ actor }),
      getOwnFolderDraft({ actor }),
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

  return {
    acceptedOffer,
    clearance,
    draft,
    placement,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    templates,
  };
}) satisfies PageServerLoad;

export const actions = {
  /**
   * Save the partial work on the student account. The screen shows "Draft
   * saved" only after this action answers. The draft is not a submission.
   */
  saveDraft: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    // The current status decides whether the draft may change at all.
    const held = await getOwnFolderDraft({ actor });
    if (!held.ok) {
      return fail(ojtFailureStatus(held.failure), {
        draftError: held.failure.message,
      });
    }
    if (!held.value.open) {
      return fail(409, {
        draftError:
          "The adviser holds this folder, so the draft stays closed. You can change the folder after the adviser returns it.",
      });
    }

    const savedDraft = await heldDraftOf(actor);
    const kept = keptSlots(body, savedDraft);
    const uploads = await postedFiles(body);
    if (!uploads.ok) {
      return fail(400, { draftFieldErrors: uploads.fieldErrors });
    }

    const values = {
      outsideCompanyAddress: String(body.get("outsideCompanyAddress") ?? ""),
      outsideCompanyName: String(body.get("outsideCompanyName") ?? ""),
      route: String(body.get("route") ?? ""),
    };
    const parsed = folderTextSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        draftError: withoutBracketHint(
          fill(studentFeedback.saveFolderDraft.failure, {
            reason:
              parsed.error.issues[0]?.message ?? "Check the folder fields.",
          })
        ),
        draftFieldErrors: z.flattenError(parsed.error).fieldErrors,
        values,
      });
    }
    const saved = await saveOwnFolderDraft({
      actor,
      companyAcceptance:
        uploads.files.companyAcceptance ??
        (kept.includes("companyAcceptance") &&
        savedDraft.companyAcceptance !== undefined
          ? { documentId: savedDraft.companyAcceptance }
          : null),
      memorandum:
        uploads.files.memorandum ??
        (kept.includes("memorandum") && savedDraft.memorandum !== undefined
          ? { documentId: savedDraft.memorandum }
          : null),
      outsideCompanyAddress: values.outsideCompanyAddress,
      outsideCompanyName: values.outsideCompanyName,
      route: values.route,
      statementOfCoResponsibility:
        uploads.files.statementOfCoResponsibility ??
        (kept.includes("statementOfCoResponsibility") &&
        savedDraft.statementOfCoResponsibility !== undefined
          ? { documentId: savedDraft.statementOfCoResponsibility }
          : null),
    });

    if (!saved.ok) {
      return fail(ojtFailureStatus(saved.failure), {
        draftError: withoutBracketHint(
          fill(studentFeedback.saveFolderDraft.failure, {
            reason: saved.failure.message,
          })
        ),
        values,
      });
    }

    return {
      notice: withoutBracketHint(studentFeedback.saveFolderDraft.success),
      values,
      draftSaved: saved.value,
    };
  },

  /** Remove the own draft. It holds no file and no field after this action. */
  removeDraft: async ({ locals }) => {
    const actor = await actorForRequest(locals.session, "student");
    const removed = await deleteOwnFolderDraft({ actor });
    return removed.ok
      ? { draftRemoved: true, notice: "The saved draft was removed." }
      : fail(ojtFailureStatus(removed.failure), {
          draftError: withoutBracketHint(
            fill(studentFeedback.saveFolderDraft.failure, {
              reason: removed.failure.message,
            })
          ),
        });
  },

  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");

    // A repeat send returns the receipt that the adviser already holds.
    const current = await getOwnClearance({ actor });
    if (current.ok && current.value?.state === "needs_review") {
      const latest = current.value.submissions.at(-1);
      if (latest?.decision === "in_review") {
        return { notice: receiptNotice, unchanged: true };
      }
    }

    const body = await request.formData();
    const held = await heldDraftOf(actor);
    const kept = keptSlots(body, held);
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
      { hasAcceptedOffer: acceptedOffer !== undefined, kept }
    );

    if (!check.ok) {
      return fail(400, {
        fieldErrors: check.fieldErrors,
        message: "Check the marked fields. Your other entries stay.",
        values: check.values,
      });
    }

    const uploads = await postedFiles(body);
    if (!uploads.ok) {
      return fail(400, {
        fieldErrors: uploads.fieldErrors,
        message: "Check the marked fields. Your other entries stay.",
        values: check.values,
      });
    }

    const files = sendFilesOf(uploads.files, kept, held);
    if (files === null) {
      return fail(400, {
        fieldErrors: {},
        message: "Choose the three folder files and send them again.",
        values: check.values,
      });
    }

    const portal = check.values.route === "portal";
    const result = await submitClearance({
      actor,
      applicationId: portal ? (acceptedOffer?.applicationId ?? null) : null,
      companyAcceptance: files.companyAcceptance,
      memorandum: files.memorandum,
      outsideCompanyAddress: portal ? null : check.values.outsideCompanyAddress,
      outsideCompanyName: portal ? null : check.values.outsideCompanyName,
      statementOfCoResponsibility: files.statementOfCoResponsibility,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        fieldErrors: {},
        message: withoutBracketHint(
          fill(studentFeedback.sendFolder.failure, {
            reason: result.failure.message,
          })
        ),
        values: check.values,
      });
    }

    // The folder is with the adviser, so the private draft has no further use.
    await deleteOwnFolderDraft({ actor });

    return { notice: receiptNotice };
  },
} satisfies Actions;
