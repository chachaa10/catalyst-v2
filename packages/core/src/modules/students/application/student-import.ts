import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import type { AppError } from "../../../shared/errors";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type {
  CsvRecord,
  ImportPreview,
  ImportResult,
  ImportRowResult,
  ImportSaveRow,
  ProgramOption,
  SectionCourseOption,
} from "../domain/students";
import {
  csvColumns,
  parseStudentCsv,
  splitSectionCourse,
} from "../domain/students";
import type { StudentsRepositoryShape } from "./ports/students-repository";
import { StudentsRepository } from "./ports/students-repository";
import { validateProgramYear, validateStudentFields } from "./validation";

const cell = (record: CsvRecord, index: number) =>
  record.cells[index]?.trim() ?? "";

interface RowOutcome {
  result: ImportRowResult;
  row: ImportSaveRow | null;
}

const failedRow = (
  record: CsvRecord,
  studentId: string,
  errors: string[],
  status: ImportRowResult["status"] = "failed"
): RowOutcome => ({
  result: { errors, line: record.line, status, studentId },
  row: null,
});

const resolveSectionCourse = (
  repository: StudentsRepositoryShape,
  record: CsvRecord,
  program: ProgramOption | null,
  yearLevel: number,
  errors: string[]
): Effect.Effect<SectionCourseOption | null, AppError> =>
  Effect.gen(function* resolveSectionCourseEffect() {
    const codes = splitSectionCourse(cell(record, 7));
    if (!codes) {
      errors.push("Enter the section course as SECTION COURSE.");
      return null;
    }
    if (!program) {
      return null;
    }
    const found = yield* repository.findSectionCourse({
      courseCode: codes.courseCode,
      programId: program.id,
      sectionCode: codes.sectionCode,
    });
    if (!found) {
      errors.push("The section course is not open.");
      return null;
    }
    if (found.yearLevel !== yearLevel) {
      errors.push("The section year must match the student year.");
    }
    return found;
  });

const resolveExisting = (
  repository: StudentsRepositoryShape,
  studentId: string,
  email: string,
  errors: string[]
): Effect.Effect<{ id: string; userId: string | null } | null, AppError> =>
  Effect.gen(function* resolveExistingEffect() {
    const existing = yield* repository.findActiveStudent(studentId);
    if (existing) {
      const live = yield* repository.countLivePlacements(existing.id);
      if (live > 0) {
        errors.push("The student holds a live placement.");
      }
    }
    if (email.length > 0) {
      const owner = yield* repository.findStudentByEmail(email);
      if (owner && owner.id !== existing?.id) {
        errors.push("This email belongs to another student.");
      }
    }
    return existing;
  });

/** Validate one CSV row against the programs, the sections, and the records. */
const resolveRow = (
  repository: StudentsRepositoryShape,
  record: CsvRecord,
  seen: Set<string>
): Effect.Effect<RowOutcome, AppError> =>
  Effect.gen(function* resolveRowEffect() {
    const studentId = cell(record, 0);
    if (record.cells.length !== csvColumns.length) {
      return failedRow(record, studentId, [
        `The row holds ${record.cells.length} columns. The template holds 9.`,
      ]);
    }
    if (seen.has(studentId)) {
      return failedRow(
        record,
        studentId,
        ["This student ID appears twice in the file."],
        "skipped"
      );
    }
    seen.add(studentId);

    const email = cell(record, 8).toLowerCase();
    const yearLevel = Number(cell(record, 5));
    const errors = validateStudentFields({
      email,
      firstName: cell(record, 1),
      studentId,
      surname: cell(record, 3),
      yearLevel,
    });

    const program = yield* repository.findProgram(cell(record, 6));
    if (program) {
      errors.push(...validateProgramYear(yearLevel, program));
    } else {
      errors.push("The program is not known.");
    }

    const sectionCourse = yield* resolveSectionCourse(
      repository,
      record,
      program,
      yearLevel,
      errors
    );
    const existing = yield* resolveExisting(
      repository,
      studentId,
      email,
      errors
    );

    if (errors.length > 0 || !program || !sectionCourse) {
      return failedRow(record, studentId, errors);
    }

    return {
      result: {
        errors: [],
        line: record.line,
        status: existing ? "updated" : "created",
        studentId,
      },
      row: {
        email,
        existingProfileId: existing?.id ?? null,
        extensionName: cell(record, 4),
        firstName: cell(record, 1),
        line: record.line,
        middleName: cell(record, 2),
        programId: program.id,
        sectionCourseId: sectionCourse.id,
        studentId,
        surname: cell(record, 3),
        termId: sectionCourse.termId,
        yearLevel,
      },
    };
  });

const resolveRows = (
  repository: StudentsRepositoryShape,
  records: CsvRecord[]
): Effect.Effect<
  { results: ImportRowResult[]; rows: ImportSaveRow[] },
  AppError
> =>
  Effect.gen(function* resolveRowsEffect() {
    const seen = new Set<string>();
    const results: ImportRowResult[] = [];
    const rows: ImportSaveRow[] = [];
    for (const record of records) {
      const outcome = yield* resolveRow(repository, record, seen);
      results.push(outcome.result);
      if (outcome.row) {
        rows.push(outcome.row);
      }
    }
    return { results, rows };
  });

const countStatus = (results: ImportRowResult[], status: string) =>
  results.filter((row) => row.status === status).length;

export const previewStudentImport = Effect.fn("students.previewStudentImport")(
  function* previewStudentImport(input: { actor: Actor; csv: string }) {
    yield* authorize({
      action: "import",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const parsed = parseStudentCsv(input.csv);
    if (!parsed.ok) {
      return yield* validationError(parsed.error);
    }
    const repository = yield* StudentsRepository;
    const { results } = yield* resolveRows(repository, parsed.records);
    const valid =
      countStatus(results, "created") + countStatus(results, "updated");
    return {
      failed: results.length - valid,
      rows: results,
      valid,
    } satisfies ImportPreview;
  }
);

/** Save the valid rows with no account. The account waits for the batch. */
export const importStudents = Effect.fn("students.importStudents")(
  function* importStudents(input: { actor: Actor; csv: string }) {
    yield* authorize({
      action: "import",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const parsed = parseStudentCsv(input.csv);
    if (!parsed.ok) {
      return yield* validationError(parsed.error);
    }
    const repository = yield* StudentsRepository;
    const { results, rows } = yield* resolveRows(repository, parsed.records);
    if (rows.length > 0) {
      yield* repository.saveImportRows({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        rows,
      });
    }
    return {
      created: countStatus(results, "created"),
      failed: countStatus(results, "failed"),
      rows: results,
      skipped: countStatus(results, "skipped"),
      updated: countStatus(results, "updated"),
    } satisfies ImportResult;
  }
);
