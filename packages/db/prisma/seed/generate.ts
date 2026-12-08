import {
  ApplicationStatus,
  CompanyStatus,
  EvaluationCriterion,
  EvaluationStatus,
  InterviewMode,
  OfferStatus,
  PostingStatus,
  WeeklyReportStatus,
  WorkMode,
} from "../generated/client";
import type {
  AdviserFixture,
  ApplicationFixture,
  CompanyFixture,
  EmployerFixture,
  EvaluationFixture,
  InterviewFixture,
  OfferFixture,
  PostingFixture,
  SectionFixture,
  StudentFixture,
  WeeklyReportFixture,
} from "./seed.fixture";
import { getAt, getOrThrow } from "./utils";

const FIRST_NAMES = [
  "Aileen",
  "Alfredo",
  "Angelica",
  "Arnel",
  "Bernadette",
  "Bryan",
  "Carla",
  "Cesar",
  "Charmaine",
  "Danilo",
  "Diana",
  "Edgardo",
  "Eliza",
  "Emmanuel",
  "Freddie",
  "Gemma",
  "Gerardo",
  "Glenn",
  "Harold",
  "Helen",
  "Imelda",
  "Irene",
  "Jayson",
  "Jennifer",
  "Jerry",
  "Jocelyn",
  "Jorge",
  "Josephine",
  "Julius",
  "Leilani",
  "Leonardo",
  "Loreto",
  "Luis",
  "Mabel",
  "Marcelo",
  "Marietta",
  "Melvin",
  "Mimilinda",
  "Norman",
  "Odette",
  "Orlando",
  "Patricia",
  "Raul",
  "Rebecca",
  "Renato",
  "Rosalie",
  "Rowena",
  "Ruben",
  "Salvador",
  "Territo",
] as const;

const LAST_NAMES = [
  "Abad",
  "Alcantara",
  "Amoranto",
  "Baltazar",
  "Bautista",
  "Cabral",
  "Cagayan",
  "Calderon",
  "Casipe",
  "Dagupan",
  "Delgado",
  "Ermita",
  "Espinoza",
  "Ferrer",
  "Galicia",
  "Gamboa",
  "Gonzaga",
  "Herrera",
  "Ibanez",
  "Jamison",
  "Kallada",
  "Lagdami",
  "Libut",
  "Mabanag",
  "Macario",
  "Malabanan",
  "Mendoza",
  "Navarro",
  "Ocampo",
  "Palacio",
  "Quimson",
  "Rabago",
  "Salazar",
  "Sempio",
  "Tabuada",
  "Umali",
  "Valdez",
  "Villamor",
  "Yamamoto",
  "Zamora",
] as const;

const MIDDLE_NAMES = [
  "Acosta",
  "Bernardo",
  "Cordero",
  "Dimalanta",
  "Estrada",
  "Flores",
  "Garcia",
  "Hernandez",
  "Ignacio",
  "Javier",
  "Lopez",
  "Manalo",
  "Nieves",
  "Ortiz",
  "Pascual",
  "Reyes",
  "Santos",
  "Torres",
  "Valenzuela",
  "Villasenor",
] as const;

const INDUSTRIES = [
  "Accounting services",
  "Business process outsourcing",
  "Construction",
  "Education",
  "Engineering",
  "Food manufacturing",
  "Healthcare",
  "Hospitality",
  "Information technology",
  "Logistics",
  "Retail",
  "Social services",
] as const;

const ROLE_TITLES = [
  "Administrative Intern",
  "Data Intern",
  "Finance Intern",
  "Operations Intern",
  "People Intern",
  "Project Intern",
  "Records Intern",
  "Service Intern",
] as const;

const CITIES = [
  "Antipolo",
  "Bulacan",
  "Cabanatuan",
  "Calamba",
  "Makati",
  "Malolos",
  "Manila",
  "Pasay",
  "Quezon City",
  "Taguig",
] as const;

const GENERATED_SECTION_SPECS = [
  {
    adviserKey: "adviser06",
    code: "BSAT4A",
    programCode: "bsat",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser07",
    code: "BSA4A",
    programCode: "bsa",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser08",
    code: "BSBA3A",
    programCode: "bsba",
    yearLevel: 3,
  },
  {
    adviserKey: "adviser09",
    code: "BSCE3A",
    programCode: "bsce",
    yearLevel: 3,
  },
  {
    adviserKey: "adviser10",
    code: "BSCRIM4A",
    programCode: "bscrim",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser11",
    code: "BAEL4A",
    programCode: "bael",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser12",
    code: "BSHRM4A",
    programCode: "bshrm",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser13",
    code: "BSIS3B",
    programCode: "bsis",
    yearLevel: 3,
  },
  {
    adviserKey: "adviser14",
    code: "BSIS4B",
    programCode: "bsis",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser15",
    code: "BSPSYCH3A",
    programCode: "bspsych",
    yearLevel: 3,
  },
  {
    adviserKey: "adviser16",
    code: "BSPSYCH4B",
    programCode: "bspsych",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser17",
    code: "BSHM3A",
    programCode: "bshm",
    yearLevel: 3,
  },
  {
    adviserKey: "adviser18",
    code: "BSHM4B",
    programCode: "bshm",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser19",
    code: "BEED4A",
    programCode: "beed",
    yearLevel: 4,
  },
  {
    adviserKey: "adviser20",
    code: "BPED4A",
    programCode: "bped",
    yearLevel: 4,
  },
] as const satisfies readonly Omit<SectionFixture, "courseCode">[];

const APPLICATION_STATUSES = [
  ApplicationStatus.submitted,
  ApplicationStatus.under_review,
  ApplicationStatus.shortlisted,
  ApplicationStatus.interview,
  ApplicationStatus.offered,
  ApplicationStatus.accepted,
  ApplicationStatus.accepted,
  ApplicationStatus.accepted,
  ApplicationStatus.rejected,
  ApplicationStatus.withdrawn,
] as const;

const EVALUATION_CRITERIA = [
  EvaluationCriterion.punctuality,
  EvaluationCriterion.quality,
  EvaluationCriterion.communication,
  EvaluationCriterion.teamwork,
  EvaluationCriterion.professionalism,
] as const;

const personName = (index: number, title = "") => {
  const first = getAt(FIRST_NAMES, index % FIRST_NAMES.length);

  const last = getAt(
    LAST_NAMES,
    Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length
  );

  return `${title}${first} ${last}`;
};

const middleName = (index: number) =>
  getAt(MIDDLE_NAMES, index % MIDDLE_NAMES.length);

const companyNumber = (index: number) => String(index).padStart(2, "0");

export interface GeneratedFixtures {
  advisers: AdviserFixture[];
  applications: ApplicationFixture[];
  companies: CompanyFixture[];
  employers: EmployerFixture[];
  evaluations: EvaluationFixture[];
  interviews: InterviewFixture[];
  offers: OfferFixture[];
  postings: PostingFixture[];
  sections: SectionFixture[];
  students: StudentFixture[];
  weeklyReports: WeeklyReportFixture[];
}

interface GenerateOptions {
  baseAdviserCount: number;
  baseCompanyCount: number;
  baseStudents: readonly StudentFixture[];
  baseStudentCount: number;
  programCodes: readonly string[];
  targetAdvisers: number;
  targetCompanies: number;
  targetStudents: number;
}

const generateSections = () =>
  GENERATED_SECTION_SPECS.map((spec) => ({
    ...spec,
    courseCode: "OJT" as const,
  }));

const generateAdvisers = (
  sections: readonly SectionFixture[],
  options: GenerateOptions
) => {
  const advisers: AdviserFixture[] = [];

  for (
    let index = options.baseAdviserCount + 1;
    index <= options.targetAdvisers;
    index += 1
  ) {
    const section = getAt(sections, index - options.baseAdviserCount - 1);

    advisers.push({
      email: `adviser${index}@example.com`,
      key: `adviser${companyNumber(index)}`,
      name: personName(index + 100, "Prof. "),
      sectionCode: section.code,
    });
  }

  return advisers;
};

const generateCompanies = (options: GenerateOptions) => {
  const companies: CompanyFixture[] = [];
  const employers: EmployerFixture[] = [];

  for (
    let index = options.baseCompanyCount + 1;
    index <= options.targetCompanies;
    index += 1
  ) {
    const programIndex = index - options.baseCompanyCount - 1;

    const primaryProgram = getAt(
      options.programCodes,
      programIndex % options.programCodes.length
    );

    const secondaryProgram = getAt(
      options.programCodes,
      (programIndex + 1) % options.programCodes.length
    );

    const industry = getAt(INDUSTRIES, programIndex % INDUSTRIES.length);
    const city = getAt(CITIES, programIndex % CITIES.length);

    const status =
      index % 9 === 0 ? CompanyStatus.pending : CompanyStatus.approved;

    companies.push({
      address: `${100 + index} Sample Road, ${city}`,
      description: `Sample company ${index} supports ${industry.toLowerCase()} work for supervised OJT placements.`,
      industry,
      key: `company${companyNumber(index)}`,
      name: `Catalyst Sample ${industry} ${companyNumber(index)}`,
      phone: `+63 2 8555 ${String(2000 + index)}`,
      programCodes: [primaryProgram, secondaryProgram],
      status,
      website: `https://samplecompany${companyNumber(index)}.example`,
    });
    employers.push({
      companyKey: `company${companyNumber(index)}`,
      email: `employer${index}@example.com`,
      key: `employer${companyNumber(index)}`,
      name: personName(index + 300),
    });
  }

  return { companies, employers };
};

const postingStatus = (index: number) => {
  if (index % 12 === 0) {
    return PostingStatus.draft;
  }

  if (index % 12 === 5) {
    return PostingStatus.closed;
  }

  return PostingStatus.published;
};

const generatePostings = (
  companies: readonly CompanyFixture[],
  options: GenerateOptions
) =>
  companies.map((fixture, postingIndex) => {
    const role = getAt(ROLE_TITLES, postingIndex % ROLE_TITLES.length);
    const city = getAt(CITIES, postingIndex % CITIES.length);

    return {
      companyKey: fixture.key,
      conditions:
        postingIndex % 4 === 0 ? "Coursework in the program area." : undefined,
      description: `Assist the ${fixture.industry.toLowerCase()} team with documented work and a supervisor review.`,
      key: `${fixture.key}-intern`,
      location: city,
      programCode: getAt(fixture.programCodes, 0) ?? "bsis",
      slots: 50,
      status: postingStatus(postingIndex),
      title: `${role} ${postingIndex + options.baseCompanyCount + 1}`,
      workMode:
        getAt(
          [WorkMode.onsite, WorkMode.hybrid, WorkMode.remote],
          postingIndex % 3
        ) ?? WorkMode.onsite,
    };
  });

const generateStudents = (
  sections: readonly SectionFixture[],
  options: GenerateOptions
) => {
  const students: StudentFixture[] = [];

  for (
    let index = options.baseStudentCount + 1;
    index <= options.targetStudents;
    index += 1
  ) {
    const section = getAt(
      sections,
      (index - options.baseStudentCount - 1) % sections.length
    );

    const nameIndex = index + 500;

    students.push({
      email: `student${index}@example.com`,
      firstName: getAt(FIRST_NAMES, nameIndex % FIRST_NAMES.length),
      key: `student${index}`,
      lastName: getAt(
        LAST_NAMES,
        Math.floor(nameIndex / FIRST_NAMES.length) % LAST_NAMES.length
      ),
      middleName: middleName(nameIndex),
      name: personName(nameIndex),
      programCode: section.programCode,
      sectionCode: section.code,
      studentId: String(20_260_000 + index),
      yearLevel: section.yearLevel,
    });
  }

  return students;
};

const postingFor = (
  student: StudentFixture,
  index: number,
  postings: readonly PostingFixture[]
) => {
  const matches = postings.filter(
    (posting) => posting.programCode === student.programCode
  );

  const pool = matches.length > 0 ? matches : postings;

  const offset =
    matches.length > 0 ? index % matches.length : index % pool.length;

  return getAt(pool, offset);
};

const decisionDaysAgo = (status: ApplicationStatus, index: number) =>
  status === ApplicationStatus.accepted ||
  status === ApplicationStatus.rejected ||
  status === ApplicationStatus.offered
    ? 2 + (index % 4)
    : undefined;

const generateApplications = (
  students: readonly StudentFixture[],
  postings: readonly PostingFixture[]
) =>
  students.map((student, studentIndex) => {
    const index = studentIndex + 1;
    const posting = postingFor(student, index, postings);

    const status = getAt(
      APPLICATION_STATUSES,
      (index - 1) % APPLICATION_STATUSES.length
    );

    return {
      coverLetter: index % 3 === 0,
      decidedDaysAgo: decisionDaysAgo(status, index),
      key: `gen-${student.key}`,
      postingKey: posting.key,
      rejectionReason:
        status === ApplicationStatus.rejected
          ? "The placement window closed before the review."
          : undefined,
      status,
      studentKey: student.key,
      submittedDaysAgo: 5 + (index % 40),
      withdrawnDaysAgo:
        status === ApplicationStatus.withdrawn ? 1 + (index % 3) : undefined,
    } satisfies ApplicationFixture;
  });

const usesInterview = (status: ApplicationStatus) =>
  status === ApplicationStatus.interview ||
  status === ApplicationStatus.shortlisted;

const generateInterviews = (
  applications: readonly ApplicationFixture[],
  postingByKey: ReadonlyMap<string, PostingFixture>
) => {
  const interviews: InterviewFixture[] = [];

  for (const [index, fixture] of applications.entries()) {
    const sequence = index + 1;

    if (!usesInterview(fixture.status) || sequence % 2 !== 0) {
      continue;
    }

    const posting = getOrThrow(postingByKey, fixture.postingKey);

    interviews.push({
      applicationKey: fixture.key,
      companyKey: posting.companyKey,
      location: `${getAt(CITIES, sequence % CITIES.length)} office`,
      mode:
        getAt(
          [InterviewMode.onsite, InterviewMode.video, InterviewMode.phone],
          sequence % 3
        ) ?? InterviewMode.onsite,
      notes: `Panel check ${sequence} for the ${posting.title} role.`,
      offsetDays: 2 + (sequence % 5),
    });
  }

  return interviews;
};

const generateOffers = (
  applications: readonly ApplicationFixture[],
  postingByKey: ReadonlyMap<string, PostingFixture>
) => {
  const offers: OfferFixture[] = [];

  for (const [index, fixture] of applications.entries()) {
    const accepted = fixture.status === ApplicationStatus.accepted;

    if (!accepted && fixture.status !== ApplicationStatus.offered) {
      continue;
    }

    const posting = getOrThrow(postingByKey, fixture.postingKey);

    offers.push({
      applicationKey: fixture.key,
      companyKey: posting.companyKey,
      respondedDaysAgo: accepted ? 2 + (index % 3) : undefined,
      responseDeadlineOffset: accepted ? -3 : 7,
      status: accepted ? OfferStatus.accepted : OfferStatus.open,
    });
  }

  return offers;
};

const isGeneratedStudent = (
  studentKey: string,
  studentNumberByKey: ReadonlyMap<string, number>,
  baseStudentCount: number
) => (studentNumberByKey.get(studentKey) ?? 0) > baseStudentCount;

const generateWeeklyReports = (
  applications: readonly ApplicationFixture[],
  studentNumberByKey: ReadonlyMap<string, number>,
  baseStudentCount: number
) => {
  const reports: WeeklyReportFixture[] = [];

  for (const [index, fixture] of applications.entries()) {
    const sequence = index + 1;

    if (
      fixture.status !== ApplicationStatus.accepted ||
      !isGeneratedStudent(
        fixture.studentKey,
        studentNumberByKey,
        baseStudentCount
      )
    ) {
      continue;
    }

    const status = getAt(
      [
        WeeklyReportStatus.approved,
        WeeklyReportStatus.submitted,
        WeeklyReportStatus.superseded,
      ],
      sequence % 3
    );

    const approved = status === WeeklyReportStatus.approved;

    reports.push({
      approvedHours: approved ? 40 : 0,
      employerComment: approved
        ? `Supervisor check ${sequence} matches the daily log.`
        : undefined,
      placementKey: fixture.key,
      rejectionReason:
        status === WeeklyReportStatus.superseded
          ? "The daily entries need one correction."
          : undefined,
      revision: 1,
      status,
      weekOffset: -14 - (sequence % 4) * 7,
    });
  }

  return reports;
};

const generateEvaluations = (
  applications: readonly ApplicationFixture[],
  studentNumberByKey: ReadonlyMap<string, number>,
  baseStudentCount: number
) => {
  const evaluations: EvaluationFixture[] = [];

  for (const [index, fixture] of applications.entries()) {
    const sequence = index + 1;

    if (
      fixture.status !== ApplicationStatus.accepted ||
      !isGeneratedStudent(
        fixture.studentKey,
        studentNumberByKey,
        baseStudentCount
      )
    ) {
      continue;
    }

    for (const role of ["employer", "adviser"] as const) {
      evaluations.push({
        comments: `${role} review ${sequence} records steady progress on the OJT work.`,
        evaluatorRole: role,
        placementKey: fixture.key,
        scores: EVALUATION_CRITERIA.map((criterion, scoreIndex) => ({
          criterion,
          score: 3 + ((sequence + scoreIndex) % 3),
        })),
        status:
          sequence % 7 === 0
            ? EvaluationStatus.draft
            : EvaluationStatus.submitted,
        submittedDaysAgo: 2 + (sequence % 6),
        summaryScore: (3.8 + (sequence % 12) / 10).toFixed(2),
      });
    }
  }

  return evaluations;
};

export const generateFixtures = (options: GenerateOptions) => {
  const sections = generateSections();
  const advisers = generateAdvisers(sections, options);
  const { companies, employers } = generateCompanies(options);
  const postings = generatePostings(companies, options);
  const students = generateStudents(sections, options);

  const allStudents: readonly StudentFixture[] = [
    ...options.baseStudents,
    ...students,
  ];

  const studentNumberByKey = new Map(
    allStudents.map((student, index) => [student.key, index + 1])
  );

  const applications = generateApplications(allStudents, postings);

  const postingByKey = new Map(
    postings.map((posting) => [posting.key, posting])
  );

  return {
    advisers,
    applications,
    companies,
    employers,
    evaluations: generateEvaluations(
      applications,
      studentNumberByKey,
      options.baseStudentCount
    ),
    interviews: generateInterviews(applications, postingByKey),
    offers: generateOffers(applications, postingByKey),
    postings,
    sections,
    students,
    weeklyReports: generateWeeklyReports(
      applications,
      studentNumberByKey,
      options.baseStudentCount
    ),
  } satisfies GeneratedFixtures;
};
