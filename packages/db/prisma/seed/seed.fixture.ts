import type {
  ApplicationStatus,
  CompanyStatus,
  EvaluationCriterion,
  EvaluationRole,
  EvaluationStatus,
  InterviewMode,
  OfferStatus,
  PostingStatus,
  WeeklyReportStatus,
  WorkMode,
} from "../generated/client";
import { generateFixtures } from "./generate";

export interface ProgramFixture {
  code: string;
  name: string;
  ojtStartYear: 3 | 4;

  ojtTargetMinutes?: number;
}

export const PROGRAMS = [
  { code: "bsa", name: "BS Accountancy", ojtStartYear: 4 },
  { code: "bsais", name: "BS Accounting Information System", ojtStartYear: 4 },
  { code: "bsat", name: "BS Accounting Technology", ojtStartYear: 4 },
  {
    code: "bsba",
    name: "BS Business Administration",
    ojtStartYear: 4,
    ojtTargetMinutes: 18_000,
  },
  { code: "bsce", name: "BS Civil Engineering", ojtStartYear: 3 },
  { code: "bscrim", name: "BS Criminology", ojtStartYear: 4 },
  { code: "bael", name: "BA English Language", ojtStartYear: 4 },
  {
    code: "bshrm",
    name: "BS Hotel and Restaurant Management",
    ojtStartYear: 4,
  },
  { code: "bshm", name: "BS Hospitality Management", ojtStartYear: 4 },
  {
    code: "bsis",
    name: "BS Information Systems",
    ojtStartYear: 4,
    ojtTargetMinutes: 25_800,
  },
  { code: "bspsych", name: "BS Psychology", ojtStartYear: 4 },
  { code: "beed", name: "Bachelor of Elementary Education", ojtStartYear: 4 },
  { code: "bsed", name: "BS Education", ojtStartYear: 4 },
  { code: "bped", name: "BS Physical Education", ojtStartYear: 4 },
] as const satisfies readonly ProgramFixture[];

export const COURSE_CODES = ["OJT"] as const;

export const DEFAULT_OJT_HOURS = 300;

export const INSTITUTION_NAME = "La Concepcion College";

export const ADMIN = {
  email: "catalyst.jobportal@gmail.com",
  name: "Catalyst Administrator",
} as const;

export interface StudentFixture {
  email: string;
  firstName: string;
  key: string;
  lastName: string;
  middleName: string;
  name: string;
  programCode: string;
  sectionCode: string;
  studentId: string;
  yearLevel: 3 | 4;
}

export const BASE_STUDENTS = [
  {
    email: "student1@example.com",
    firstName: "Maria Clara",
    key: "maria",
    lastName: "Santos",
    middleName: "Dela Rosa",
    name: "Maria Clara Santos",
    programCode: "bsis",
    sectionCode: "BSIS3A",
    studentId: "20260001",
    yearLevel: 3,
  },
  {
    email: "student2@example.com",
    firstName: "Jose Miguel",
    key: "jose",
    lastName: "Reyes",
    middleName: "Antonio",
    name: "Jose Miguel Reyes",
    programCode: "bsba",
    sectionCode: "BSBA4A",
    studentId: "20260002",
    yearLevel: 4,
  },
  {
    email: "student3@example.com",
    firstName: "Ana Liza",
    key: "ana",
    lastName: "Dela Cruz",
    middleName: "Mendoza",
    name: "Ana Liza Dela Cruz",
    programCode: "bsis",
    sectionCode: "BSIS3A",
    studentId: "20260003",
    yearLevel: 3,
  },
  {
    email: "student4@example.com",
    firstName: "Paolo Vincent",
    key: "paolo",
    lastName: "Garcia",
    middleName: "Ramos",
    name: "Paolo Vincent Garcia",
    programCode: "bsba",
    sectionCode: "BSBA4A",
    studentId: "20260004",
    yearLevel: 4,
  },
  {
    email: "student5@example.com",
    firstName: "Sofia Marie",
    key: "sofia",
    lastName: "Mendoza",
    middleName: "Cruz",
    name: "Sofia Marie Mendoza",
    programCode: "bspsych",
    sectionCode: "BSPSYCH4A",
    studentId: "20260005",
    yearLevel: 4,
  },
  {
    email: "student6@example.com",
    firstName: "Miguel Antonio",
    key: "miguel",
    lastName: "Torres",
    middleName: "Lopez",
    name: "Miguel Antonio Torres",
    programCode: "bspsych",
    sectionCode: "BSPSYCH4A",
    studentId: "20260006",
    yearLevel: 4,
  },
  {
    email: "student7@example.com",
    firstName: "Isabela Rose",
    key: "isabela",
    lastName: "Navarro",
    middleName: "Gomez",
    name: "Isabela Rose Navarro",
    programCode: "bshm",
    sectionCode: "BSHM4A",
    studentId: "20260007",
    yearLevel: 4,
  },
  {
    email: "student8@example.com",
    firstName: "Gabriel Luis",
    key: "gabriel",
    lastName: "Aquino",
    middleName: "Reyes",
    name: "Gabriel Luis Aquino",
    programCode: "bshm",
    sectionCode: "BSHM4A",
    studentId: "20260008",
    yearLevel: 4,
  },
  {
    email: "student9@example.com",
    firstName: "Camille Joy",
    key: "camille",
    lastName: "Villanueva",
    middleName: "Ramos",
    name: "Camille Joy Villanueva",
    programCode: "bsis",
    sectionCode: "BSIS4A",
    studentId: "20260009",
    yearLevel: 4,
  },
  {
    email: "student10@example.com",
    firstName: "Rafael Domingo",
    key: "rafael",
    lastName: "Lim",
    middleName: "Tan",
    name: "Rafael Domingo Lim",
    programCode: "bsis",
    sectionCode: "BSIS4A",
    studentId: "20260010",
    yearLevel: 4,
  },
] as const satisfies readonly StudentFixture[];

export interface SectionFixture {
  adviserKey: string;
  code: string;
  courseCode: (typeof COURSE_CODES)[number];
  programCode: string;
  yearLevel: 3 | 4;
}

const BASE_SECTIONS = [
  {
    adviserKey: "elena",
    code: "BSIS3A",
    courseCode: "OJT",
    programCode: "bsis",
    yearLevel: 3,
  },
  {
    adviserKey: "mark",
    code: "BSBA4A",
    courseCode: "OJT",
    programCode: "bsba",
    yearLevel: 4,
  },
  {
    adviserKey: "ramon",
    code: "BSPSYCH4A",
    courseCode: "OJT",
    programCode: "bspsych",
    yearLevel: 4,
  },
  {
    adviserKey: "grace",
    code: "BSHM4A",
    courseCode: "OJT",
    programCode: "bshm",
    yearLevel: 4,
  },
  {
    adviserKey: "daniel",
    code: "BSIS4A",
    courseCode: "OJT",
    programCode: "bsis",
    yearLevel: 4,
  },
] as const satisfies readonly SectionFixture[];

export interface AdviserFixture {
  email: string;
  key: string;
  name: string;
  sectionCode: string;
}

const BASE_ADVISERS = [
  {
    email: "adviser1@example.com",
    key: "elena",
    name: "Elena Ramos",
    sectionCode: "BSIS3A",
  },
  {
    email: "adviser2@example.com",
    key: "mark",
    name: "Mark Villanueva",
    sectionCode: "BSBA4A",
  },
  {
    email: "adviser3@example.com",
    key: "ramon",
    name: "Ramon Castillo",
    sectionCode: "BSPSYCH4A",
  },
  {
    email: "adviser4@example.com",
    key: "grace",
    name: "Grace Fernandez",
    sectionCode: "BSHM4A",
  },
  {
    email: "adviser5@example.com",
    key: "daniel",
    name: "Daniel Bautista",
    sectionCode: "BSIS4A",
  },
] as const satisfies readonly AdviserFixture[];

export interface AuditorFixture {
  email: string;
  key: string;
  name: string;
}

export const AUDITORS = [
  {
    email: "auditor1@example.com",
    key: "carmen",
    name: "Carmen Aquino",
  },
  {
    email: "auditor2@example.com",
    key: "paolomendoza",
    name: "Paolo Mendoza",
  },
] as const satisfies readonly AuditorFixture[];

export interface CompanyFixture {
  address: string;
  description: string;
  industry: string;
  key: string;
  name: string;
  phone: string;
  programCodes: readonly string[];
  status: CompanyStatus;
  website: string;
}

const BASE_COMPANIES = [
  {
    address: "12F One Cyber Tower, Quezon City",
    description:
      "Northwind Systems builds business software for logistics and retail teams.",
    industry: "Information technology",
    key: "northwind",
    name: "Northwind Systems Inc.",
    phone: "+63 2 8555 0101",
    programCodes: ["bsis"],
    status: "approved",
    website: "https://northwindsystems.example",
  },
  {
    address: "Port Road, Manila",
    description:
      "Blue Horizon Logistics moves cargo across the Philippines and nearby ports.",
    industry: "Logistics",
    key: "bluehorizon",
    name: "Blue Horizon Logistics Corp.",
    phone: "+63 2 8555 0202",
    programCodes: ["bsba"],
    status: "approved",
    website: "https://bluehorizonlogistics.example",
  },
  {
    address: "88 Health Avenue, Quezon City",
    description:
      "MetroCare Health Group operates clinics and outpatient care centers.",
    industry: "Healthcare",
    key: "metrocare",
    name: "MetroCare Health Group",
    phone: "+63 2 8555 0303",
    programCodes: ["bspsych", "bshm"],
    status: "approved",
    website: "https://metrocarehealth.example",
  },
  {
    address: "Km 42, MacArthur Highway, Bulacan",
    description:
      "Summit Builders delivers commercial and residential construction projects.",
    industry: "Construction",
    key: "summit",
    name: "Summit Builders Corp.",
    phone: "+63 2 8555 0404",
    programCodes: ["bsba"],
    status: "approved",
    website: "https://summitbuilders.example",
  },
  {
    address: "Greenfield Industrial Park, Laguna",
    description:
      "Greenfield Foods produces packaged food for national retail chains.",
    industry: "Food manufacturing",
    key: "greenfield",
    name: "Greenfield Foods Inc.",
    phone: "+63 2 8555 0505",
    programCodes: ["bsba"],
    status: "pending",
    website: "https://greenfieldfoods.example",
  },
] as const satisfies readonly CompanyFixture[];

export interface EmployerFixture {
  companyKey: string;
  email: string;
  key: string;
  name: string;
}

const BASE_EMPLOYERS = [
  {
    companyKey: "northwind",
    email: "employer1@example.com",
    key: "roberto",
    name: "Roberto Cruz",
  },
  {
    companyKey: "bluehorizon",
    email: "employer2@example.com",
    key: "liza",
    name: "Liza Manalo",
  },
  {
    companyKey: "metrocare",
    email: "employer3@example.com",
    key: "antonio",
    name: "Antonio Reyes",
  },
  {
    companyKey: "summit",
    email: "employer4@example.com",
    key: "victor",
    name: "Victor Lim",
  },
  {
    companyKey: "greenfield",
    email: "employer5@example.com",
    key: "teresa",
    name: "Teresa Gonzales",
  },
] as const satisfies readonly EmployerFixture[];

export interface PostingFixture {
  companyKey: string;
  conditions?: string | undefined;
  description: string;
  key: string;
  location: string;
  programCode: string;
  slots: number;
  status: PostingStatus;
  title: string;
  workMode: WorkMode;
}

const BASE_POSTINGS: readonly PostingFixture[] = [
  {
    companyKey: "northwind",
    conditions: "Basic networking and troubleshooting skills.",
    description:
      "Support the internal IT team with device setup, tickets, and user guides.",
    key: "northwind-support",
    location: "Quezon City",
    programCode: "bsis",
    slots: 3,
    status: "published",
    title: "IT Support Intern",
    workMode: "onsite",
  },
  {
    companyKey: "northwind",
    conditions: "Spreadsheet and SQL coursework is an advantage.",
    description:
      "Clean operational data, build reports, and present findings to the product team.",
    key: "northwind-data",
    location: "Quezon City",
    programCode: "bsis",
    slots: 2,
    status: "published",
    title: "Data Analyst Intern",
    workMode: "onsite",
  },
  {
    companyKey: "northwind",
    description:
      "Write test cases and check releases before the team ships them to clients.",
    key: "northwind-qa",
    location: "Makati",
    programCode: "bsis",
    slots: 1,
    status: "draft",
    title: "QA Tester Intern",
    workMode: "onsite",
  },
  {
    companyKey: "bluehorizon",
    description:
      "Track shipments, update operations records, and help resolve delivery exceptions.",
    key: "bluehorizon-ops",
    location: "Manila",
    programCode: "bsba",
    slots: 2,
    status: "published",
    title: "Logistics Operations Intern",
    workMode: "onsite",
  },
  {
    companyKey: "bluehorizon",
    description:
      "Review supplier schedules and support the weekly supply planning cycle.",
    key: "bluehorizon-supply",
    location: "Manila",
    programCode: "bsba",
    slots: 1,
    status: "closed",
    title: "Supply Chain Intern",
    workMode: "onsite",
  },
  {
    companyKey: "metrocare",
    conditions: "Comfortable with confidential employee records.",
    description:
      "Assist the people team with records, onboarding packets, and interview schedules.",
    key: "metrocare-hr",
    location: "Quezon City",
    programCode: "bspsych",
    slots: 2,
    status: "published",
    title: "HR Intern",
    workMode: "onsite",
  },
  {
    companyKey: "metrocare",
    description:
      "Guide patients through check-in and keep service areas ready for visitors.",
    key: "metrocare-patient",
    location: "Quezon City",
    programCode: "bshm",
    slots: 2,
    status: "published",
    title: "Patient Services Intern",
    workMode: "onsite",
  },
  {
    companyKey: "metrocare",
    description:
      "Organize patient records and support the clinic records officer.",
    key: "metrocare-records",
    location: "Quezon City",
    programCode: "bspsych",
    slots: 1,
    status: "published",
    title: "Patient Records Intern",
    workMode: "onsite",
  },
  {
    companyKey: "summit",
    description:
      "Support project controls, site reports, and supplier coordination.",
    key: "summit-project",
    location: "Bulacan",
    programCode: "bsba",
    slots: 2,
    status: "published",
    title: "Project Administration Intern",
    workMode: "onsite",
  },
] satisfies readonly PostingFixture[];

export interface ApplicationFixture {
  coverLetter?: boolean | undefined;
  decidedDaysAgo?: number | undefined;
  key: string;
  postingKey: string;
  rejectionReason?: string | undefined;
  status: ApplicationStatus;
  studentKey: string;
  submittedDaysAgo: number;
  withdrawnDaysAgo?: number | undefined;
}

const BASE_APPLICATIONS: readonly ApplicationFixture[] = [
  {
    coverLetter: true,
    decidedDaysAgo: 70,
    key: "maria-northwind-support",
    postingKey: "northwind-support",
    status: "accepted",
    studentKey: "maria",
    submittedDaysAgo: 80,
  },
  {
    decidedDaysAgo: 68,
    key: "ana-northwind-data",
    postingKey: "northwind-data",
    status: "accepted",
    studentKey: "ana",
    submittedDaysAgo: 78,
  },
  {
    coverLetter: true,
    decidedDaysAgo: 72,
    key: "jose-bluehorizon-ops",
    postingKey: "bluehorizon-ops",
    status: "accepted",
    studentKey: "jose",
    submittedDaysAgo: 82,
  },
  {
    decidedDaysAgo: 65,
    key: "paolo-summit-project",
    postingKey: "summit-project",
    status: "accepted",
    studentKey: "paolo",
    submittedDaysAgo: 75,
  },
  {
    coverLetter: true,
    decidedDaysAgo: 66,
    key: "sofia-metrocare-hr",
    postingKey: "metrocare-hr",
    status: "accepted",
    studentKey: "sofia",
    submittedDaysAgo: 76,
  },
  {
    decidedDaysAgo: 64,
    key: "isabela-metrocare-patient",
    postingKey: "metrocare-patient",
    status: "accepted",
    studentKey: "isabela",
    submittedDaysAgo: 74,
  },
  {
    key: "gabriel-metrocare-patient",
    postingKey: "metrocare-patient",
    status: "shortlisted",
    studentKey: "gabriel",
    submittedDaysAgo: 30,
  },
  {
    key: "camille-northwind-support",
    postingKey: "northwind-support",
    status: "under_review",
    studentKey: "camille",
    submittedDaysAgo: 21,
  },
  {
    key: "rafael-northwind-data",
    postingKey: "northwind-data",
    status: "interview",
    studentKey: "rafael",
    submittedDaysAgo: 18,
  },
  {
    decidedDaysAgo: 4,
    key: "miguel-metrocare-hr",
    postingKey: "metrocare-hr",
    status: "offered",
    studentKey: "miguel",
    submittedDaysAgo: 35,
  },
  {
    decidedDaysAgo: 10,
    key: "ana-bluehorizon-supply",
    postingKey: "bluehorizon-supply",
    rejectionReason: "The placement window closed before the review.",
    status: "rejected",
    studentKey: "ana",
    submittedDaysAgo: 40,
  },
  {
    key: "isabela-metrocare-records",
    postingKey: "metrocare-records",
    status: "submitted",
    studentKey: "isabela",
    submittedDaysAgo: 12,
  },
  {
    key: "gabriel-metrocare-records",
    postingKey: "metrocare-records",
    status: "withdrawn",
    studentKey: "gabriel",
    submittedDaysAgo: 20,
    withdrawnDaysAgo: 3,
  },
] satisfies readonly ApplicationFixture[];

export interface InterviewFixture {
  applicationKey: string;
  companyKey: string;
  location: string;
  mode: InterviewMode;
  notes: string;
  offsetDays: number;
}

const BASE_INTERVIEWS = [
  {
    applicationKey: "maria-northwind-support",
    companyKey: "northwind",
    location: "Northwind Office, 12F One Cyber Tower",
    mode: "onsite",
    notes: "Panel interview with the service desk lead.",
    offsetDays: -76,
  },
  {
    applicationKey: "rafael-northwind-data",
    companyKey: "northwind",
    location: "Google Meet",
    mode: "video",
    notes: "Bring a sample dashboard and a short data cleaning exercise.",
    offsetDays: 2,
  },
  {
    applicationKey: "miguel-metrocare-hr",
    companyKey: "metrocare",
    location: "MetroCare HR Office",
    mode: "onsite",
    notes: "The panel reviewed records handling and communication.",
    offsetDays: -8,
  },
] as const satisfies readonly InterviewFixture[];

export interface OfferFixture {
  applicationKey: string;
  companyKey: string;
  respondedDaysAgo?: number | undefined;
  responseDeadlineOffset: number;
  status: OfferStatus;
}

const BASE_OFFERS: readonly OfferFixture[] = [
  {
    applicationKey: "maria-northwind-support",
    companyKey: "northwind",
    respondedDaysAgo: 72,
    responseDeadlineOffset: -73,
    status: "accepted",
  },
  {
    applicationKey: "ana-northwind-data",
    companyKey: "northwind",
    respondedDaysAgo: 70,
    responseDeadlineOffset: -71,
    status: "accepted",
  },
  {
    applicationKey: "jose-bluehorizon-ops",
    companyKey: "bluehorizon",
    respondedDaysAgo: 74,
    responseDeadlineOffset: -75,
    status: "accepted",
  },
  {
    applicationKey: "paolo-summit-project",
    companyKey: "summit",
    respondedDaysAgo: 67,
    responseDeadlineOffset: -68,
    status: "accepted",
  },
  {
    applicationKey: "sofia-metrocare-hr",
    companyKey: "metrocare",
    respondedDaysAgo: 68,
    responseDeadlineOffset: -69,
    status: "accepted",
  },
  {
    applicationKey: "isabela-metrocare-patient",
    companyKey: "metrocare",
    respondedDaysAgo: 66,
    responseDeadlineOffset: -67,
    status: "accepted",
  },
  {
    applicationKey: "miguel-metrocare-hr",
    companyKey: "metrocare",
    responseDeadlineOffset: 7,
    status: "open",
  },
] satisfies readonly OfferFixture[];

export interface WeeklyReportFixture {
  approvedHours: number;
  employerComment?: string | undefined;
  placementKey: string;
  rejectionReason?: string | undefined;
  revision: number;
  status: WeeklyReportStatus;
  weekOffset: number;
}

const BASE_WEEKLY_REPORTS: readonly WeeklyReportFixture[] = [
  {
    approvedHours: 40,
    employerComment:
      "The report matches the daily log and the supervisor check.",
    placementKey: "maria-northwind-support",
    revision: 1,
    status: "approved",
    weekOffset: -14,
  },
  {
    approvedHours: 0,
    placementKey: "ana-northwind-data",
    revision: 1,
    status: "submitted",
    weekOffset: -14,
  },
  {
    approvedHours: 40,
    employerComment: "Complete and consistent with the attendance record.",
    placementKey: "jose-bluehorizon-ops",
    revision: 1,
    status: "approved",
    weekOffset: -21,
  },
  {
    approvedHours: 0,
    placementKey: "paolo-summit-project",
    rejectionReason: "The daily entries do not match the report.",
    revision: 1,
    status: "superseded",
    weekOffset: -14,
  },
  {
    approvedHours: 0,
    placementKey: "paolo-summit-project",
    revision: 2,
    status: "submitted",
    weekOffset: -14,
  },
  {
    approvedHours: 40,
    placementKey: "sofia-metrocare-hr",
    revision: 1,
    status: "approved",
    weekOffset: -14,
  },
] satisfies readonly WeeklyReportFixture[];

interface EvaluationScoreFixture {
  criterion: EvaluationCriterion;
  score: number;
}

export interface EvaluationFixture {
  comments: string;
  evaluatorRole: EvaluationRole;
  placementKey: string;
  scores: readonly EvaluationScoreFixture[];
  status: EvaluationStatus;
  submittedDaysAgo?: number;
  summaryScore?: string;
}

const BASE_EVALUATIONS: readonly EvaluationFixture[] = [
  {
    comments:
      "Jose worked well with the operations team and met every deadline.",
    evaluatorRole: "employer",
    placementKey: "jose-bluehorizon-ops",
    scores: [
      { criterion: "punctuality", score: 5 },
      { criterion: "quality", score: 4 },
      { criterion: "communication", score: 4 },
      { criterion: "teamwork", score: 5 },
      { criterion: "professionalism", score: 5 },
    ],
    status: "submitted",
    submittedDaysAgo: 3,
    summaryScore: "4.60",
  },
  {
    comments: "The student showed steady progress and asked useful questions.",
    evaluatorRole: "adviser",
    placementKey: "jose-bluehorizon-ops",
    scores: [
      { criterion: "punctuality", score: 5 },
      { criterion: "quality", score: 5 },
      { criterion: "communication", score: 4 },
      { criterion: "teamwork", score: 5 },
      { criterion: "professionalism", score: 5 },
    ],
    status: "submitted",
    submittedDaysAgo: 2,
    summaryScore: "4.80",
  },
  {
    comments: "Draft review for the midterm check.",
    evaluatorRole: "employer",
    placementKey: "maria-northwind-support",
    scores: [
      { criterion: "punctuality", score: 4 },
      { criterion: "quality", score: 4 },
      { criterion: "communication", score: 4 },
      { criterion: "teamwork", score: 4 },
      { criterion: "professionalism", score: 4 },
    ],
    status: "draft",
  },
] satisfies readonly EvaluationFixture[];

export interface PermissionFixture {
  action: "read" | "write";
  resource: string;
}

export const PERMISSIONS = [
  { action: "read", resource: "terms" },
  { action: "write", resource: "terms" },
  { action: "read", resource: "sections" },
  { action: "write", resource: "sections" },
  { action: "read", resource: "section-courses" },
  { action: "write", resource: "section-courses" },
  { action: "read", resource: "catalog" },
  { action: "write", resource: "catalog" },
  { action: "read", resource: "permissions" },
  { action: "write", resource: "permissions" },
] as const satisfies readonly PermissionFixture[];

export interface SkillFixture {
  category: string;
  name: string;
}

export const SKILLS = [
  { category: "analysis", name: "Data analysis" },
  { category: "analysis", name: "Reporting" },
  { category: "communication", name: "Documentation" },
  { category: "communication", name: "Presentation" },
  { category: "operations", name: "Records management" },
  { category: "operations", name: "Scheduling" },
  { category: "technology", name: "Database basics" },
  { category: "technology", name: "Spreadsheet tools" },
  { category: "technology", name: "Technical support" },
  { category: "workflow", name: "Process improvement" },
  { category: "workflow", name: "Quality checks" },
  { category: "workflow", name: "Team coordination" },
] as const satisfies readonly SkillFixture[];

const generated = generateFixtures({
  baseAdviserCount: BASE_ADVISERS.length,
  baseCompanyCount: BASE_COMPANIES.length,
  baseStudents: BASE_STUDENTS,
  baseStudentCount: BASE_STUDENTS.length,
  programCodes: PROGRAMS.map((program) => program.code),
  targetAdvisers: 20,
  targetCompanies: 50,
  targetStudents: 1000,
});

export const SECTIONS: readonly SectionFixture[] = [
  ...BASE_SECTIONS,
  ...generated.sections,
];

export const ADVISERS: readonly AdviserFixture[] = [
  ...BASE_ADVISERS,
  ...generated.advisers,
];

export const COMPANIES: readonly CompanyFixture[] = [
  ...BASE_COMPANIES,
  ...generated.companies,
];

export const EMPLOYERS: readonly EmployerFixture[] = [
  ...BASE_EMPLOYERS,
  ...generated.employers,
];

export const POSTINGS: readonly PostingFixture[] = [
  ...BASE_POSTINGS,
  ...generated.postings,
];

export const STUDENTS: readonly StudentFixture[] = [
  ...BASE_STUDENTS,
  ...generated.students,
];

export const APPLICATIONS: readonly ApplicationFixture[] = [
  ...BASE_APPLICATIONS,
  ...generated.applications,
];

export const INTERVIEWS: readonly InterviewFixture[] = [
  ...BASE_INTERVIEWS,
  ...generated.interviews,
];

export const OFFERS: readonly OfferFixture[] = [
  ...BASE_OFFERS,
  ...generated.offers,
];

export const WEEKLY_REPORTS: readonly WeeklyReportFixture[] = [
  ...BASE_WEEKLY_REPORTS,
  ...generated.weeklyReports,
];

export const EVALUATIONS: readonly EvaluationFixture[] = [
  ...BASE_EVALUATIONS,
  ...generated.evaluations,
];
