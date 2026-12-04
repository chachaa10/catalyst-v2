import type { Actor } from "@catalyst-v2/core/identity";
import { error, fail } from "@sveltejs/kit";
import { z } from "zod";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";

export const employerActor = async (locals: App.Locals) =>
  await actorForRequest(locals.session, "employer");

const activeCompany = (actor: Actor) =>
  actor.scopeType === "company" ? (actor.scopeId ?? "") : "";

export const guardCompany = (
  actor: Actor,
  body: FormData | URLSearchParams
) => {
  const raw = z.string().safeParse(body.get("company"));
  const company = raw.success ? raw.data : "";

  if (company !== activeCompany(actor)) {
    error(403, "The active company changed. Reopen the screen.");
  }
};

export const requireDataActor = async (locals: App.Locals, url: URL) => {
  const actor = await employerActor(locals);
  guardCompany(actor, url.searchParams);

  if (url.searchParams.get("assignment") !== actor.assignmentId) {
    error(403, "The active role changed. Reopen the screen.");
  }

  return actor;
};

export interface OutcomeExtra {
  readonly data?: unknown;
  readonly message?: string;
}

export const outcome = (changed: boolean, extra: OutcomeExtra = {}) => ({
  outcome: {
    ...extra,
    status: changed ? ("changed" as const) : ("unchanged" as const),
  },
});

export const invalid = (
  message: string,
  values?: Record<string, string>,
  errors?: Record<string, string[]>
) => fail(400, { error: message, errors, values });

export const parseValues = <Schema extends z.ZodType>(
  schema: Schema,
  values: Record<string, string>
) => {
  const parsed = schema.safeParse(values);

  if (parsed.success) {
    return { ok: true as const, values: parsed.data };
  }

  const { fieldErrors } = z.flattenError(parsed.error);
  const errors: Record<string, string[]> = {};

  for (const [name, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages)) {
      errors[name] = messages.filter(
        (message): message is string => typeof message === "string"
      );
    }
  }

  return {
    errors,
    message: parsed.error.issues[0]?.message ?? "Check the fields.",
    ok: false as const,
  };
};
