import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { Effect, Schema } from "effect";

import { AcademicsRepository } from "./ports/academics-repository";

const hasMessage = Schema.is(Schema.Struct({ message: Schema.String }));

export const listAdvisers = Effect.fn("academics.listAdvisers")(
  function* listAdvisers(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.listAdvisers;
  }
);

export const listSectionCourses = Effect.fn("academics.listSectionCourses")(
  function* listSectionCourses(input: { actor: Actor; search: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.listSectionCourses({ search: input.search });
  }
);

export const getSectionCourse = Effect.fn("academics.getSectionCourse")(
  function* getSectionCourse(input: { actor: Actor; id: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });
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
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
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
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.reassignAdviser({
      actorId: input.actor.userId,
      adviserId: input.adviserId,
      id: input.id,
      reason: input.reason,
    });
  }
);

export const reassignAdvisers = Effect.fn("academics.reassignAdvisers")(
  function* reassignAdvisers(input: {
    actor: Actor;
    adviserId: string;
    ids: readonly string[];
    reason: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    const results = yield* Effect.forEach(
      [...new Set(input.ids)],
      (id) =>
        repository
          .reassignAdviser({
            actorId: input.actor.userId,
            adviserId: input.adviserId,
            id,
            reason: input.reason,
          })
          .pipe(
            Effect.match({
              onFailure: (error: AppError) => ({
                id,
                message: hasMessage(error) ? error.message : "Unknown error",
              }),
              onSuccess: () => ({ id, message: null }),
            })
          ),
      { concurrency: 1 }
    );

    return {
      failed: results.flatMap((result) =>
        result.message === null
          ? []
          : [{ id: result.id, message: result.message }]
      ),
      succeeded: results.flatMap((result) =>
        result.message === null ? [result.id] : []
      ),
      updated: results.filter((result) => result.message === null).length,
    };
  }
);

export const archiveSectionCourse = Effect.fn("academics.archiveSectionCourse")(
  function* archiveSectionCourse(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });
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
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.restoreSectionCourse({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      reason: input.reason.trim(),
    });
  }
);
