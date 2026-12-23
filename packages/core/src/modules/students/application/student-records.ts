import { recordSensitiveRead } from "@core/modules/audit/audit.public";
import type { EnrollmentStatus } from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { studentEnrollmentRuleError } from "./errors/enrollment-rule";
import { StudentsRepository } from "./ports/students-repository";
import {
  studentConflictError,
  studentDatabaseError,
  studentNotFoundError,
  studentValidationError,
} from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";
import {
  validateProgramYearReasons,
  validateStudentFieldReasons,
} from "./validation";

const viewerOf = (actor: Actor) => ({
  companyId: actor.scopeType === "company" ? actor.scopeId : null,
  role: actor.role,
  userId: actor.userId,
});

export const listStudents = Effect.fn("students.listStudents")(
  function* listStudents(input: { actor: Actor }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const repository = yield* StudentsRepository;

    return yield* repository.listStudents(viewerOf(input.actor));
  }
);

export const getStudent = Effect.fn("students.getStudent")(
  function* getStudent(input: { actor: Actor; id: string }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "student",
      targetId: input.id,
      targetType: "student",
    });
    const repository = yield* StudentsRepository;

    const student = yield* repository.getStudent(
      input.id,
      viewerOf(input.actor)
    );

    if (!student) {
      return yield* studentNotFoundError("student_not_found");
    }

    yield* recordSensitiveRead({
      actor: input.actor,
      read: "student_record",
      targetId: input.id,
      targetType: "student",
    }).pipe(
      Effect.mapError((cause) =>
        studentDatabaseError("record_sensitive_read", cause)
      )
    );

    return student;
  }
);

export const listStudentOptions = Effect.fn("students.listStudentOptions")(
  function* listStudentOptions(input: { actor: Actor }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const repository = yield* StudentsRepository;

    return yield* repository.listOptions;
  }
);

const sectionProblem = (
  sectionCourse: { programId: string; yearLevel: number },
  programId: string,
  yearLevel: number
) => {
  if (sectionCourse.programId !== programId) {
    return "the_section_course_must_belong_to_the_program" as const;
  }

  if (sectionCourse.yearLevel !== yearLevel) {
    return "the_section_year_must_match_the_student_year" as const;
  }

  return null;
};

export interface SaveStudentInput {
  actor: Actor;
  email: string;
  extensionName: string;
  firstName: string;
  id?: string | null;
  middleName: string;
  programId: string;
  sectionCourseId: string;
  status?: EnrollmentStatus | undefined;
  studentId: string;
  surname: string;
  yearLevel: number;
}

const isGraduationAllowed = (input: {
  id: string | null | undefined;
  repository: typeof StudentsRepository.Service;
  status: EnrollmentStatus;
}) =>
  Effect.gen(function* isGraduationAllowedEffect() {
    if (input.status !== "graduated") {
      return true;
    }

    const { id } = input;

    if (id === null || id === undefined || id.length === 0) {
      return false;
    }

    return yield* input.repository.hasCompletedOjt(id);
  });

export const saveStudent = Effect.fn("students.saveStudent")(
  function* saveStudent(input: SaveStudentInput) {
    const creating =
      input.id === null || input.id === undefined || input.id.length === 0;

    yield* authorizeStudent({
      action: creating ? "create" : "update",
      actor: input.actor,
      resource: "student",
      targetId: input.id ?? null,
      targetType: "student",
    });

    const fieldErrors = validateStudentFieldReasons(input);
    const [firstError] = fieldErrors;

    if (firstError !== undefined) {
      return yield* studentValidationError(firstError);
    }

    const repository = yield* StudentsRepository;
    const status = input.status ?? "enrolled";

    const graduationAllowed = yield* isGraduationAllowed({
      id: input.id,
      repository,
      status,
    });

    if (!graduationAllowed) {
      return yield* studentEnrollmentRuleError(
        "Complete the required OJT before marking the student graduated."
      );
    }

    const options = yield* repository.listOptions;
    const program = options.programs.find((row) => row.id === input.programId);

    if (!program) {
      return yield* studentValidationError(
        "choose_the_program_the_student_studies"
      );
    }

    const [yearError] = validateProgramYearReasons(input.yearLevel, program);

    if (yearError !== undefined) {
      return yield* studentValidationError(yearError);
    }

    const sectionCourse = options.sectionCourses.find(
      (row) => row.id === input.sectionCourseId
    );

    if (!sectionCourse) {
      return yield* studentValidationError("choose_a_section_course");
    }

    const problem = sectionProblem(sectionCourse, program.id, input.yearLevel);

    if (problem !== null) {
      return yield* studentValidationError(problem);
    }

    const duplicate = yield* repository.findActiveStudent(input.studentId);

    if (duplicate && duplicate.id !== input.id) {
      return yield* studentConflictError("this_student_id_already_exists");
    }

    const email = input.email.trim().toLowerCase();

    if (email.length > 0) {
      const owner = yield* repository.findStudentByEmail(email);

      if (owner && owner.id !== input.id) {
        return yield* studentConflictError("this_email_is_already_in_use");
      }
    }

    return yield* inStudentTransaction(
      "could_not_save_the_student",
      Effect.gen(function* saveStudentTransaction() {
        const outcome = yield* repository.saveStudent({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          email,
          extensionName: input.extensionName,
          firstName: input.firstName,
          id: input.id ?? null,
          middleName: input.middleName,
          programId: program.id,
          sectionCourseId: sectionCourse.id,
          status,
          studentId: input.studentId.trim(),
          surname: input.surname,
          termId: sectionCourse.termId,
          yearLevel: input.yearLevel,
        });

        yield* recordStudentAudits(
          outcome.auditEvents,
          "could_not_save_the_student"
        );

        return { id: outcome.id };
      })
    );
  }
);
