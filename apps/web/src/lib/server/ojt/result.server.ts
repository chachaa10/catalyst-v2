import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import { AppError } from "@catalyst-v2/core/shared/errors";
import { error } from "@sveltejs/kit";
import type { Effect } from "effect";

import { runServerEffect } from "../effect-result.server.js";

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

/** A file that the browser sends in a multipart form. */
export interface UploadedFile {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
  sizeBytes: number;
}

const codeByAppError: Record<string, OjtFailureCode> = {
  CONFLICT: "CONFLICT",
  DATABASE: "DATABASE",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  UNAUTHORIZED: "UNAUTHORIZED",
  VALIDATION: "VALIDATION",
};

const failureOf = (cause: unknown): OjtFailure => {
  if (cause instanceof AppError) {
    return {
      code: codeByAppError[cause.code] ?? "INTERNAL",
      message: cause.message,
    };
  }

  return {
    code: "INTERNAL",
    message: "The request failed. Try again.",
  };
};

/** Run one core operation and return a plain result. */
export const runOjt = async <A, E>(
  effect: Effect.Effect<A, E, AppServices>
): Promise<OjtResult<A>> => {
  const result = await runServerEffect(effect);

  return result.ok
    ? { ok: true, value: result.value }
    : { failure: failureOf(result.error), ok: false };
};

/**
 * A stop for an operation that the server cannot serve yet.
 * The message states the truth: nothing was saved.
 */
export const unwired = <T>(operation: string): Promise<OjtResult<T>> =>
  Promise.resolve({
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

/**
 * Use this in `load`. It turns a failure into a SvelteKit error page with the
 * real code and message. An unwired step fails closed with 503.
 */
export const requireOjt = <T>(result: OjtResult<T>): T => {
  if (result.ok) {
    return result.value;
  }

  error(statusByCode[result.failure.code], result.failure.message);
};

/** Use this in an action when a failure blocks the write. */
export const ojtFailureStatus = (failure: OjtFailure) =>
  statusByCode[failure.code];
