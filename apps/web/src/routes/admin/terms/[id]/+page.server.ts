import {
  archiveRecordSchema,
  archiveTerm,
  getTerm,
  listAudit,
  restoreRecordSchema,
  restoreTerm,
  setTermState,
  setTermStateSchema,
  updateTerm,
  updateTermSchema,
} from "@catalyst-v2/core/academics";
import { error, fail, redirect } from "@sveltejs/kit";
import { Effect } from "effect";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { feedback, fill } from "../../../../lib/feedback/register.js";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import {
  loadCan,
  requirePermission,
} from "../../../../lib/server/permission.js";
import type { Actions, PageServerLoad } from "./$types";

const toISODate = (value: Date | string) =>
  new Date(value).toISOString().slice(0, 10);

export const load = (async ({ params, request, url }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "read",
    actor,
    resource: "term",
    targetId: params.id,
    targetType: "term",
  });

  const result = await runServerEffect(
    Effect.all(
      {
        audit: listAudit({ actor, targetId: params.id, targetType: "term" }),
        term: getTerm({ actor, id: params.id }),
      },
      { concurrency: "unbounded" }
    )
  );

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }

  const { audit, term } = result.value;

  if (!term) {
    error(404, "Term not found.");
  }

  const can = await loadCan(actor);

  return {
    audit,
    canActivate: term.state === "planned",
    canClose: term.state === "planned" || term.state === "active",
    canState: can("term", "state"),
    canUpdate: can("term", "update"),
    notice: url.searchParams.get("notice"),
    term,
    updateForm: await superValidate(
      {
        code: term.code,
        endsAt: toISODate(term.endsAt),
        name: term.name,
        startsAt: toISODate(term.startsAt),
      },
      zod4(updateTermSchema)
    ),
  };
}) satisfies PageServerLoad;

export const actions = {
  activate: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    await requirePermission({
      action: "state",
      actor,
      resource: "term",
      targetId: params.id,
      targetType: "term",
    });

    const result = await runServerEffect(
      setTermState({
        actor,
        id: params.id,
        note: "",
        state: "active",
      })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: fill(feedback.setTermActive.failure, {
          reason: appErrorMessage(result.error),
        }),
      });
    }

    redirect(303, `/admin/terms/${params.id}?notice=active`);
  },

  archive: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const parsed = archiveRecordSchema.safeParse({
      reason: String(form.get("reason") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Enter a reason.",
      });
    }

    const result = await runServerEffect(
      archiveTerm({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: appErrorMessage(result.error),
      });
    }

    redirect(303, `/admin/terms/${params.id}`);
  },

  close: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    await requirePermission({
      action: "state",
      actor,
      resource: "term",
      targetId: params.id,
      targetType: "term",
    });

    const form = await request.formData();
    const parsed = setTermStateSchema.safeParse({
      note: String(form.get("note") ?? ""),
      state: "closed",
    });
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Enter a valid note.",
      });
    }

    const result = await runServerEffect(
      setTermState({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: fill(feedback.closeTerm.failure, {
          reason: appErrorMessage(result.error),
        }),
      });
    }

    redirect(303, `/admin/terms/${params.id}?notice=closed`);
  },

  restore: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const parsed = restoreRecordSchema.safeParse({
      reason: String(form.get("reason") ?? "Restored by an admin."),
    });
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Check the reason.",
      });
    }

    const result = await runServerEffect(
      restoreTerm({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: appErrorMessage(result.error),
      });
    }

    redirect(303, `/admin/terms/${params.id}`);
  },

  update: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    await requirePermission({
      action: "update",
      actor,
      resource: "term",
      targetId: params.id,
      targetType: "term",
    });

    const updateForm = await superValidate(request, zod4(updateTermSchema));
    if (!updateForm.valid) {
      return fail(400, { updateForm });
    }

    const result = await runServerEffect(
      updateTerm({ ...updateForm.data, actor, id: params.id })
    );

    if (!result.ok) {
      return message(
        updateForm,
        fill(feedback.saveTerm.failure, {
          "field error": appErrorMessage(result.error),
        }),
        { status: appErrorStatus(result.error) }
      );
    }

    redirect(303, `/admin/terms/${params.id}?notice=saved`);
  },
} satisfies Actions;
