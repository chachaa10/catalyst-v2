import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import { error } from "@sveltejs/kit";
import type { Effect } from "effect";

import { failureStatus, resolve } from "@/lib/server/error-message.server.js";
import type { Failure, Outcome } from "@/lib/server/error-message.server.js";

export interface ActorInput {
  actor: Actor;
}

export type OjtFailure = Failure;

export type OjtResult<T> = Outcome<T>;

export interface UploadedFile {
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
  sizeBytes: number;
}

export const runOjt = async <A, E>(effect: Effect.Effect<A, E, AppServices>) =>
  await resolve(effect);

export const requireOjt = <T>(result: OjtResult<T>) => {
  if (result.ok) {
    return result.value;
  }

  return error(ojtFailureStatus(result.failure), result.failure.message);
};

export const ojtFailureStatus = (failure: OjtFailure) =>
  failure.status ?? failureStatus[failure.code];
