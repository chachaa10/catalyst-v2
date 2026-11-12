export interface CatalogProgram {
  code: string;
  name: string;
  ojtStartYear: 3 | 4;
}

export interface CatalogCourse {
  code: string;
  name: string;
  programCode: string;
  defaultMinutes: number;
}

export const DEFAULT_OJT_MINUTES = 18_000;

export const PROGRAMS: readonly CatalogProgram[] = [
  { code: "bsa", name: "BS Accountancy", ojtStartYear: 4 },
  { code: "bsais", name: "BS Accounting Information System", ojtStartYear: 4 },
  { code: "bsat", name: "BS Accounting Technology", ojtStartYear: 4 },
  { code: "bsba", name: "BS Business Administration", ojtStartYear: 4 },
  { code: "bsce", name: "BS Civil Engineering", ojtStartYear: 3 },
  { code: "bscrim", name: "BS Criminology", ojtStartYear: 4 },
  { code: "bael", name: "BA English Language", ojtStartYear: 4 },
  {
    code: "bshrm",
    name: "BS Hotel and Restaurant Management",
    ojtStartYear: 4,
  },
  { code: "bshm", name: "BS Hospitality Management", ojtStartYear: 4 },
  { code: "bsis", name: "BS Information Systems", ojtStartYear: 4 },
  { code: "bspsych", name: "BS Psychology", ojtStartYear: 4 },
  { code: "beed", name: "Bachelor of Elementary Education", ojtStartYear: 4 },
  { code: "bsed", name: "BS Education", ojtStartYear: 4 },
  { code: "bped", name: "BS Physical Education", ojtStartYear: 4 },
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
