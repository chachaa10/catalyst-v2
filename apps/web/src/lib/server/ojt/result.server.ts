import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import { AppError, errorCodes } from "@catalyst-v2/core/shared/errors";
import type { ErrorCode } from "@catalyst-v2/core/shared/errors";
import { error } from "@sveltejs/kit";
import type { Effect } from "effect";
import { z } from "zod";

import { runServerEffect } from "@/lib/server/effect-result.server.js";

export interface ActorInput {
  actor: Actor;
}

export type OjtFailureCode =
  | "UNAVAILABLE"
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "DATABASE"
  | "INTERNAL";

export interface OjtFailure {
  code: OjtFailureCode;
  message: string;
}

export type OjtResult<T> =
  | { readonly failure: OjtFailure; readonly ok: false }
  | { readonly ok: true; readonly value: T };

export interface DownloadedFile {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
}

export interface UploadedFile {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
  sizeBytes: number;
}

const appErrorCode = z.enum(errorCodes);
const appErrorMessage = z.string();

const codeByAppError = {
  CONFLICT: "CONFLICT",
  DATABASE: "DATABASE",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  UNAUTHORIZED: "UNAUTHORIZED",
  UNAVAILABLE: "INTERNAL",
  VALIDATION: "VALIDATION",
} satisfies Record<ErrorCode, OjtFailureCode>;

const failureOf = (cause: unknown) => {
  if (cause instanceof AppError) {
    const rawCode: unknown = cause.code;
    const rawMessage: unknown = cause.message;
    const parsedCode = appErrorCode.safeParse(rawCode);
    const parsedMessage = appErrorMessage.safeParse(rawMessage);

    const failure: OjtFailure = {
      code: parsedCode.success ? codeByAppError[parsedCode.data] : "INTERNAL",
      message: parsedMessage.success
        ? parsedMessage.data
        : "The request failed. Try again.",
    };

    return failure;
  }

  const failure: OjtFailure = {
    code: "INTERNAL",
    message: "The request failed. Try again.",
  };

  return failure;
};

export const runOjt = async <A, E>(
  effect: Effect.Effect<A, E, AppServices>
) => {
  const result = await runServerEffect(effect);

  const ojtResult: OjtResult<A> = result.ok
    ? { ok: true, value: result.value }
    : { failure: failureOf(result.error), ok: false };

  return ojtResult;
};

export const unwired: <T>(operation: string) => Promise<OjtResult<T>> = async (
  operation
) =>
  await Promise.resolve({
    failure: {
      code: "UNAVAILABLE",
      message: `The ${operation} step is not connected to the server yet. Nothing was saved. Ask the school to finish the server setup, then try again.`,
    },
    ok: false,
  });

export const unavailableMessage = (failure: OjtFailure) => failure.message;

export const isUnavailable = (failure: OjtFailure) =>
  failure.code === "UNAVAILABLE";

const statusByCode: Record<OjtFailureCode, number> = {
  CONFLICT: 409,
  DATABASE: 503,
  FORBIDDEN: 403,
  INTERNAL: 500,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  UNAVAILABLE: 503,
  VALIDATION: 400,
};

export const requireOjt = <T>(result: OjtResult<T>) => {
  if (result.ok) {
    return result.value;
  }

  return error(statusByCode[result.failure.code], result.failure.message);
};

export const ojtFailureStatus = (failure: OjtFailure) =>
  statusByCode[failure.code];
