import { AppError } from "@catalyst-v2/core/shared/errors";
import { fail } from "@sveltejs/kit";

const statusByCode = {
  CONFLICT: 409,
  DATABASE: 500,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  UNAVAILABLE: 503,
  VALIDATION: 400,
} as const;

export const toActionFailure = (cause: unknown) => {
  if (cause instanceof AppError) {
    return fail(statusByCode[cause.code], {
      code: cause.code,
      message: cause.message,
    });
  }

  return fail(500, {
    code: "INTERNAL",
    message: "Unexpected error.",
  });
};
