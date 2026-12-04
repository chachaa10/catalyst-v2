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
import type {
  OjtFailure,
  UploadedFile,
} from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";
import { studentFeedback } from "@/routes/(student)/student/feedback.js";

import type { Actions, PageServerLoad } from "./$types";

const receiptNotice = withoutBracketHint(studentFeedback.sendFolder.success);

const ojtFailureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const fallbackFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} satisfies OjtFailure;

const stringField = (form: FormData, name: string) => {
  const parsed = z.string().safeParse(form.get(name));

  return parsed.success ? parsed.data : "";
};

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

type HeldDraft = Partial<Record<FolderSlotKey, string>>;

const keptFileOf = (
  key: FolderSlotKey,
  files: Partial<Record<FolderSlotKey, UploadedFile>>,
  kept: readonly FolderSlotKey[],
  held: HeldDraft
) => {
  const file = files[key];

  if (file) {
    return file;
  }

  const documentId = held[key];

  if (
    kept.includes(key) &&
    documentId !== null &&
    documentId !== undefined &&
    documentId !== ""
  ) {
    return { documentId };
  }

  return null;
};

const heldDraftOf = async (actor: Actor) => {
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

const keptSlots = (body: FormData, held: HeldDraft) =>
  folderSlotMarkers
    .filter(
      (row) => body.get(row.marker) === "draft" && held[row.field] !== undefined
    )
    .map((row) => row.field);

type PostedFiles =
  | { readonly fieldErrors: Record<string, string>; readonly ok: false }
  | {
      readonly files: Partial<Record<FolderSlotKey, UploadedFile>>;
      readonly ok: true;
    };

const postedFiles: (body: FormData) => Promise<PostedFiles> = async (body) => {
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
    if ("file" in row.read) {
      files[row.field] = row.read.file;
    } else {
      fieldErrors[row.field] = row.read.message;
    }
  }

  return Object.keys(fieldErrors).length > 0
    ? { fieldErrors, ok: false }
    : { files, ok: true };
};

const sendFilesOf = (
  files: Partial<Record<FolderSlotKey, UploadedFile>>,
  kept: readonly FolderSlotKey[],
  held: HeldDraft
) => {
  const companyAcceptance = keptFileOf("companyAcceptance", files, kept, held);

  const memorandum = keptFileOf("memorandum", files, kept, held);

  const statementOfCoResponsibility = keptFileOf(
    "statementOfCoResponsibility",
    files,
    kept,
    held
  );

  if (!companyAcceptance || !memorandum || !statementOfCoResponsibility) {
    return null;
  }

  return { companyAcceptance, memorandum, statementOfCoResponsibility };
};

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
  saveDraft: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");
    const body = await request.formData();

    const held = await getOwnFolderDraft({ actor });

    if ("failure" in held) {
      const parsedFailure = ojtFailureSchema.safeParse(held.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), { draftError: failure.message });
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

    if (!("files" in uploads)) {
      return fail(400, { draftFieldErrors: uploads.fieldErrors });
    }

    const values = {
      outsideCompanyAddress: stringField(body, "outsideCompanyAddress"),
      outsideCompanyName: stringField(body, "outsideCompanyName"),
      route: stringField(body, "route"),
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
      companyAcceptance: keptFileOf(
        "companyAcceptance",
        uploads.files,
        kept,
        savedDraft
      ),
      memorandum: keptFileOf("memorandum", uploads.files, kept, savedDraft),
      outsideCompanyAddress: values.outsideCompanyAddress,
      outsideCompanyName: values.outsideCompanyName,
      route: values.route,
      statementOfCoResponsibility: keptFileOf(
        "statementOfCoResponsibility",
        uploads.files,
        kept,
        savedDraft
      ),
    });

    if ("failure" in saved) {
      const parsedFailure = ojtFailureSchema.safeParse(saved.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        draftError: withoutBracketHint(
          fill(studentFeedback.saveFolderDraft.failure, {
            reason: failure.message,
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

  removeDraft: async ({ locals }) => {
    const actor = await actorForRequest(locals.session, "student");
    const removed = await deleteOwnFolderDraft({ actor });

    if ("failure" in removed) {
      const parsedFailure = ojtFailureSchema.safeParse(removed.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        draftError: withoutBracketHint(
          fill(studentFeedback.saveFolderDraft.failure, {
            reason: failure.message,
          })
        ),
      });
    }

    return { draftRemoved: true, notice: "The saved draft was removed." };
  },

  submit: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "student");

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

    if (!("files" in uploads)) {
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

    if ("failure" in result) {
      const parsedFailure = ojtFailureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        fieldErrors: {},
        message: withoutBracketHint(
          fill(studentFeedback.sendFolder.failure, {
            reason: failure.message,
          })
        ),
        values: check.values,
      });
    }

    await deleteOwnFolderDraft({ actor });

    return { notice: receiptNotice };
  },
} satisfies Actions;
