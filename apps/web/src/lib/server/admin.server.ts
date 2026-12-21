import { loadAdminActor } from "./admin-actor";
import { diagnose, isControlFlow } from "./error-message.server";

export const requireAdmin = async (headers: Headers) => {
  const { actor, session } = await loadAdminActor(headers);

  return { actor, user: session.user };
};

export const appErrorStatus = (cause: unknown) => {
  if (isControlFlow(cause)) {
    throw cause;
  }

  return diagnose(cause).status ?? 500;
};

export const appErrorMessage = (cause: unknown) => {
  if (isControlFlow(cause)) {
    throw cause;
  }

  return diagnose(cause).message;
};
