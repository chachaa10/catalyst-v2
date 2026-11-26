import { Schema } from "effect";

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

// oxlint-disable-next-line unicorn/throw-new-error -- The Effect schema class needs no new.
export class AppError extends Schema.TaggedError<AppError>()("AppError", {
  code: Schema.Literals(errorCodes),
  message: Schema.String,
}) {}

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
