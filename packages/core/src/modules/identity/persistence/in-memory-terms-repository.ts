import type {
  TermsAcceptanceInput,
  TermsRepositoryContract,
  TermsSnapshot,
} from "@core/modules/identity/application/ports/terms-repository";
import type { AppError } from "@core/shared/errors";
import { Effect } from "effect";

export const emptyTermsSnapshot: TermsSnapshot = {
  accepted: null,
  effective: null,
};

export interface InMemoryTermsRepository extends TermsRepositoryContract {
  readonly acceptances: () => readonly TermsAcceptanceInput[];
  readonly failWith: (error: AppError | null) => void;
  readonly setSnapshot: (snapshot: TermsSnapshot) => void;
}

export const createInMemoryTermsRepository = (
  initial: TermsSnapshot = emptyTermsSnapshot
) => {
  let snapshot = initial;
  let recorded: readonly TermsAcceptanceInput[] = [];
  let failure: AppError | null = null;

  const repository: InMemoryTermsRepository = {
    accept: (input) =>
      failure === null
        ? Effect.sync(() => {
            recorded = [...recorded, input];

            return true;
          })
        : Effect.fail(failure),
    acceptances: () => recorded,
    failWith: (error) => {
      failure = error;
    },
    load: () =>
      failure === null ? Effect.succeed(snapshot) : Effect.fail(failure),
    setSnapshot: (next) => {
      snapshot = next;
    },
  };

  return repository;
};
