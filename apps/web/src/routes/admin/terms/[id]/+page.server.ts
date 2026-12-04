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
import { z } from "zod";

import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { loadCan, requirePermission } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";

interface FormError<V> {
  error: string | null;
  errors?: Partial<Record<keyof V, string[]>>;
  values?: V;
}

const field = (form: FormData, name: string) => {
  const value = form.get(name);

  return value !== null && !(value instanceof File) ? value : "";
};

const toISODate = (value: Date | string) =>
  new Date(value).toISOString().slice(0, 10);

export const load = (async ({ depends, params, request, url }) => {
  depends(`app:term:${params.id}`);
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

  const can = loadCan(actor);

  return {
    audit,
    canActivate: term.state === "planned",
    canClose: term.state === "planned" || term.state === "active",
    canState: can("term", "state"),
    canUpdate: can("term", "update"),
    notice: url.searchParams.get("notice"),
    term,
    values: {
      code: term.code,
      endsAt: toISODate(term.endsAt),
      name: term.name,
      startsAt: toISODate(term.startsAt),
    },
  };
}) satisfies PageServerLoad;

const requireStateWrite = async (request: Request, params: { id: string }) => {
  const { actor } = await requireAdmin(request.headers);
  await requirePermission({
    action: "state",
    actor,
    resource: "term",
    targetId: params.id,
    targetType: "term",
  });

  return actor;
};

export const actions = {
  activate: async ({ params, request }) => {
    const actor = await requireStateWrite(request, params);

    const result = await runServerEffect(
      setTermState({ actor, id: params.id, note: "", state: "active" })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        message: fill(feedback.setTermActive.failure, {
          reason: appErrorMessage(result.error),
        }),
      });
    }

    return redirect(303, `/admin/terms/${params.id}?notice=active`);
  },

  archive: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();

    const parsed = archiveRecordSchema.safeParse({
      reason: field(form, "reason"),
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

    return redirect(303, `/admin/terms/${params.id}`);
  },

  close: async ({ params, request }) => {
    const actor = await requireStateWrite(request, params);
    const form = await request.formData();

    const parsed = setTermStateSchema.safeParse({
      note: field(form, "note"),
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

    return redirect(303, `/admin/terms/${params.id}?notice=closed`);
  },

  restore: async ({ params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();

    const parsed = restoreRecordSchema.safeParse({
      reason: field(form, "reason") || "Restored by an admin.",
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

    return redirect(303, `/admin/terms/${params.id}`);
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

    const form = await request.formData();

    const values = {
      code: field(form, "code"),
      endsAt: field(form, "endsAt"),
      name: field(form, "name"),
      startsAt: field(form, "startsAt"),
    };

    const parsed = updateTermSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        error: null,
        errors: z.flattenError(parsed.error).fieldErrors,
        values,
      } satisfies FormError<typeof values>);
    }

    const result = await runServerEffect(
      updateTerm({ ...parsed.data, actor, id: params.id })
    );

    if (!result.ok) {
      return fail(appErrorStatus(result.error), {
        error: fill(feedback.saveTerm.failure, {
          "field error": appErrorMessage(result.error),
        }),
        values,
      } satisfies FormError<typeof values>);
    }

    if (request.headers.get("x-sveltekit-action") === "true") {
      return {
        notice: feedback.saveTerm.announce,
        values: parsed.data,
      };
    }

    return redirect(303, `/admin/terms/${params.id}?notice=saved`);
  },
} satisfies Actions;
