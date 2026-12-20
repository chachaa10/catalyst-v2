import type { ApplicationError } from "@core/modules/applications/application/application-errors";
import type { TransactionService } from "@core/shared/transaction";
import type { Effect } from "effect";

export type ApplicationsRepositoryEffect<A> = Effect.Effect<
  A,
  ApplicationError,
  TransactionService
>;
