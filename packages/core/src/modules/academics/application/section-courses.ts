import type { Actor } from "@core/shared/actor";
import { pageSliceOf } from "@core/shared/page";
import { Effect } from "effect";

import type { SectionCourseListRow } from "../domain/academics";
import {
  academicsForbiddenError,
  academicsValidationError,
} from "./academics-errors";
import type { AcademicsError } from "./academics-errors";
import {
  assertAdviserScope,
  assertStudentSectionScope,
  authorizeAcademics,
} from "./authorize";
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

    if (input.actor.role !== "admin" && input.actor.role !== "adviser") {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const rows = yield* repository.listAdvisers;

    if (input.actor.role === "admin") {
      return rows;
    }

    const ownScope = yield* repository.adviserScopeFor(input.actor.userId);

    if (ownScope.length === 0) {
      return [];
    }

    const visibleRows = yield* Effect.forEach(
      rows,
      (row) =>
        Effect.gen(function* rowVisible() {
          const rowScope = yield* repository.adviserScopeFor(row.id);

          const visible = rowScope.some((candidate) =>
            ownScope.some((own) => {
              if (
                candidate.programCode !== own.programCode ||
                candidate.termCode !== own.termCode
              ) {
                return false;
              }

              const ownSection = own.sectionId ?? null;
              const candidateSection = candidate.sectionId ?? null;

              return (
                ownSection === null ||
                candidateSection === null ||
                ownSection === candidateSection
              );
            })
          );

          return { row, visible };
        }),
      { concurrency: 4 }
    );

    return visibleRows.flatMap((entry) => (entry.visible ? [entry.row] : []));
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

    if (input.actor.role !== "adviser") {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const scope = yield* repository.adviserScopeFor(input.actor.userId);

    const seen = new Set<string>();

    return scope
      .filter((key) => {
        const identity = `${key.programCode}::${key.termCode}`;

        if (seen.has(identity)) {
          return false;
        }

        seen.add(identity);

        return true;
      })
      .map((key) => ({
        programCode: key.programCode,
        termCode: key.termCode,
      }));
  }
);

const visibleSectionCoursesFor = (
  repository: (typeof AcademicsRepository)["Service"],
  actor: Actor,
  rows: readonly SectionCourseListRow[]
) =>
  Effect.gen(function* visibleSectionCoursesForEffect() {
    if (actor.role === "admin") {
      return rows;
    }

    if (actor.role === "adviser") {
      const scope = yield* repository.adviserScopeFor(actor.userId);

      return rows.filter((row) =>
        scope.some((key) => {
          if (
            key.programCode !== row.programCode ||
            key.termCode !== row.termCode
          ) {
            return false;
          }

          const sectionId = key.sectionId ?? null;

          return (
            sectionId === null ||
            row.sectionId === "" ||
            row.sectionId === sectionId
          );
        })
      );
    }

    const scope = yield* repository.studentAcademicScopeFor(actor.userId);

    return rows.filter((row) =>
      scope.some(
        (key) =>
          key.programCode === row.programCode &&
          key.termCode === row.termCode &&
          (row.sectionId === "" || key.sectionId === row.sectionId)
      )
    );
  });

export const listSectionCourses = Effect.fn("academics.listSectionCourses")(
  function* listSectionCourses(input: { actor: Actor; search: string }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetType: "section_course",
    });

    if (
      input.actor.role !== "admin" &&
      input.actor.role !== "adviser" &&
      input.actor.role !== "student"
    ) {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const rows = yield* repository.listSectionCourses({ search: input.search });

    return yield* visibleSectionCoursesFor(repository, input.actor, rows);
  }
);

export const listSectionCoursesPage = Effect.fn(
  "academics.listSectionCoursesPage"
)(function* listSectionCoursesPage(input: {
  actor: Actor;
  page: number;
  search: string;
  size: number;
}) {
  yield* authorizeAcademics({
    action: "read",
    actor: input.actor,
    resource: "section_course",
    targetType: "section_course",
  });

  if (
    input.actor.role !== "admin" &&
    input.actor.role !== "adviser" &&
    input.actor.role !== "student"
  ) {
    return yield* academicsForbiddenError("action_not_allowed");
  }

  const repository = yield* AcademicsRepository;

  if (input.actor.role === "admin") {
    return yield* repository.listSectionCoursesPage(
      { search: input.search },
      { page: input.page, size: input.size }
    );
  }

  const rows = yield* repository.listSectionCourses({ search: input.search });
  const visible = yield* visibleSectionCoursesFor(
    repository,
    input.actor,
    rows
  );

  return pageSliceOf(visible, { page: input.page, size: input.size });
});

export const getSectionCourse = Effect.fn("academics.getSectionCourse")(
  function* getSectionCourse(input: { actor: Actor; id: string }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "section_course",
      targetId: input.id,
      targetType: "section_course",
    });

    if (
      input.actor.role !== "admin" &&
      input.actor.role !== "adviser" &&
      input.actor.role !== "student"
    ) {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const course = yield* repository.getSectionCourse(input.id);

    if (course === null) {
      return course;
    }

    if (input.actor.role === "admin") {
      return course;
    }

    if (input.actor.role === "adviser") {
      yield* assertAdviserScope({
        actor: input.actor,
        programCode: course.programCode,
        sectionId: course.sectionId === "" ? undefined : course.sectionId,
        termCode: course.termCode,
      });

      return course;
    }

    yield* assertStudentSectionScope({
      actor: input.actor,
      programCode: course.programCode,
      sectionId: course.sectionId === "" ? undefined : course.sectionId,
      termCode: course.termCode,
    });

    return { ...course, students: [] };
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

    if (input.actor.role !== "admin" && input.actor.role !== "adviser") {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const rows = yield* repository.listProgramAdvisers;

    if (input.actor.role === "admin") {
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
