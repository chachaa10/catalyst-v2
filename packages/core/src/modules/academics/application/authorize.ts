import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import {
  academicsErrorFromIdentity,
  academicsForbiddenError,
} from "./academics-errors";
import { AcademicsRepository } from "./ports/academics-repository";

export const authorizeAcademics = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(academicsErrorFromIdentity));

export const assertAdviserScope = Effect.fn("academics.assertAdviserScope")(
  function* assertAdviserScope(input: {
    actor: Actor;
    programCode: string;
    termCode: string;
  }) {
    if (input.actor.role !== "adviser") {
      return;
    }

    const repository = yield* AcademicsRepository;
    const scope = yield* repository.adviserScopeFor(input.actor.userId);

    const allowed = scope.some(
      (key) =>
        key.programCode === input.programCode && key.termCode === input.termCode
    );

    if (allowed) {
      return;
    }

    yield* Effect.filterOrFail(
      Effect.succeed(false),
      (value) => value,
      () => academicsForbiddenError("adviser_scope_denied")
    );
  }
);
