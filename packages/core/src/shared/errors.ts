import { Data, Predicate } from "effect";

export const errorCodes = [
  "VALIDATION",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "DATABASE",
  "UNAVAILABLE",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export class AppError extends Data.TaggedError("AppError")<{
  code: ErrorCode;
  message: string;
}> {}

export const validationError = (message: string) =>
  new AppError({ code: "VALIDATION", message });

export const unauthorizedError = (message: string) =>
  new AppError({ code: "UNAUTHORIZED", message });

export const forbiddenError = (message: string) =>
  new AppError({ code: "FORBIDDEN", message });

export const notFoundError = (message: string) =>
  new AppError({ code: "NOT_FOUND", message });

export const conflictError = (message: string) =>
  new AppError({ code: "CONFLICT", message });

export const databaseError = (message: string) =>
  new AppError({ code: "DATABASE", message });

export const unavailableError = (message: string) =>
  new AppError({ code: "UNAVAILABLE", message });

export const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));
