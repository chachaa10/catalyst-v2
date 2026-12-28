import {
  buildRequirementDetail,
  buildRequirementsList,
  requirementDateKey,
} from "@core/modules/requirements/domain/requirements-view";
import type {
  RequirementDetailView,
  RequirementsListView,
} from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizeRequirements } from "./authorize";
import { withPlacementCredit } from "./placement-credit";
import { StudentRequirementsRepository } from "./ports/requirements-repository";
import {
  requirementsForbiddenError,
  requirementsNotFoundError,
} from "./requirements-errors";

export const listStudentRequirements = Effect.fn(
  "requirements.listStudentRequirements"
)(function* listStudentRequirements(input: { actor: Actor; now?: Date }) {
  yield* authorizeRequirements({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (input.actor.role !== "student") {
    return yield* requirementsForbiddenError("student_account_only");
  }

  const repository = yield* StudentRequirementsRepository;

  const facts = yield* withPlacementCredit(
    input.actor,
    yield* repository.readStudentRequirements({
      userId: input.actor.userId,
    })
  );

  const now = input.now ?? (yield* DateTime.nowAsDate);

  return buildRequirementsList({
    facts,
    today: requirementDateKey(now),
  }) satisfies RequirementsListView;
});

export const readStudentRequirement = Effect.fn(
  "requirements.readStudentRequirement"
)(function* readStudentRequirement(input: {
  actor: Actor;
  now?: Date;
  requirementSlug: string;
}) {
  yield* authorizeRequirements({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (input.actor.role !== "student") {
    return yield* requirementsForbiddenError("student_account_only");
  }

  const repository = yield* StudentRequirementsRepository;

  const facts = yield* withPlacementCredit(
    input.actor,
    yield* repository.readStudentRequirements({
      userId: input.actor.userId,
    })
  );

  const now = input.now ?? (yield* DateTime.nowAsDate);

  const detail = buildRequirementDetail({
    facts,
    requirementSlug: input.requirementSlug,
    today: requirementDateKey(now),
  });

  if (detail === null) {
    return yield* requirementsNotFoundError("requirement");
  }

  return detail satisfies RequirementDetailView;
});
