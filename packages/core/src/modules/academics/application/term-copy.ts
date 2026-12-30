import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { academicsForbiddenError } from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import {
  CohortSettingsRepository,
  inCohortTransaction,
} from "./cohort-settings";

export const previewTermCopy = Effect.fn("academics.previewTermCopy")(
  function* previewTermCopy(input: {
    actor: Actor;
    sourceTermId: string;
    targetTermId: string;
  }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetId: input.sourceTermId,
      targetType: "academic_term",
    });

    if (input.actor.role !== "admin") {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* CohortSettingsRepository;

    return yield* repository.previewTermCopy({
      sourceTermId: input.sourceTermId,
      targetTermId: input.targetTermId,
    });
  }
);

export const copyTerm = Effect.fn("academics.copyTerm")(
  function* copyTerm(input: {
    actor: Actor;
    sourceTermId: string;
    targetTermId: string;
  }) {
    yield* authorizeAcademics({
      action: "create",
      actor: input.actor,
      resource: "term",
      targetId: input.targetTermId,
      targetType: "academic_term",
    });
    const repository = yield* CohortSettingsRepository;

    return yield* inCohortTransaction(
      "Could not copy the term settings and sections.",
      repository.copyTerm({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        sourceTermId: input.sourceTermId,
        targetTermId: input.targetTermId,
      })
    );
  }
);
