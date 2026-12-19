import type { Actor } from "@core/shared/actor";
import { authorize } from "@core/modules/identity/identity.public";
import {
  firstFieldErrorMessage,
  ProfileValidationError,
  validateSkillsInput,
} from "@core/modules/students/domain/profile";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

export const saveStudentSkills = Effect.fn("students.saveStudentSkills")(
  function* saveStudentSkills(input: {
    actor: Actor;
    preferredLocations?: string | undefined;
    skills: readonly string[];
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "account",
      targetType: "user",
    });
    const validated = validateSkillsInput({
      preferredLocations: input.preferredLocations,
      skills: input.skills,
    });
    const repository = yield* StudentsRepository;
    const snapshot = yield* repository.readProfileSnapshot(input.actor.userId);

    if (snapshot === null) {
      return yield* notFoundError("Student record not found.");
    }

    const active = new Set(snapshot.catalog.map((skill) => skill.slug));
    const unknown = validated.skillSlugs.filter((slug) => !active.has(slug));

    if (unknown.length > 0) {
      validated.fieldErrors["skills"] = "Choose skills from the catalog.";
    }

    if (Object.keys(validated.fieldErrors).length > 0) {
      return yield* new ProfileValidationError({
        code: "VALIDATION",
        fieldErrors: validated.fieldErrors,
        message: firstFieldErrorMessage(
          validated.fieldErrors,
          "Check the skills and preferences and try again."
        ),
      });
    }

    return yield* repository.saveStudentSkills({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      preferredLocations: validated.preferredLocations,
      skillSlugs: validated.skillSlugs,
    });
  }
);
