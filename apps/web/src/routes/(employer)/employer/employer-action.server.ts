import type { Actor } from "@catalyst-v2/core/identity";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";

/**
 * The shared shape of an employer action.
 *
 * A write first proves that the form still belongs to the active company.
 * A field error returns the typed values so the native form keeps its draft.
 * A successful action returns an outcome that names a real change or a no-op.
 */

export const employerActor = (locals: App.Locals) =>
  actorForRequest(locals.session, "employer");

const activeCompany = (actor: Actor) =>
  actor.scopeType === "company" ? (actor.scopeId ?? "") : "";

export const guardCompany = (
  actor: Actor,
  body: FormData | URLSearchParams
) => {
  const company = String(body.get("company") ?? "");
  if (company !== activeCompany(actor)) {
    error(403, "The active company changed. Reopen the screen.");
  }
};

/** The data endpoints recheck the actor and the company on every GET. */
export const requireDataActor = async (locals: App.Locals, url: URL) => {
  const actor = await employerActor(locals);
  guardCompany(actor, url.searchParams);
  if (url.searchParams.get("assignment") !== actor.assignmentId) {
    error(403, "The active role changed. Reopen the screen.");
  }
  return actor;
};

export const outcome = (
  changed: boolean,
  extra: Record<string, unknown> = {}
) => ({
  outcome: {
    ...extra,
    status: changed ? ("changed" as const) : ("unchanged" as const),
  },
});

/** Keep the submitted values on a field error. */
export const invalid = (
  message: string,
  values?: Record<string, string>,
  errors?: Record<string, string[]>
) => fail(400, { error: message, errors, values });

/** Parse one form with a zod schema and keep the raw values on failure. */
export const parseValues = <Schema extends z.ZodType>(
  schema: Schema,
  values: Record<string, string>
) => {
  const parsed = schema.safeParse(values);
  if (parsed.success) {
    return { ok: true as const, values: parsed.data };
  }
  const { fieldErrors } = z.flattenError(parsed.error);
  return {
    errors: fieldErrors as Record<string, string[]>,
    message: parsed.error.issues[0]?.message ?? "Check the fields.",
    ok: false as const,
  };
};
