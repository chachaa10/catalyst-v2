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
import { message, superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "../../../../lib/server/admin.server";
import { runtime } from "../../../../lib/server/runtime.server";
import type { Actions, PageServerLoad } from "./$types";

const toISODate = (value: Date | string) =>
  new Date(value).toISOString().slice(0, 10);

export const load = (async ({ params, request }) => {
  const { actor, user } = await requireAdmin(request.headers);

  try {
    const [term, audit] = await Promise.all([
      runtime.runPromise(getTerm({ actor, id: params.id })),
      runtime.runPromise(
        listAudit({ actor, targetId: params.id, targetType: "term" })
      ),
    ]);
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
  } catch (error_) {
    error(appErrorStatus(error_), appErrorMessage(error_));
  }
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
    try {
      await runtime.runPromise(
        archiveTerm({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/terms/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), { message: appErrorMessage(error_) });
    }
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
    try {
      await runtime.runPromise(
        restoreTerm({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/terms/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), { message: appErrorMessage(error_) });
    }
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

    try {
      await runtime.runPromise(
        setTermState({ ...parsed.data, actor, id: params.id })
      );
      redirect(303, `/admin/terms/${params.id}`);
    } catch (error_) {
      return fail(appErrorStatus(error_), {
        message: appErrorMessage(error_),
        values,
      });
    }
  },
  update: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const updateForm = await superValidate(request, zod4(updateTermSchema));
    if (!updateForm.valid) {
      return fail(400, { updateForm });
    }
    try {
      await runtime.runPromise(
        updateTerm({ ...updateForm.data, actor, id: params.id })
      );
      redirect(303, `/admin/terms/${params.id}`);
    } catch (error_) {
      return message(updateForm, appErrorMessage(error_), { status: 400 });
    }
  },
} satisfies Actions;
