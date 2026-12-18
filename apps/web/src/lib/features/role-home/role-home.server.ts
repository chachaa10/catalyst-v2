import { getActor } from "@catalyst-v2/core/identity";
import { AppError } from "@catalyst-v2/core/shared/errors";
import { error } from "@sveltejs/kit";

import type { ServerEffectResult } from "#lib/server/effect-result.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { humanizeError } from "#lib/server/error-message.server.ts";
import { guardRole } from "#lib/server/role-guard.ts";

import type {
  RoleHomeAccount,
  RoleHomeRead,
  RoleHomeRole,
} from "./role-home.ts";

type RoleHomeSession = App.Locals["session"];

export const loadRoleHome = async (
  session: RoleHomeSession,
  role: RoleHomeRole
) => {
  const loaded =
    session === null
      ? null
      : await runServerEffect(getActor({ userId: session.user.id }));

  if (loaded !== null && !loaded.ok) {
    error(503, "We could not load your account. Try again.");
  }

  const { actor, user } = guardRole(
    {
      actor: loaded?.ok ? loaded.value : null,
      user: session?.user ?? null,
    },
    role
  );

  const account: RoleHomeAccount = {
    email: user.email,
    name: user.name,
    role,
  };

  return { account, actor };
};

const isNotFound = (cause: unknown) =>
  cause instanceof AppError && cause.code === "NOT_FOUND";

export const summaryOf = <T>(
  result: ServerEffectResult<T>,
  isEmpty?: (value: T) => boolean
) => {
  if (!result.ok) {
    const failed: RoleHomeRead<T> = isNotFound(result.error)
      ? { kind: "empty" }
      : { kind: "error", message: humanizeError(result.error) };

    return failed;
  }

  const loaded: RoleHomeRead<T> =
    isEmpty !== undefined && isEmpty(result.value)
      ? { kind: "empty" }
      : { kind: "ready", value: result.value };

  return loaded;
};
