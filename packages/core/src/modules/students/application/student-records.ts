import { recordSensitiveRead } from "@core/modules/audit/audit.public";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import {
  conflictError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { validateProgramYear, validateStudentFields } from "./validation";

const viewerOf = (actor: Actor) => ({
  companyId: actor.scopeType === "company" ? actor.scopeId : null,
  role: actor.role,
  userId: actor.userId,
});

export const listStudents = Effect.fn("students.listStudents")(
  function* listStudents(input: { actor: Actor }) {
    yield* authorize({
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
    yield* authorize({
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
      return yield* notFoundError("Student not found.");
    }

    yield* recordSensitiveRead({
      actor: input.actor,
      read: "student_record",
      targetId: input.id,
      targetType: "student",
    });

    return student;
  }
);

export const listStudentOptions = Effect.fn("students.listStudentOptions")(
  function* listStudentOptions(input: { actor: Actor }) {
    yield* authorize({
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
    return "The section course must belong to the program.";
  }

  if (sectionCourse.yearLevel !== yearLevel) {
    return "The section year must match the student year.";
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
  studentId: string;
  surname: string;
  yearLevel: number;
}

export const saveStudent = Effect.fn("students.saveStudent")(
  function* saveStudent(input: SaveStudentInput) {
    const creating =
      input.id === null || input.id === undefined || input.id.length === 0;

    yield* authorize({
      action: creating ? "create" : "update",
      actor: input.actor,
      resource: "student",
      targetId: input.id ?? null,
      targetType: "student",
    });

    const fieldErrors = validateStudentFields(input);
    const [firstError] = fieldErrors;

    if (firstError !== undefined && firstError.length > 0) {
      return yield* validationError(firstError);
    }

    const repository = yield* StudentsRepository;
    const options = yield* repository.listOptions;
    const program = options.programs.find((row) => row.id === input.programId);

    if (!program) {
      return yield* validationError("Choose the program the student studies.");
    }

    const [yearError] = validateProgramYear(input.yearLevel, program);

    if (yearError !== undefined && yearError.length > 0) {
      return yield* validationError(yearError);
    }

    const sectionCourse = options.sectionCourses.find(
      (row) => row.id === input.sectionCourseId
    );

    if (!sectionCourse) {
      return yield* validationError("Choose a section course.");
    }

    const problem = sectionProblem(sectionCourse, program.id, input.yearLevel);

    if (problem !== null) {
      return yield* validationError(problem);
    }

    const duplicate = yield* repository.findActiveStudent(input.studentId);

    if (duplicate && duplicate.id !== input.id) {
      return yield* conflictError("This student ID already exists.");
    }

    const email = input.email.trim().toLowerCase();

    if (email.length > 0) {
      const owner = yield* repository.findStudentByEmail(email);

      if (owner && owner.id !== input.id) {
        return yield* conflictError("This email belongs to another student.");
      }
    }

    return yield* repository.saveStudent({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      email,
      extensionName: input.extensionName,
      firstName: input.firstName,
      id: input.id ?? null,
      middleName: input.middleName,
      programId: program.id,
      sectionCourseId: sectionCourse.id,
      studentId: input.studentId.trim(),
      surname: input.surname,
      termId: sectionCourse.termId,
      yearLevel: input.yearLevel,
    });
  }
);
