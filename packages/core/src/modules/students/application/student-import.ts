import type {
  CsvRecord,
  ImportPreview,
  ImportResult,
  ImportRowResult,
  ImportSaveRow,
  ProgramOption,
} from "@core/modules/students/domain/students";
import {
  csvColumns,
  parseStudentCsv,
  splitSectionCourse,
} from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentValidationError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";
import { validateProgramYear, validateStudentFields } from "./validation";

type StudentsRepositoryContract = Parameters<typeof StudentsRepository.of>[0];

const cell = (record: CsvRecord, index: number) =>
  record.cells[index]?.trim() ?? "";

const failedRow = (
  record: CsvRecord,
  studentId: string,
  errors: string[],
  status: ImportRowResult["status"] = "failed"
) => ({
  result: { errors, line: record.line, status, studentId },
  row: null,
});

const resolveSectionCourse = (
  repository: StudentsRepositoryContract,
  record: CsvRecord,
  program: ProgramOption | null,
  yearLevel: number,
  errors: string[]
) =>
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
  repository: StudentsRepositoryContract,
  studentId: string,
  email: string,
  errors: string[]
) =>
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
        errors.push("This email is already in use.");
      }
    }

    return existing;
  });

const duplicateFailure = (
  record: CsvRecord,
  studentId: string,
  email: string,
  seen: Set<string>,
  seenEmails: Set<string>
) => {
  if (seen.has(studentId)) {
    return failedRow(
      record,
      studentId,
      ["This student ID appears twice in the file."],
      "skipped"
    );
  }

  if (email.length > 0 && seenEmails.has(email)) {
    return failedRow(
      record,
      studentId,
      ["This email appears twice in the file."],
      "skipped"
    );
  }

  return null;
};

const resolveRow = (
  repository: StudentsRepositoryContract,
  record: CsvRecord,
  seen: Set<string>,
  seenEmails: Set<string>
) =>
  Effect.gen(function* resolveRowEffect() {
    const studentId = cell(record, 0);

    if (record.cells.length !== csvColumns.length) {
      return failedRow(record, studentId, [
        `The row holds ${record.cells.length} columns. The template holds 9.`,
      ]);
    }

    const email = cell(record, 8).toLowerCase();

    const duplicate = duplicateFailure(
      record,
      studentId,
      email,
      seen,
      seenEmails
    );

    if (duplicate) {
      return duplicate;
    }

    seen.add(studentId);
    seenEmails.add(email);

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
      } satisfies ImportRowResult,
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
  repository: StudentsRepositoryContract,
  records: CsvRecord[]
) =>
  Effect.gen(function* resolveRowsEffect() {
    const seen = new Set<string>();
    const seenEmails = new Set<string>();
    const results: ImportRowResult[] = [];
    const rows: ImportSaveRow[] = [];

    for (const record of records) {
      const outcome = yield* resolveRow(repository, record, seen, seenEmails);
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
    yield* authorizeStudent({
      action: "import",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const parsed = parseStudentCsv(input.csv);

    if (!parsed.ok) {
      return yield* studentValidationError(parsed.reason);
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

export const importStudents = Effect.fn("students.importStudents")(
  function* importStudents(input: { actor: Actor; csv: string }) {
    yield* authorizeStudent({
      action: "import",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });
    const parsed = parseStudentCsv(input.csv);

    if (!parsed.ok) {
      return yield* studentValidationError(parsed.reason);
    }

    const repository = yield* StudentsRepository;
    const { results, rows } = yield* resolveRows(repository, parsed.records);

    if (rows.length > 0) {
      yield* inStudentTransaction(
        "could_not_save_the_import_rows",
        Effect.gen(function* saveImportRowsTransaction() {
          const auditEvents = yield* repository.saveImportRows({
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            rows,
          });

          yield* recordStudentAudits(
            auditEvents,
            "could_not_save_the_import_rows"
          );
        })
      );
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
