import type { ActionFailure } from "#lib/action-payload.ts";

export type { ActionFailure } from "#lib/action-payload.ts";

export type ActionOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly failure: ActionFailure;
      readonly ok: false;
      readonly status: number;
    };
