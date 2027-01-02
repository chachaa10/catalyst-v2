import {
  importDigest,
  parseSectionValue,
  parseStudentImport,
} from "@core/modules/students/domain/student-import-file";
import type {
  ImportFormat,
  ParsedSectionValue,
} from "@core/modules/students/domain/student-import-file";
import {
  csvColumns,
  importStatuses,
  studentYearLevels,
} from "@core/modules/students/domain/students";
import type {
  EnrollmentStatus,
  ImportClassificationCounts,
  ImportCommitRow,
  ImportPreview,
  ImportResult,
  ImportRowClassification,
  ImportRowResult,
  ProgramOption,
} from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { graduationProblemForEligibility } from "./graduation";
import { StudentsRepository } from "./ports/students-repository";
import type {
  ActiveStudentRef,
  SectionForTerm,
  TermRef,
} from "./ports/students-repository";
import { studentValidationError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";
import { validateProgramYear, validateStudentFields } from "./validation";

interface RecordRow {
  readonly cells: string[];
  readonly line: number;
}

export interface StudentImportRequest {
  readonly actor: Actor;
  readonly confirmSections?: boolean | undefined;
  readonly content: string | Uint8Array;
  readonly format: ImportFormat;
  readonly previewDigest?: string | undefined;
  readonly releaseAt?: Date | undefined;
  readonly termCode: string;
}

interface ResolvedBatch {
  readonly digest: string;
  readonly newSections: string[];
  readonly rows: ImportRowResult[];
  readonly commitRows: ImportCommitRow[];
  readonly term: TermRef | null;
}

interface ImportLookups {
  readonly activeStudents: ReadonlyMap<string, ActiveStudentRef>;
  readonly emailOwners: ReadonlyMap<string, string>;
  readonly enrollments: ReadonlyMap<string, EnrollmentStatus>;
  readonly graduationEligible: ReadonlyMap<string, boolean>;
  readonly programs: ReadonlyMap<string, ProgramOption>;
  readonly sections: ReadonlyMap<string, SectionForTerm | null>;
}

const sectionLookupKey = (input: {
  programSlug: string;
  sectionName: string;
  termSlug: string;
  yearLevel: number;
}) =>
  `${input.termSlug}|${input.programSlug}|${input.yearLevel}|${input.sectionName}`;

const graduationLookupKey = (input: {
  profileId: string | null;
  programId: string;
  termId: string;
}) => `${input.termId}|${input.programId}|${input.profileId ?? ""}`;

const emptyCounts = () =>
  ({
    duplicate: 0,
    invalid: 0,
    missing_section: 0,
    new: 0,
    returning: 0,
  }) satisfies ImportClassificationCounts;

const countsOf = (rows: readonly ImportRowResult[]) => {
  const counts = emptyCounts();

  for (const row of rows) {
    counts[row.classification] += 1;
  }

  return counts;
};

const statusFor = (classification: ImportRowClassification) => {
  if (classification === "invalid") {
    return "failed" as const;
  }

  if (classification === "duplicate") {
    return "skipped" as const;
  }

  if (classification === "returning") {
    return "updated" as const;
  }

  return "created" as const;
};

const rowOutcome = (
  record: RecordRow,
  studentId: string,
  classification: ImportRowClassification,
  errors: string[],
  newSectionName?: string,
  commit: ImportCommitRow | null = null
) => {
  const result: ImportRowResult = {
    classification,
    errors,
    line: record.line,
    status: statusFor(classification),
    studentId,
  };

  if (newSectionName !== undefined) {
    return {
      commit,
      result: { ...result, newSectionName },
    };
  }

  return { commit, result };
};

const cell = (record: RecordRow, index: number) =>
  record.cells[index]?.trim() ?? "";

const isImportStatus = (value: string): value is EnrollmentStatus =>
  importStatuses.some((status) => status === value);

const parseStatus = (record: RecordRow) => {
  const raw = cell(record, 9).toLowerCase();

  if (raw === "") {
    return "enrolled";
  }

  return isImportStatus(raw) ? raw : null;
};

const identityErrors = (input: {
  email: string;
  existing: ActiveStudentRef;
  firstName: string;
  surname: string;
}) => {
  const errors: string[] = [];
  const { email, existing, firstName, surname } = input;

  if (
    existing.firstName.trim().toLowerCase() !== firstName.trim().toLowerCase()
  ) {
    errors.push("The first name does not match the existing student record.");
  }

  if (existing.surname.trim().toLowerCase() !== surname.trim().toLowerCase()) {
    errors.push("The surname does not match the existing student record.");
  }

  if (
    !existing.email.endsWith("@students.invalid") &&
    email !== "" &&
    existing.email.toLowerCase() !== email.toLowerCase()
  ) {
    errors.push("The email does not match the existing student record.");
  }

  return errors;
};

const resolveRow = (input: {
  lookups: ImportLookups;
  record: RecordRow;
  seen: Set<string>;
  seenEmails: Set<string>;
  term: TermRef;
}) =>
  Effect.gen(function* resolveRowEffect() {
    const { lookups, record, seen, seenEmails, term } = input;
    const studentId = cell(record, 0);
    const email = cell(record, 8).toLowerCase();
    const columnCount = csvColumns.length;

    if (
      record.cells.length !== columnCount &&
      record.cells.length !== columnCount + 1 &&
      record.cells.length !== columnCount + 2
    ) {
      return rowOutcome(record, studentId, "invalid", [
        `The row holds ${record.cells.length} columns. The template holds ${columnCount}.`,
      ]);
    }

    const status = parseStatus(record);

    if (status === null) {
      return rowOutcome(record, studentId, "invalid", [
        "Choose Enrolled, Inactive, Graduated or Withdrawn.",
      ]);
    }

    if (seen.has(studentId)) {
      return rowOutcome(record, studentId, "duplicate", [
        "This student ID appears twice in the file.",
      ]);
    }

    if (email.length > 0 && seenEmails.has(email)) {
      return rowOutcome(record, studentId, "duplicate", [
        "This email appears twice in the file.",
      ]);
    }

    seen.add(studentId);
    seenEmails.add(email);

    return yield* validateRow({
      email,
      lookups,
      record,
      status,
      studentId,
      term,
    });
  });

const lookupRow = (input: {
  email: string;
  lookups: ImportLookups;
  record: RecordRow;
  studentId: string;
}) =>
  Effect.gen(function* lookupRowEffect() {
    const { email, lookups, record, studentId } = input;
    const firstName = cell(record, 1);
    const surname = cell(record, 3);
    const yearLevel = Number(cell(record, 5));

    const errors = validateStudentFields({
      email,
      firstName,
      studentId,
      surname,
      yearLevel,
    });

    const program = lookups.programs.get(cell(record, 6)) ?? null;

    if (program === null) {
      errors.push("The program is not known.");
    } else {
      errors.push(...validateProgramYear(yearLevel, program));
    }

    const parsedSection =
      program === null ? null : parseSectionValue(cell(record, 7), program);

    if (parsedSection !== null && !parsedSection.ok) {
      errors.push(parsedSection.reason);
    }

    const existing = lookups.activeStudents.get(studentId) ?? null;

    const emailOwnerEmail =
      email.length > 0 ? lookups.emailOwners.get(email) : undefined;
    const emailOwner =
      emailOwnerEmail === undefined ? null : { id: emailOwnerEmail };

    errors.push(...emailOwnerErrors(emailOwner, existing));

    if (existing !== null && parsedSection !== null && parsedSection.ok) {
      errors.push(...identityErrors({ email, existing, firstName, surname }));
    }

    return {
      errors,
      existing,
      firstName,
      parsedSection,
      program,
      surname,
      yearLevel,
    };
  });

const emailOwnerErrors = (
  emailOwner: { id: string } | null,
  existing: ActiveStudentRef | null
) =>
  emailOwner !== null && emailOwner.id !== existing?.id
    ? ["This email is already in use."]
    : [];

const collectErrors = (input: {
  term: TermRef;
  email: string;
  lookups: ImportLookups;
  record: RecordRow;
  status: EnrollmentStatus;
  studentId: string;
}) =>
  Effect.gen(function* collectErrorsEffect() {
    const found = yield* lookupRow(input);

    if (input.status === "graduated" && found.program !== null) {
      const eligible =
        input.lookups.graduationEligible.get(
          graduationLookupKey({
            profileId: found.existing?.id ?? null,
            programId: found.program.id,
            termId: input.term.slug,
          })
        ) ?? false;
      const message = yield* graduationProblemForEligibility({
        date: cell(input.record, 10),
        eligible,
      });

      if (message !== null) {
        found.errors.push(message);
      }
    }

    return found;
  });

const commitOutcome = (input: {
  email: string;
  existing: ActiveStudentRef | null;
  firstName: string;
  parsedSection: {
    ok: true;
    section: ParsedSectionValue;
  };
  program: ProgramOption;
  record: RecordRow;
  section: { id: string } | null;
  status: EnrollmentStatus;
  studentId: string;
  surname: string;
  term: TermRef;
  yearLevel: number;
}) => {
  const {
    email,
    existing,
    firstName,
    parsedSection,
    program,
    record,
    section,
    status,
    studentId,
    surname,
    term,
    yearLevel,
  } = input;

  const newSection =
    section === null
      ? {
          generatedName: parsedSection.section.name,
          letter: parsedSection.section.letter,
          programId: program.id,
          termId: term.slug,
          yearLevel,
        }
      : null;

  const commit: ImportCommitRow = {
    graduationDate: cell(record, 10),
    email,
    existingProfileId: existing?.id ?? null,
    extensionName: cell(record, 4),
    firstName,
    line: record.line,
    middleName: cell(record, 2),
    newSection,
    programId: program.id,
    sectionId: section?.id ?? "",
    status,
    studentId,
    surname,
    termId: term.slug,
    yearLevel,
  };

  let classification: ImportRowClassification = "new";

  if (newSection !== null) {
    classification = "missing_section";
  } else if (existing !== null) {
    classification = "returning";
  }

  const reasons =
    newSection === null
      ? []
      : [`Section ${newSection.generatedName} will be created.`];

  return rowOutcome(
    record,
    studentId,
    classification,
    reasons,
    newSection?.generatedName,
    commit
  );
};

const validateRow = (input: {
  email: string;
  lookups: ImportLookups;
  record: RecordRow;
  status: EnrollmentStatus;
  studentId: string;
  term: TermRef;
}) =>
  Effect.gen(function* validateRowEffect() {
    const { email, lookups, record, status, studentId, term } = input;
    const found = yield* collectErrors(input);

    const {
      errors,
      existing,
      firstName,
      parsedSection,
      program,
      surname,
      yearLevel,
    } = found;

    if (
      errors.length > 0 ||
      program === null ||
      parsedSection === null ||
      !parsedSection.ok
    ) {
      return rowOutcome(record, studentId, "invalid", errors);
    }

    const section =
      lookups.sections.get(
        sectionLookupKey({
          programSlug: program.id,
          sectionName: parsedSection.section.name,
          termSlug: term.slug,
          yearLevel,
        })
      ) ?? null;

    if (existing !== null) {
      const duplicateEnrollment = lookups.enrollments.get(existing.id) ?? null;

      if (duplicateEnrollment !== null && status !== "graduated") {
        return rowOutcome(record, studentId, "duplicate", [
          "The student is already enrolled in this term.",
        ]);
      }
    }

    return commitOutcome({
      email,
      existing,
      firstName,
      parsedSection,
      program,
      record,
      section,
      status,
      studentId,
      surname,
      term,
      yearLevel,
    });
  });

const resolveBatch = (input: StudentImportRequest) =>
  Effect.gen(function* resolveBatchEffect() {
    yield* authorizeStudent({
      action: "import",
      actor: input.actor,
      resource: "student",
      targetType: "student",
    });

    const parsed = parseStudentImport({
      content: input.content,
      format: input.format,
    });

    if (!parsed.ok) {
      return yield* studentValidationError(parsed.reason);
    }

    const repository = yield* StudentsRepository;
    const term = yield* repository.findTerm(input.termCode);

    const digest = importDigest({
      content: input.content,
      format: input.format,
      termCode: input.termCode,
    });

    if (term === null) {
      return {
        digest,
        newSections: [],
        rows: [],
        commitRows: [],
        term: null,
      } satisfies ResolvedBatch;
    }

    const programLookups = yield* repository.findPrograms(
      parsed.records.map((record) => cell(record, 6))
    );
    const programs = new Map<string, ProgramOption>();

    for (const entry of programLookups) {
      if (!programs.has(entry.code)) {
        programs.set(entry.code, entry.program);
      }
    }

    const activeLookups = yield* repository.findActiveStudents(
      parsed.records.map((record) => cell(record, 0))
    );
    const activeStudents = new Map<string, ActiveStudentRef>();

    for (const entry of activeLookups) {
      if (!activeStudents.has(entry.studentId)) {
        activeStudents.set(entry.studentId, entry.student);
      }
    }

    const emailLookups = yield* repository.findStudentsByEmails(
      parsed.records.map((record) => cell(record, 8).toLowerCase())
    );
    const emailOwners = new Map<string, string>();

    for (const entry of emailLookups) {
      if (!emailOwners.has(entry.email)) {
        emailOwners.set(entry.email, entry.id);
      }
    }

    const sectionQueries: {
      programSlug: string;
      sectionName: string;
      termSlug: string;
      yearLevel: number;
    }[] = [];
    const graduationQueries = new Map<
      string,
      {
        profileId: string | null;
        programId: string;
        termId: string;
      }
    >();
    const existingProfileIds: string[] = [];

    for (const record of parsed.records) {
      const studentId = cell(record, 0);
      const existing = activeStudents.get(studentId);

      if (existing !== undefined) {
        existingProfileIds.push(existing.id);
      }

      const program = programs.get(cell(record, 6));

      if (program === undefined) {
        continue;
      }

      const parsedSection = parseSectionValue(cell(record, 7), program);
      const yearLevel = Number(cell(record, 5));

      if (
        parsedSection.ok &&
        studentYearLevels.some((level) => level === yearLevel)
      ) {
        sectionQueries.push({
          programSlug: program.id,
          sectionName: parsedSection.section.name,
          termSlug: term.slug,
          yearLevel,
        });
      }

      if (parseStatus(record) === "graduated") {
        const query = {
          profileId: existing?.id ?? null,
          programId: program.id,
          termId: term.slug,
        };

        graduationQueries.set(graduationLookupKey(query), query);
      }
    }

    const sectionResults =
      yield* repository.findSectionsForTermBatch(sectionQueries);
    const sections = new Map<string, SectionForTerm | null>();

    for (const [index, query] of sectionQueries.entries()) {
      const key = sectionLookupKey(query);

      if (!sections.has(key)) {
        sections.set(key, sectionResults[index] ?? null);
      }
    }

    const enrollmentLookups = yield* repository.findEnrollmentsInTermBatch({
      profileIds: existingProfileIds,
      termSlug: term.slug,
    });
    const enrollments = new Map<string, EnrollmentStatus>();

    for (const entry of enrollmentLookups) {
      if (!enrollments.has(entry.profileId)) {
        enrollments.set(entry.profileId, entry.status);
      }
    }

    const graduationQueryList = [...graduationQueries.entries()];
    const graduationResults = yield* repository.canGraduateBatch(
      graduationQueryList.map((entry) => entry[1])
    );
    const graduationEligible = new Map<string, boolean>();

    for (const [index, entry] of graduationQueryList.entries()) {
      graduationEligible.set(entry[0], graduationResults[index] ?? false);
    }

    const lookups: ImportLookups = {
      activeStudents,
      emailOwners,
      enrollments,
      graduationEligible,
      programs,
      sections,
    };

    const seen = new Set<string>();
    const seenEmails = new Set<string>();
    const rows: ImportRowResult[] = [];
    const commitRows: ImportCommitRow[] = [];
    const newSections = new Set<string>();

    for (const record of parsed.records) {
      const resolved = yield* resolveRow({
        lookups,
        record,
        seen,
        seenEmails,
        term,
      });

      rows.push(resolved.result);

      if (resolved.commit !== null) {
        commitRows.push(resolved.commit);

        if (resolved.commit.newSection !== null) {
          newSections.add(resolved.commit.newSection.generatedName);
        }
      }
    }

    return {
      digest,
      newSections: [...newSections].toSorted(),
      rows,
      commitRows,
      term,
    } satisfies ResolvedBatch;
  });

const rejectedResult = (input: {
  batch: ResolvedBatch;
  gateReason: string;
}) => {
  const classifications = countsOf(input.batch.rows);

  return {
    activationJobs: 0,
    classifications,
    committed: false,
    created: classifications.new + classifications.missing_section,
    failed: classifications.invalid,
    gateReason: input.gateReason,
    newSections: input.batch.newSections,
    rows: input.batch.rows,
    sectionsCreated: [],
    skipped: classifications.duplicate,
    updated: classifications.returning,
  } satisfies ImportResult;
};

export const previewStudentImport = Effect.fn("students.previewStudentImport")(
  function* previewStudentImport(input: StudentImportRequest) {
    const batch = yield* resolveBatch(input);
    const classifications = countsOf(batch.rows);

    const valid =
      classifications.new +
      classifications.returning +
      classifications.missing_section;

    const gateReason = batch.term === null ? "Select the academic term." : null;

    return {
      classifications,
      digest: batch.digest,
      failed: classifications.invalid + classifications.duplicate,
      gateReason,
      newSections: batch.newSections,
      requiresSectionConfirmation: batch.newSections.length > 0,
      rows: batch.rows,
      termCode: input.termCode,
      valid,
    } satisfies ImportPreview;
  }
);

export const importStudents = Effect.fn("students.importStudents")(
  function* importStudents(input: StudentImportRequest) {
    const batch = yield* resolveBatch(input);

    if (batch.term === null) {
      return rejectedResult({
        batch,
        gateReason: "Select the academic term.",
      });
    }

    if (
      input.previewDigest === undefined ||
      input.previewDigest !== batch.digest
    ) {
      return rejectedResult({
        batch,
        gateReason:
          "The file or term changed since the preview. Preview again before saving.",
      });
    }

    const classifications = countsOf(batch.rows);

    if (classifications.invalid > 0 || classifications.duplicate > 0) {
      return rejectedResult({
        batch,
        gateReason:
          "Correct every invalid or duplicate row before saving this batch.",
      });
    }

    if (batch.newSections.length > 0 && input.confirmSections !== true) {
      return rejectedResult({
        batch,
        gateReason: "Confirm the new sections before saving this batch.",
      });
    }

    const saved = yield* inStudentTransaction(
      "could_not_save_the_import_rows",
      Effect.gen(function* saveImportBatchTransaction() {
        const repository = yield* StudentsRepository;

        const result = yield* repository.saveImportBatch({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          releaseAt: input.releaseAt ?? null,
          rows: batch.commitRows,
        });

        yield* recordStudentAudits(
          result.auditEvents,
          "could_not_save_the_import_rows"
        );

        return result;
      })
    );

    return {
      activationJobs: saved.activationJobs,
      classifications,
      committed: true,
      created: classifications.new + classifications.missing_section,
      failed: 0,
      gateReason: null,
      newSections: batch.newSections,
      rows: batch.rows,
      sectionsCreated: saved.sectionsCreated,
      skipped: 0,
      updated: classifications.returning,
    } satisfies ImportResult;
  }
);
