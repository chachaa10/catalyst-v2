export interface CatalogProgram {
  code: string;
  name: string;
  ojtStartYear: 3 | 4;
}

export interface CatalogCourse {
  code: string;
  name: string;
  programCode: string;
  defaultHours: number;
}

/// The school requirement in whole hours. The admin edits it.
export const DEFAULT_OJT_HOURS = 300;
export const OJT_COURSE_CODE = "OJT";
export const OJT_COURSE_NAME = "On-the-Job Training";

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

export const PRACTICUM_COURSES: readonly CatalogCourse[] = PROGRAMS.map(
  (program) => ({
    code: OJT_COURSE_CODE,
    defaultHours: DEFAULT_OJT_HOURS,
    name: OJT_COURSE_NAME,
    programCode: program.code,
  })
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
