import { isHttpError, isRedirect } from "@sveltejs/kit";

import { loadAdminActor } from "./admin-actor";

export const requireAdmin = async (headers: Headers) => {
  const { actor, session } = await loadAdminActor(headers);
  return { actor, user: session.user };
};

export const appErrorStatus = (
  cause: unknown
): 400 | 401 | 403 | 404 | 409 | 500 | 503 => {
  if (isHttpError(cause) || isRedirect(cause)) {
    throw cause;
  }
  const { code } = cause as { code?: string };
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
    default: {
      return 500;
    }
  }
};

export const appErrorMessage = (cause: unknown): string => {
  if (isHttpError(cause) || isRedirect(cause)) {
    throw cause;
  }
  return (cause as { message?: string }).message ?? "The request failed.";
};
