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
import { updateTermSchema as updateTermSchemaContract } from "@catalyst-v2/core/academics/contract";
import { error, fail, redirect } from "@sveltejs/kit";
import { Effect } from "effect";
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runServerEffect } from "../../../../lib/server/effect-result.server";
import type { Actions, PageServerLoad } from "./$types";

const toISODate = (value: Date | string) =>
  new Date(value).toISOString().slice(0, 10);

export const load = (async ({ params, request }) => {
  const { actor, user } = await requireAdmin(request.headers);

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

  let transitions: string[] = [];
  if (term.state === "planned") {
    transitions = ["active", "closed"];
  } else if (term.state === "active") {
    transitions = ["closed"];
  } else if (term.state === "closed") {
    transitions = ["active"];
  }

  const updateForm = await superValidate(
    {
      code: term.code,
      endsAt: toISODate(term.endsAt),
      name: term.name,
      startsAt: toISODate(term.startsAt),
    },
    zod4(updateTermSchemaContract)
  );

  return { actor, audit, term, transitions, updateForm, user };
}) satisfies PageServerLoad;

export const actions = {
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
  state: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const values = {
      note: String(form.get("note") ?? ""),
      state: String(form.get("state") ?? ""),
    };
    const parsed = setTermStateSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, {
        message: parsed.error.issues[0]?.message ?? "Select a valid state.",
        values,
      });
    }

    const result = await runServerEffect(
      setTermState({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: appErrorMessage(result.error),
        values,
      });
    }

    redirect(303, `/admin/terms/${params.id}`);
  },
  update: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const updateForm = await superValidate(request, zod4(updateTermSchema));
    if (!updateForm.valid) {
      return fail(400, { updateForm });
    }

    const result = await runServerEffect(
      updateTerm({ ...updateForm.data, actor, id: params.id })
    );

    if (!result.ok) {
      return message(updateForm, appErrorMessage(result.error), {
        status: 400,
      });
    }

    redirect(303, `/admin/terms/${params.id}`);
  },
} satisfies Actions;
