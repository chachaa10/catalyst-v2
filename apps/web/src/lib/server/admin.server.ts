import type { HttpError, Redirect } from "@sveltejs/kit";
import { isHttpError, isRedirect } from "@sveltejs/kit";

import { loadAdminActor } from "./admin-actor";

const isRecord = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

const isControlFlow = (
  cause: unknown
): cause is Error & (HttpError | Redirect) =>
  isHttpError(cause) || isRedirect(cause);

const hasCode = (value: unknown): value is { code?: string } =>
  isRecord(value) &&
  "code" in value &&
  (value.code === undefined || typeof value.code === "string");

const hasMessage = (value: unknown): value is { message?: string } =>
  isRecord(value) &&
  "message" in value &&
  (value.message === undefined || typeof value.message === "string");

export const requireAdmin = async (headers: Headers) => {
  const { actor, session } = await loadAdminActor(headers);

  return { actor, user: session.user };
};

export const appErrorStatus = (cause: unknown) => {
  if (isControlFlow(cause)) {
    throw cause;
  }

  const { code } = hasCode(cause) ? cause : {};

  switch (code) {
    case "VALIDATION": {
      return 400;
    }

    case "UNAUTHORIZED": {
      return 401;
    }

    case "FORBIDDEN": {
      return 403;
    }

    case "NOT_FOUND": {
      return 404;
    }

    case "CONFLICT": {
      return 409;
    }

    case "UNAVAILABLE": {
      return 503;
    }

    case undefined: {
      return 500;
    }

    default: {
      return 500;
    }
  }
};

export const appErrorMessage = (cause: unknown) => {
  if (isControlFlow(cause)) {
    throw cause;
  }

  return (
    (hasMessage(cause) ? cause.message : undefined) ?? "The request failed."
  );
};
