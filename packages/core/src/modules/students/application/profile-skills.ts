import {
  ProfileValidationError,
  validateSkillsInput,
} from "@core/modules/students/domain/profile";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentNotFoundError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

export const saveStudentSkills = Effect.fn("students.saveStudentSkills")(
  function* saveStudentSkills(input: {
    actor: Actor;
    preferredLocations?: string | undefined;
    skills: readonly string[];
  }) {
    yield* authorizeStudent({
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
      return yield* studentNotFoundError("student_record_not_found");
    }

    const active = new Set(snapshot.catalog.map((skill) => skill.slug));
    const unknown = validated.skillSlugs.filter((slug) => !active.has(slug));

    if (unknown.length > 0) {
      validated.fieldErrors["skills"] = "choose_skills_from_catalog";
    }

    if (Object.keys(validated.fieldErrors).length > 0) {
      return yield* new ProfileValidationError({
        fieldErrors: validated.fieldErrors,
        transient: false,
      });
    }

    return yield* inStudentTransaction(
      "could_not_save_your_skills",
      Effect.gen(function* saveStudentSkillsTransaction() {
        const outcome = yield* repository.saveStudentSkills({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          preferredLocations: validated.preferredLocations,
          skillSlugs: validated.skillSlugs,
        });

        yield* recordStudentAudits(
          outcome.auditEvents,
          "could_not_save_your_skills"
        );

        return {
          added: outcome.added,
          changes: outcome.changes,
          preferredLocations: outcome.preferredLocations,
          removed: outcome.removed,
          selectedCount: outcome.selectedCount,
        };
      })
    );
  }
);
