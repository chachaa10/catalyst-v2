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
    sectionId?: string | null | undefined;
    termCode: string;
  }) {
    if (input.actor.role === "admin") {
      return true;
    }

    if (input.actor.role !== "adviser") {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const scope = yield* repository.adviserScopeFor(input.actor.userId);

    const allowed = scope.some((key) => {
      if (
        key.programCode !== input.programCode ||
        key.termCode !== input.termCode
      ) {
        return false;
      }

      if (input.sectionId === undefined || input.sectionId === null) {
        return true;
      }

      const scopedSection = key.sectionId ?? null;

      return scopedSection === null || scopedSection === input.sectionId;
    });

    if (allowed) {
      return true;
    }

    return yield* academicsForbiddenError("adviser_scope_denied");
  }
);

export const assertStudentSectionScope = Effect.fn(
  "academics.assertStudentSectionScope"
)(function* assertStudentSectionScope(input: {
  actor: Actor;
  programCode: string;
  sectionId?: string | null | undefined;
  termCode: string;
}) {
  if (input.actor.role !== "student") {
    return yield* academicsForbiddenError("action_not_allowed");
  }

  const repository = yield* AcademicsRepository;
  const scope = yield* repository.studentAcademicScopeFor(input.actor.userId);

  const allowed = scope.some((key) => {
    if (
      key.programCode !== input.programCode ||
      key.termCode !== input.termCode
    ) {
      return false;
    }

    if (input.sectionId === undefined || input.sectionId === null) {
      return true;
    }

    return key.sectionId !== null && key.sectionId === input.sectionId;
  });

  if (allowed) {
    return true;
  }

  return yield* academicsForbiddenError("action_not_allowed");
});
