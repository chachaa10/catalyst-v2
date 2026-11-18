/**
 * The student form holds nine fields. The CSV template holds the same nine.
 * The field order is the contract for the import file.
 */
export const studentFieldNames = [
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

export const csvColumns = studentFieldNames;

export const maxCsvBytes = 5 * 1024 * 1024;

export const studentIdPattern = /^[0-9]{8}$/u;

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export const studentYearLevels = [3, 4] as const;

export const dataRequestTypes = ["access", "correction", "deletion"] as const;

export type DataRequestType = (typeof dataRequestTypes)[number];

export interface CsvRecord {
  cells: string[];
  line: number;
}

export type CsvParseResult =
  | { readonly ok: true; readonly records: CsvRecord[] }
  | { readonly ok: false; readonly error: string };

const BOM = /^\uFEFF/u;

const splitLine = (line: string): string[] => {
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

/** Read the CSV text. A bad header or an empty file stops the import. */
export const parseStudentCsv = (text: string): CsvParseResult => {
  const lines = text
    .replace(BOM, "")
    .split(/\r?\n/u)
    .filter((line) => line.trim().length > 0);
  const [header, ...body] = lines;
  if (!header) {
    return { error: "The file holds no row.", ok: false };
  }
  const headerCells = splitLine(header).map((cell) => cell.toLowerCase());
  const matches = headerCells.every(
    (cell, index) => cell === csvColumns[index]?.toLowerCase()
  );
  if (headerCells.length !== csvColumns.length || !matches) {
    return { error: "The header does not match the template.", ok: false };
  }
  if (body.length === 0) {
    return { error: "The file holds no row.", ok: false };
  }
  return {
    ok: true,
    records: body.map((line, index) => ({
      cells: splitLine(line),
      line: index + 2,
    })),
  };
};

/** Split `SECTION COURSE` or `SECTION/COURSE` into the two codes. */
export const splitSectionCourse = (
  value: string
): { courseCode: string; sectionCode: string } | null => {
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
    ? { courseCode, sectionCode }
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

export interface StudentDetail extends StudentRow {
  extensionName: string;
  firstName: string;
  middleName: string;
  programId: string;
  surname: string;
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

/** The resolved record that the repository writes. */
export interface SaveStudentRecord {
  actorId: string;
  actorRole: string;
  email: string;
  extensionName: string;
  firstName: string;
  id: string | null;
  middleName: string;
  programId: string;
  sectionCourseId: string;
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
  studentId: string;
  surname: string;
  termId: string;
  yearLevel: number;
}

export type ImportRowStatus = "created" | "updated" | "failed" | "skipped";

export interface ImportRowResult {
  errors: string[];
  line: number;
  status: ImportRowStatus;
  studentId: string;
}

export interface ImportPreview {
  failed: number;
  rows: ImportRowResult[];
  valid: number;
}

export interface ImportResult {
  created: number;
  failed: number;
  rows: ImportRowResult[];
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

export interface StudentAccountCreated {
  email: string;
  name: string;
  password: string;
  profileId: string;
  studentId: string;
}

export interface StudentAccountSkipped {
  profileId: string;
  reason: string;
  studentId: string;
}

export interface StudentAccountBatch {
  created: StudentAccountCreated[];
  skipped: StudentAccountSkipped[];
}

export interface NewStudentAccount {
  email: string;
  name: string;
  password: string;
  profileId: string;
  programId: string;
  studentId: string;
}

export interface DataRequestRow {
  actionTaken: string | null;
  createdAt: Date;
  decision: string | null;
  details: string;
  id: string;
  status: "submitted" | "approved" | "rejected";
  type: DataRequestType;
}
