export const csvColumns = [
  "studentId",
  "firstName",
  "middleName",
  "surname",
  "extensionName",
  "yearLevel",
  "program",
  "sectionCourse",
  "email",
] as const;

export const maxCsvBytes = 5 * 1024 * 1024;

export const studentIdPattern = /^[0-9]{8}$/u;

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export const studentYearLevels = [3, 4] as const;

export const importStatuses = [
  "enrolled",
  "inactive",
  "graduated",
  "withdrawn",
] as const;

export type EnrollmentStatus = (typeof importStatuses)[number];

export type ImportRowClassification =
  | "new"
  | "returning"
  | "invalid"
  | "duplicate"
  | "missing_section";

export interface CsvRecord {
  cells: string[];
  line: number;
}

export type CsvParseFailureReason =
  | "the_file_holds_no_row"
  | "the_header_does_not_match_the_template";

export type CsvParseResult =
  | { readonly ok: true; readonly records: CsvRecord[] }
  | {
      readonly ok: false;
      readonly error: string;
      readonly reason: CsvParseFailureReason;
    };

const BOM = /^\uFEFF/u;

const splitLine = (line: string) => {
  const cells: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }

  cells.push(value.trim());

  return cells;
};

export const parseStudentCsv = (text: string) => {
  const lines = text
    .replace(BOM, "")
    .split(/\r?\n/u)
    .filter((line) => line.trim().length > 0);

  const [header, ...body] = lines;

  if (header === undefined || header === "") {
    return {
      error: "The file holds no row.",
      ok: false,
      reason: "the_file_holds_no_row",
    } satisfies CsvParseResult;
  }

  const headerCells = splitLine(header).map((cell) => cell.toLowerCase());

  const matches = headerCells.every(
    (cell, index) => cell === csvColumns[index]?.toLowerCase()
  );

  if (headerCells.length !== csvColumns.length || !matches) {
    return {
      error: "The header does not match the template.",
      ok: false,
      reason: "the_header_does_not_match_the_template",
    } satisfies CsvParseResult;
  }

  if (body.length === 0) {
    return {
      error: "The file holds no row.",
      ok: false,
      reason: "the_file_holds_no_row",
    } satisfies CsvParseResult;
  }

  return {
    ok: true,
    records: body.map((line, index) => ({
      cells: splitLine(line),
      line: index + 2,
    })),
  } satisfies CsvParseResult;
};

export const splitSectionCourse = (value: string) => {
  const parts = value
    .trim()
    .split(/[\s/]+/u)
    .filter(Boolean);

  if (parts.length < 2) {
    return null;
  }

  const courseCode = parts.at(-1) ?? "";
  const sectionCode = parts.slice(0, -1).join(" ");

  return sectionCode.length > 0 && courseCode.length > 0
    ? ({ courseCode, sectionCode } satisfies {
        courseCode: string;
        sectionCode: string;
      })
    : null;
};

export type AccountState = "active" | "deactivated" | "none";

export type PlacementState = "active" | "completed" | "ended" | "none";

export interface StudentRow {
  accountState: AccountState;
  email: string;
  id: string;
  name: string;
  placementState: PlacementState;
  programCode: string;
  sectionCode: string;
  sectionCourse: string;
  sectionCourseId: string;
  studentId: string;
  userId: string | null;
  yearLevel: number;
}

export interface StudentPage {
  page: number;
  pageCount: number;
  rows: StudentRow[];
  size: number;
  total: number;
}

export interface StudentListInput {
  page: number;
  search: string;
  size: number;
}

export interface StudentDetail extends StudentRow {
  graduationDate: string | null;
  enrollmentStatus: EnrollmentStatus;
  extensionName: string;
  firstName: string;
  middleName: string;
  programId: string;
  surname: string;
}

export const studentIdentityCorrectionFields = [
  "givenName",
  "middleName",
  "surname",
  "extensionName",
  "studentId",
  "email",
] as const;

export type StudentIdentityCorrectionField =
  (typeof studentIdentityCorrectionFields)[number];

export const studentIdentityCorrectionLabels: Record<
  StudentIdentityCorrectionField,
  string
> = {
  email: "Email",
  extensionName: "Extension name",
  givenName: "First name",
  middleName: "Middle name",
  studentId: "Student ID",
  surname: "Surname",
};

export interface StudentIdentityChange {
  field: StudentIdentityCorrectionField;
  from: string;
  label: string;
  to: string;
}

export interface ProgramOption {
  code: string;
  id: string;
  name: string;
  ojtStartYear: number;
}

export interface SectionCourseOption {
  courseCode: string;
  id: string;
  programId: string;
  sectionCode: string;
  termId: string;
  yearLevel: number;
}

export interface StudentOptions {
  institutionId: string;
  programs: ProgramOption[];
  sectionCourses: SectionCourseOption[];
}

export interface StudentEmailVerificationRecord {
  createdAt: Date;
  expiresAt: Date;
  identifier: string;
  value: string;
}

export interface StudentIdentityCorrection {
  changes: readonly StudentIdentityChange[];
  emailVerification?: StudentEmailVerificationRecord | undefined;
  reason: string;
  source: string;
}

export interface SaveStudentRecord {
  actorId: string;
  actorRole: string;
  email: string;
  extensionName: string;
  firstName: string;
  id: string | null;
  identityCorrection?: StudentIdentityCorrection | undefined;
  middleName: string;
  programId: string;
  sectionCourseId: string;
  graduationDate?: string | undefined;
  status: EnrollmentStatus;
  studentId: string;
  surname: string;
  termId: string;
  yearLevel: number;
}

export interface ImportSaveRow {
  email: string;
  existingProfileId: string | null;
  extensionName: string;
  firstName: string;
  line: number;
  middleName: string;
  programId: string;
  sectionCourseId: string;
  graduationDate?: string | undefined;
  status: EnrollmentStatus;
  studentId: string;
  surname: string;
  termId: string;
  yearLevel: number;
}

export interface ImportCommitRow {
  email: string;
  existingProfileId: string | null;
  extensionName: string;
  firstName: string;
  line: number;
  middleName: string;
  newSection: {
    generatedName: string;
    letter: string;
    programId: string;
    termId: string;
    yearLevel: number;
  } | null;
  programId: string;
  sectionId: string;
  graduationDate?: string | undefined;
  status: EnrollmentStatus;
  studentId: string;
  surname: string;
  termId: string;
  yearLevel: number;
}

export type ImportRowStatus = "created" | "updated" | "failed" | "skipped";

export interface ImportRowResult {
  classification: ImportRowClassification;
  errors: string[];
  line: number;
  newSectionName?: string | undefined;
  status: ImportRowStatus;
  studentId: string;
}

export type ImportClassificationCounts = Record<
  ImportRowClassification,
  number
>;

export interface ImportPreview {
  classifications: ImportClassificationCounts;
  digest: string;
  failed: number;
  gateReason: string | null;
  newSections: string[];
  requiresSectionConfirmation: boolean;
  rows: ImportRowResult[];
  termCode: string;
  valid: number;
}

export interface ImportResult {
  activationJobs: number;
  classifications: ImportClassificationCounts;
  committed: boolean;
  created: number;
  failed: number;
  gateReason: string | null;
  newSections: string[];
  rows: ImportRowResult[];
  sectionsCreated: string[];
  skipped: number;
  updated: number;
}

export interface StudentAccountCandidate {
  email: string | null;
  hasAccount: boolean;
  name: string;
  profileId: string;
  programId: string;
  studentId: string;
}

export type StudentAccountCreated = Omit<
  StudentAccountCandidate,
  "email" | "hasAccount" | "programId"
> & {
  email: string;
};

export interface StudentAccountSkipped {
  profileId: string;
  reason: string;
  studentId: string;
}

export interface StudentAccountBatch {
  created: StudentAccountCreated[];
  skipped: StudentAccountSkipped[];
}

export type NewStudentAccount = StudentAccountCreated & {
  programId: string;
  releaseAt: Date | null;
};
