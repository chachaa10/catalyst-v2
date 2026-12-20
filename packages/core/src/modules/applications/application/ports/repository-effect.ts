import type { ApplicationError } from "@core/modules/applications/application/application-errors";
import type { Effect } from "effect";

export type ApplicationsRepositoryEffect<A> = Effect.Effect<
  A,
  ApplicationError
>;
