export type AccountStatus = "active" | "deactivated";
export type StudentPlacementStatus = "active" | "completed" | "ended" | "none";

export interface AdviserRow {
  activePlacements: number;
  email: string;
  fullName: string;
  id: string;
  sectionCourses: string[];
  status: AccountStatus;
  studentCount: number;
}

export interface AuditorRow {
  decidedCases: number;
  email: string;
  fullName: string;
  id: string;
  openCases: number;
  status: AccountStatus;
}

export interface StudentRow {
  accountStatus: AccountStatus;
  email: string;
  extensionName: string;
  firstName: string;
  fullName: string;
  id: string;
  middleName: string;
  placementStatus: StudentPlacementStatus;
  program: string;
  section: string;
  sectionCourse: string;
  sectionCourseId: string;
  studentId: string;
  surname: string;
  userId: string | null;
  term: string;
  yearLevel: string;
  yearLevelNumber: number;
}

// Wiring note: replace placeholder rows with identity module facade reads.
// Wiring note: replace create and import actions with identity use cases plus audit rows.
export const placeholderAdvisers: AdviserRow[] = [
  {
    activePlacements: 18,
    email: "elena.ramos@example.edu",
    fullName: "Dr. Elena Ramos",
    id: "adv-001",
    sectionCourses: ["BSIS3A OJT1", "BSIS3B OJT1"],
    status: "active",
    studentCount: 42,
  },
  {
    activePlacements: 12,
    email: "mark.villanueva@example.edu",
    fullName: "Mark Villanueva",
    id: "adv-002",
    sectionCourses: ["BSBA4A OJT2"],
    status: "active",
    studentCount: 35,
  },
];

// Wiring note: load auditor case counts from verification cases.
export const placeholderAuditors: AuditorRow[] = [
  {
    decidedCases: 11,
    email: "carmen.aquino@example.edu",
    fullName: "Carmen Aquino",
    id: "aud-001",
    openCases: 4,
    status: "active",
  },
  {
    decidedCases: 7,
    email: "paolo.mendoza@example.edu",
    fullName: "Paolo Mendoza",
    id: "aud-002",
    openCases: 2,
    status: "active",
  },
];

// Wiring note: load adviser workload counts from placements and section courses.
export const placeholderStudents: StudentRow[] = [
  {
    accountStatus: "active",
    email: "maria.santos@example.edu",
    extensionName: "",
    firstName: "Maria",
    fullName: "Maria Clara Santos",
    id: "stu-001",
    middleName: "Clara",
    placementStatus: "active",
    program: "BS Information Systems",
    section: "BSIS3A",
    sectionCourse: "OJT1",
    sectionCourseId: "sc-stu-001",
    studentId: "20240001",
    surname: "Santos",
    term: "AY 2026-2027 First Semester",
    userId: "user-stu-001",
    yearLevel: "3rd Year",
    yearLevelNumber: 3,
  },
  {
    accountStatus: "active",
    email: "",
    extensionName: "Jr",
    firstName: "Jose",
    fullName: "Jose Miguel Reyes",
    id: "stu-002",
    middleName: "Miguel",
    placementStatus: "none",
    program: "BS Business Administration",
    section: "BSBA4A",
    sectionCourse: "OJT2",
    sectionCourseId: "sc-stu-002",
    studentId: "20240002",
    surname: "Reyes",
    term: "AY 2026-2027 First Semester",
    userId: "user-stu-002",
    yearLevel: "4th Year",
    yearLevelNumber: 4,
  },
  {
    accountStatus: "active",
    email: "ana.delacruz@example.edu",
    extensionName: "",
    firstName: "Ana",
    fullName: "Ana Sofia Dela Cruz",
    id: "stu-003",
    middleName: "Sofia",
    placementStatus: "completed",
    program: "BS Psychology",
    section: "BSPSYCH4A",
    sectionCourse: "OJT2",
    sectionCourseId: "sc-stu-003",
    studentId: "20230148",
    surname: "Dela Cruz",
    term: "AY 2026-2027 First Semester",
    userId: "user-stu-003",
    yearLevel: "4th Year",
    yearLevelNumber: 4,
  },
];

export const findAdviser = (id: string): AdviserRow | undefined =>
  placeholderAdvisers.find((row) => row.id === id);

export const findAuditor = (id: string): AuditorRow | undefined =>
  placeholderAuditors.find((row) => row.id === id);

export const findStudent = (id: string): StudentRow | undefined =>
  placeholderStudents.find((row) => row.id === id);
