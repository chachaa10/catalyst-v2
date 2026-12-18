import type { HttpError, Redirect } from "@sveltejs/kit";
import { isHttpError, isRedirect } from "@sveltejs/kit";

import { loadAdminActor } from "./admin-actor";
import { errorStatusFor, humanizeError } from "./error-message.server";

const isControlFlow = (
  cause: unknown
): cause is Error & (HttpError | Redirect) =>
  isHttpError(cause) || isRedirect(cause);

export const requireAdmin = async (headers: Headers) => {
  const { actor, session } = await loadAdminActor(headers);

  return { actor, user: session.user };
};

export const appErrorStatus = (cause: unknown) => {
  if (isControlFlow(cause)) {
    throw cause;
  }

  return errorStatusFor(cause);
};

export const appErrorMessage = (cause: unknown) => {
  if (isControlFlow(cause)) {
    throw cause;
  }

  return humanizeError(cause);
};
