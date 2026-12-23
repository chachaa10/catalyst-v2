import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { academicsValidationError } from "./academics-errors";
import type { AcademicsError } from "./academics-errors";
import { assertAdviserScope, authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { inAcademicsTransaction } from "./transaction";

const reasonOf = (error: AcademicsError) => error.reason;

export const listAdvisers = Effect.fn("academics.listAdvisers")(
  function* listAdvisers(input: { actor: Actor }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.listAdvisers;
  }
);

export const listAssignedCohorts = Effect.fn("academics.listAssignedCohorts")(
  function* listAssignedCohorts(input: { actor: Actor }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "program_hours_target",
      targetType: "program",
    });
    const repository = yield* AcademicsRepository;
    const scope = yield* repository.adviserScopeFor(input.actor.userId);

    const seen = new Set<string>();

    return scope.filter((key) => {
      const identity = `${key.programCode}::${key.termCode}`;

      if (seen.has(identity)) {
        return false;
      }

      seen.add(identity);

      return true;
    });
  }
);

export const listSectionCourses = Effect.fn("academics.listSectionCourses")(
  function* listSectionCourses(input: { actor: Actor; search: string }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    const rows = yield* repository.listSectionCourses({ search: input.search });

    if (input.actor.role !== "adviser") {
      return rows;
    }

    const scope = yield* repository.adviserScopeFor(input.actor.userId);

    const allowed = new Set(
      scope.map((key) => `${key.programCode}::${key.termCode}`)
    );

    return rows.filter((row) =>
      allowed.has(`${row.programCode}::${row.termCode}`)
    );
  }
);

export const getSectionCourse = Effect.fn("academics.getSectionCourse")(
  function* getSectionCourse(input: { actor: Actor; id: string }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    const course = yield* repository.getSectionCourse(input.id);

    if (course !== null) {
      yield* assertAdviserScope({
        actor: input.actor,
        programCode: course.programCode,
        termCode: course.termCode,
      });
    }

    return course;
  }
);

export const createSectionCourse = Effect.fn("academics.createSectionCourse")(
  function* createSectionCourse(input: {
    actor: Actor;
    adviserId: string;
    courseCode: string;
    sectionId: string;
  }) {
    yield* authorizeAcademics({
      action: "create",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "create_section_course",
      repository.createSectionCourse({
        actorId: input.actor.userId,
        adviserId: input.adviserId,
        courseCode: input.courseCode,
        sectionId: input.sectionId,
      })
    );
  }
);

export const assignProgramAdviser = Effect.fn("academics.assignProgramAdviser")(
  function* assignProgramAdviser(input: {
    actor: Actor;
    adviserId: string;
    programCode: string;
    termCode: string;
  }) {
    yield* authorizeAcademics({
      action: "create",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "assign_program_adviser",
      repository.assignProgramAdviser({
        actorId: input.actor.userId,
        adviserId: input.adviserId,
        programCode: input.programCode,
        termCode: input.termCode,
      })
    );
  }
);

export const listProgramAdvisers = Effect.fn("academics.listProgramAdvisers")(
  function* listProgramAdvisers(input: { actor: Actor }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;
    const rows = yield* repository.listProgramAdvisers;

    if (input.actor.role !== "adviser") {
      return rows;
    }

    const scope = yield* repository.adviserScopeFor(input.actor.userId);

    const allowed = new Set(
      scope.map((key) => `${key.programCode}::${key.termCode}`)
    );

    return rows.filter((row) =>
      allowed.has(`${row.programCode}::${row.termCode}`)
    );
  }
);

export const handoffProgramAdviser = Effect.fn(
  "academics.handoffProgramAdviser"
)(function* handoffProgramAdviser(input: {
  actor: Actor;
  adviserId: string;
  id: string;
  reason: string;
}) {
  const reason = input.reason.trim();

  if (reason.length === 0) {
    return yield* academicsValidationError("handoff_reason_required");
  }

  yield* authorizeAcademics({
    action: "update",
    actor: input.actor,
    resource: "section_course",
    targetId: input.id,
    targetType: "section_course",
  });
  const repository = yield* AcademicsRepository;

  return yield* inAcademicsTransaction(
    "reassign_adviser",
    repository.reassignAdviser({
      actorId: input.actor.userId,
      adviserId: input.adviserId,
      id: input.id,
      reason,
    })
  );
});

export const reassignAdviser = Effect.fn("academics.reassignAdviser")(
  function* reassignAdviser(input: {
    actor: Actor;
    adviserId: string;
    id: string;
    reason: string;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });

    return yield* handoffProgramAdviser({
      actor: input.actor,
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
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    const reason = input.reason.trim();

    if (reason.length === 0) {
      return yield* academicsValidationError("handoff_reason_required");
    }

    const results = yield* Effect.forEach(
      [...new Set(input.ids)],
      (id) =>
        inAcademicsTransaction(
          "reassign_adviser",
          repository.reassignAdviser({
            actorId: input.actor.userId,
            adviserId: input.adviserId,
            id,
            reason,
          })
        ).pipe(
          Effect.match({
            onFailure: (error) => ({ id, reason: reasonOf(error) }),
            onSuccess: () => ({ id, reason: null }),
          })
        ),
      { concurrency: 1 }
    );

    return {
      failed: results.flatMap((result) =>
        result.reason === null ? [] : [{ id: result.id, reason: result.reason }]
      ),
      succeeded: results.flatMap((result) =>
        result.reason === null ? [result.id] : []
      ),
      updated: results.filter((result) => result.reason === null).length,
    };
  }
);

export const archiveSectionCourse = Effect.fn("academics.archiveSectionCourse")(
  function* archiveSectionCourse(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "archive_section_course",
      repository.archiveSectionCourse({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        reason: input.reason.trim(),
      })
    );
  }
);

export const restoreSectionCourse = Effect.fn("academics.restoreSectionCourse")(
  function* restoreSectionCourse(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "restore_section_course",
      repository.restoreSectionCourse({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        reason: input.reason.trim(),
      })
    );
  }
);
