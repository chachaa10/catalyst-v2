export interface CatalogProgram {
  code: string;
  name: string;
}

export interface CatalogCourse {
  code: string;
  name: string;
  programCode: string;
  defaultMinutes: number;
}

export const DEFAULT_OJT_MINUTES = 18_000;

export const PROGRAMS: readonly CatalogProgram[] = [
  { code: "bsa", name: "BS Accountancy" },
  { code: "bsais", name: "BS Accounting Information System" },
  { code: "bsat", name: "BS Accounting Technology" },
  { code: "bsba", name: "BS Business Administration" },
  { code: "bsce", name: "BS Civil Engineering" },
  { code: "bscrim", name: "BS Criminology" },
  { code: "bael", name: "BA English Language" },
  { code: "bshrm", name: "BS Hotel and Restaurant Management" },
  { code: "bshm", name: "BS Hospitality Management" },
  { code: "bsis", name: "BS Information Systems" },
  { code: "bspsych", name: "BS Psychology" },
  { code: "beed", name: "Bachelor of Elementary Education" },
  { code: "bsed", name: "BS Education" },
  { code: "bped", name: "BS Physical Education" },
] as const;

const COURSE_NAMES: Record<string, string> = {
  OJT1: "On-the-Job Training 1",
  OJT2: "On-the-Job Training 2",
};

export const PRACTICUM_COURSES: readonly CatalogCourse[] = PROGRAMS.flatMap(
  (program) =>
    ["OJT1", "OJT2"].map((code) => ({
      code,
      defaultMinutes: DEFAULT_OJT_MINUTES,
      name: COURSE_NAMES[code] ?? code,
      programCode: program.code,
    }))
);

export const findProgram = (code: string): CatalogProgram | null => {
  const normalized = code.trim().toLowerCase();
  return PROGRAMS.find((program) => program.code === normalized) ?? null;
};

export const coursesForProgram = (programCode: string): CatalogCourse[] => {
  const normalized = programCode.trim().toLowerCase();
  return PRACTICUM_COURSES.filter(
    (course) => course.programCode === normalized
  );
};
