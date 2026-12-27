import { resolve } from "$app/paths";
import { listApplications } from "@catalyst-v2/core/applications";
import {
  archivePosting,
  archivePostingSchema,
  closePosting,
  closePostingSchema,
  correctPublishedPosting,
  deletePostingDraft,
  duplicatePosting,
  listPublicationOptions,
  publicationDraftSchema,
  savePublicationDraft,
  schedulePostingPublication,
  getPosting,
  listPostingPrograms,
  postingIntakeTargetSchema,
  postingTakedownCategories,
  postingTakedownCategoryLabels,
  postingTakedownStatusLabels,
  postingTakedownStatuses,
  publishPosting,
  reopenPosting,
  requestPostingRepublishReview,
  updatePosting,
} from "@catalyst-v2/core/internships";
import { error, fail, redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import { postingFormChanges } from "#lib/features/company/postings/presentation.ts";
import { loadRoleHome } from "#lib/features/role-home/role-home.server.ts";
import { textOf } from "#lib/server/admin-load.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setPostingFlash, takePostingFlash } from "#lib/server/flash.server.ts";
import {
  parsePostingForm,
  parsePublicationForm,
  postingDraftSeed,
  postingFormValues,
} from "#lib/server/postings.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failureResult = (cause: unknown) => {
  const failure = diagnose(cause);

  if (failure.status === 500 || failure.status === undefined) {
    console.error(cause);
  }

  return fail(failure.status ?? 500, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    ok: false,
  });
};

export const load = (async ({ cookies, locals, params }) => {
  const { actor, account } = await loadRoleHome(
    locals.session,
    "company_representative"
  );

  const postingResult = await runServerEffect(
    getPosting({ actor, postingId: params.posting })
  );

  if (!postingResult.ok) {
    const failure = diagnose(postingResult.error);

    error(failure.status ?? 500, failure.message);
  }

  const programsResult = await runServerEffect(listPostingPrograms({ actor }));

  if (!programsResult.ok) {
    const failure = diagnose(programsResult.error);

    error(failure.status ?? 500, failure.message);
  }

  const options = await runServerEffect(listPublicationOptions(actor));

  if (!options.ok) {
    const failure = diagnose(options.error);
    error(failure.status ?? 500, failure.message);
  }

  const applicationsResult =
    postingResult.value.status === "closed"
      ? await runServerEffect(
          listApplications({
            actor,
            postingId: params.posting,
            search: "",
          })
        )
      : null;

  if (applicationsResult !== null && !applicationsResult.ok) {
    const failure = diagnose(applicationsResult.error);
    error(failure.status ?? 500, failure.message);
  }

  const remainingApplications =
    applicationsResult !== null && applicationsResult.ok
      ? applicationsResult.value.filter(
          (item) =>
            !["rejected", "withdrawn", "offer_accepted", "closed"].includes(
              item.outcome
            )
        ).length
      : null;

  return {
    account,
    flash: takePostingFlash(cookies),
    remainingApplications,
    checkedAt: Date.now(),
    deadlineElapsed:
      postingResult.value.intakeCutoff !== undefined &&
      Date.parse(postingResult.value.intakeCutoff) <= Date.now(),
    publicationOptions: options.value,
    categories: postingTakedownCategories.map((value) => ({
      label: postingTakedownCategoryLabels[value],
      value,
    })),
    posting: postingResult.value,
    programs: programsResult.value,
    statuses: postingTakedownStatuses.map((value) => ({
      label: postingTakedownStatusLabels[value],
      value,
    })),
    values: postingFormValues(postingResult.value),
  };
}) satisfies PageServerLoad;

const postingPath = (posting: string) =>
  resolve(
    "/(company-representative)/company-representative/postings/[posting]",
    { posting }
  );

export const actions = {
  saveDraft: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const result = await runServerEffect(
      Schema.decodeUnknownEffect(publicationDraftSchema)(
        parsePublicationForm(body)
      ).pipe(
        Effect.flatMap((draft) =>
          savePublicationDraft({ actor, draft, postingId: params.posting })
        )
      )
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    return {
      draftSaved: true,
      ok: true,
      preview: textOf(body, "view") === "preview",
    };
  },
  correct: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const before = await runServerEffect(
      getPosting({ actor, postingId: params.posting })
    );

    if (!before.ok) {
      return failureResult(before.error);
    }

    const result = await runServerEffect(
      Schema.decodeEffect(publicationDraftSchema)({
        ...postingDraftSeed(before.value.title),
        deadline: textOf(body, "deadline"),
        description: textOf(body, "description"),
      }).pipe(
        Effect.flatMap(({ deadline, description }) =>
          correctPublishedPosting({
            actor,
            deadline,
            description,
            postingId: params.posting,
          })
        )
      )
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    return {
      changes: postingFormChanges(before.value, result.value),
      message: `The description and deadline for ${result.value.title} are up to date.`,
      ok: true,
    };
  },
  schedule: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const result = await runServerEffect(
      schedulePostingPublication({
        actor,
        postingId: params.posting,
        scheduledFor: textOf(body, "scheduledFor"),
      })
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    return {
      inline: `Scheduled publication for ${result.value.title}.`,
      ok: true,
    };
  },
  cancelSchedule: async ({ locals, params }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const result = await runServerEffect(
      schedulePostingPublication({
        actor,
        postingId: params.posting,
        scheduledFor: null,
      })
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    return {
      inline: `Cancelled scheduled publication for ${result.value.title}. The posting is a private draft.`,
      ok: true,
    };
  },
  duplicate: async ({ cookies, locals, params }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const result = await runServerEffect(
      duplicatePosting({ actor, postingId: params.posting })
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    setPostingFlash(
      cookies,
      `${result.value.title || "Untitled internship"} is a private copy with new publication dates to set.`,
      "Posting duplicated"
    );

    return redirect(303, postingPath(result.value.id));
  },
  deleteDraft: async ({ cookies, locals, params }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const result = await runServerEffect(
      deletePostingDraft({ actor, postingId: params.posting })
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    setPostingFlash(
      cookies,
      `Deleted the private draft for ${result.value.title || "the untitled posting"}.`,
      "Draft deleted"
    );

    return redirect(303, resolve("company-representative/postings"));
  },
  archive: async ({ cookies, locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();
    const reason = textOf(body, "reason");

    const result = await runServerEffect(
      Schema.decodeEffect(archivePostingSchema)({
        postingId: params.posting,
        reason: reason.length === 0 ? undefined : reason,
      }).pipe(Effect.flatMap((target) => archivePosting({ actor, ...target })))
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    setPostingFlash(
      cookies,
      `Archived ${result.value.title || "the posting"}. Placements and audit history are kept.`,
      "Posting archived"
    );

    return redirect(303, resolve("company-representative/postings"));
  },
  close: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();
    const branchId = textOf(body, "branchId");

    const result = await runServerEffect(
      Schema.decodeEffect(closePostingSchema)({
        branchId: branchId === "" ? undefined : branchId,
        postingId: params.posting,
        reason: textOf(body, "reason"),
      }).pipe(Effect.flatMap((target) => closePosting({ actor, ...target })))
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    const location = result.value.publication?.branches.find(
      ({ id }) => id === branchId
    )?.address;

    return {
      message: `Intake closed for ${location ?? result.value.title}. Existing applications, interviews, offers and confirmed placements continue.`,
      ok: true,
    };
  },
  reopen: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();
    const branchId = textOf(body, "branchId");

    const result = await runServerEffect(
      Schema.decodeEffect(postingIntakeTargetSchema)({
        branchId: branchId === "" ? undefined : branchId,
        postingId: params.posting,
      }).pipe(
        Effect.flatMap((target) =>
          reopenPosting({
            actor,
            ...target,
            keepOpen: body.get("intent") === "keepOpen",
            overrideTarget: body.get("intent") === "overrideTarget",
          })
        )
      )
    );

    if (!result.ok) {
      return failureResult(result.error);
    }

    const location = result.value.publication?.branches.find(
      ({ id }) => id === branchId
    )?.address;

    return {
      intakeMessage:
        body.get("intent") === "keepOpen"
          ? `Removed the target cutoff for ${location ?? result.value.title}. The shared deadline still applies.`
          : `Intake reopened for ${location ?? result.value.title}.`,
      ok: true,
    };
  },
  publish: async ({ locals, params }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const result = await runServerEffect(
      publishPosting({ actor, postingId: params.posting })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `Posting published: ${result.value.title}. Students can now discover it.`,
      ok: true,
    };
  },
  requestReview: async ({ locals, params }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const result = await runServerEffect(
      requestPostingRepublishReview({ actor, postingId: params.posting })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    return {
      message: `Correction sent to the Company Auditor. ${result.value.title} stays hidden until review and republication.`,
      ok: true,
    };
  },
  save: async ({ locals, params, request }) => {
    const { actor } = await loadRoleHome(
      locals.session,
      "company_representative"
    );

    const body = await request.formData();

    const before = await runServerEffect(
      getPosting({ actor, postingId: params.posting })
    );

    if (!before.ok) {
      return failureResult(before.error);
    }

    const result = await runServerEffect(
      updatePosting({
        actor,
        input: parsePostingForm(body),
        postingId: params.posting,
      })
    );

    if (!result.ok) {
      console.error(result.error);

      return failureResult(result.error);
    }

    const changes = postingFormChanges(before.value, result.value);

    return {
      changes,
      message:
        changes.length === 0
          ? `Posting checked: ${result.value.title}. No fields changed.`
          : `Posting updated: ${result.value.title}. Changed: ${changes
              .map((change) => change.label)
              .join(", ")}.`,
      ok: true,
    };
  },
} satisfies Actions;
