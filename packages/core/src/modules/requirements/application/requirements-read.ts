import { authorize } from "@core/modules/identity/identity.public";
import {
  buildRequirementDetail,
  buildRequirementsList,
  requirementDateKey,
  type RequirementDetailView,
  type RequirementsListView,
} from "@core/modules/requirements/domain/requirements-view";
import type { Actor } from "@core/shared/actor";
import { forbiddenError, notFoundError } from "@core/shared/errors";
import { DateTime, Effect } from "effect";

import { StudentRequirementsRepository } from "./ports/requirements-repository";

export const listStudentRequirements = Effect.fn(
  "requirements.listStudentRequirements"
)(function* listStudentRequirements(input: { actor: Actor; now?: Date }) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (input.actor.role !== "student") {
    return yield* forbiddenError(
      "The requirements belong to the student account."
    );
  }

  const repository = yield* StudentRequirementsRepository;
  const facts = yield* repository.readStudentRequirements({
    userId: input.actor.userId,
  });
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
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "placement",
    targetType: "placement",
  });

  if (input.actor.role !== "student") {
    return yield* forbiddenError(
      "The requirements belong to the student account."
    );
  }

  const repository = yield* StudentRequirementsRepository;
  const facts = yield* repository.readStudentRequirements({
    userId: input.actor.userId,
  });
  const now = input.now ?? (yield* DateTime.nowAsDate);
  const detail = buildRequirementDetail({
    facts,
    requirementSlug: input.requirementSlug,
    today: requirementDateKey(now),
  });

  if (detail === null) {
    return yield* notFoundError("Requirement not found.");
  }

  return detail satisfies RequirementDetailView;
});
