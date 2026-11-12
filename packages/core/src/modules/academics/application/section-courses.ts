import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import { AcademicsRepository } from "./ports/academics-repository";

const requireAdmin = (actor: Actor) =>
  actor.role === "admin"
    ? null
    : forbiddenError("Only an admin can manage section courses.");

export const listAdvisers = Effect.fn("academics.listAdvisers")(
  function* listAdvisers(input: { actor: Actor }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.listAdvisers();
  }
);

export const getSectionCourse = Effect.fn("academics.getSectionCourse")(
  function* getSectionCourse(input: { actor: Actor; id: string }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.getSectionCourse(input.id);
  }
);

export const createSectionCourse = Effect.fn("academics.createSectionCourse")(
  function* createSectionCourse(input: {
    actor: Actor;
    adviserId: string;
    courseCode: string;
    sectionId: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.createSectionCourse({
      actorId: input.actor.userId,
      adviserId: input.adviserId,
      courseCode: input.courseCode,
      sectionId: input.sectionId,
    });
  }
);

export const reassignAdviser = Effect.fn("academics.reassignAdviser")(
  function* reassignAdviser(input: {
    actor: Actor;
    adviserId: string;
    id: string;
    reason: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.reassignAdviser({
      actorId: input.actor.userId,
      adviserId: input.adviserId,
      id: input.id,
      reason: input.reason,
    });
  }
);

export const archiveSectionCourse = Effect.fn("academics.archiveSectionCourse")(
  function* archiveSectionCourse(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.archiveSectionCourse({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      reason: input.reason.trim(),
    });
  }
);

export const restoreSectionCourse = Effect.fn("academics.restoreSectionCourse")(
  function* restoreSectionCourse(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.restoreSectionCourse({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      reason: input.reason.trim(),
    });
  }
);
