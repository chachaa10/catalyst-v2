import {
  ApplicationStatus,
  ClearanceDocumentKind,
  NarrativeSubmissionStatus,
  PlacementClearanceDecision,
  PlacementClearanceStatus,
  PlacementStatus,
  WarSubmissionStatus,
} from "../generated/client";
import type {
  ClearanceFixture,
  JournalEntryFixture,
  NarrativeFixture,
  RecruitmentRequestFixture,
  TargetChangeFixture,
  WarWeekFixture,
} from "./ojt.fixture";
import {
  ADVISERS,
  APPLICATIONS,
  COMPANIES,
  EMPLOYERS,
  POSTINGS,
  PROGRAMS,
  SECTIONS,
  STUDENTS,
} from "./seed.fixture";
import type {
  ApplicationFixture,
  PostingFixture,
  StudentFixture,
} from "./seed.fixture";
import { getAt, getOrThrow } from "./utils";

const CLEARANCE_EVIDENCE = [
  ClearanceDocumentKind.company_acceptance,
  ClearanceDocumentKind.memorandum_of_agreement,
  ClearanceDocumentKind.statement_of_co_responsibility,
] as const;

const SCORE_TARGETS = [18_000, 25_200, 25_800] as const;

export interface GeneratedOjtFixtures {
  clearances: ClearanceFixture[];
  journalEntries: JournalEntryFixture[];
  narratives: NarrativeFixture[];
  recruitmentRequests: RecruitmentRequestFixture[];
  targetChanges: TargetChangeFixture[];
  warWeeks: WarWeekFixture[];
}

interface OjtContext {
  adviserKeyByProgram: ReadonlyMap<string, string>;
  baseStudentCount: number;
  postingByKey: ReadonlyMap<string, PostingFixture>;
  studentByKey: ReadonlyMap<string, StudentFixture>;
  studentPositionByKey: ReadonlyMap<string, number>;
}

const buildAdviserKeyByProgram = () => {
  const keys = new Map<string, string>();

  for (const section of SECTIONS) {
    if (keys.has(section.programCode)) {
      continue;
    }

    const adviser = ADVISERS.find(
      (entry) => entry.sectionCode === section.code
    );

    if (adviser !== undefined) {
      keys.set(section.programCode, adviser.key);
    }
  }

  return keys;
};

const buildContext = (baseStudentCount: number) => ({
  adviserKeyByProgram: buildAdviserKeyByProgram(),
  baseStudentCount,
  postingByKey: new Map(POSTINGS.map((posting) => [posting.key, posting])),
  studentByKey: new Map(STUDENTS.map((student) => [student.key, student])),
  studentPositionByKey: new Map(
    STUDENTS.map((student, index) => [student.key, index + 1])
  ),
});

const eligibleApplications = (context: OjtContext) =>
  APPLICATIONS.filter((application) => {
    if (!application.key.startsWith("gen-")) {
      return false;
    }

    const position =
      context.studentPositionByKey.get(application.studentKey) ?? 0;

    return position > context.baseStudentCount;
  });

const applicationState = (application: ApplicationFixture) => {
  if (application.status === ApplicationStatus.accepted) {
    return "cleared";
  }

  if (
    application.status === ApplicationStatus.offered ||
    application.status === ApplicationStatus.interview ||
    application.status === ApplicationStatus.shortlisted
  ) {
    return "pending";
  }

  return "none";
};

const clearanceRevisions = (sequence: number, state: string) => {
  if (state === "pending") {
    return [
      {
        decision: PlacementClearanceDecision.in_review,
        evidence: [ClearanceDocumentKind.company_acceptance],
        submittedDaysAgo: 2 + (sequence % 5),
      },
    ];
  }

  if (sequence % 3 === 0) {
    return [
      {
        decision: PlacementClearanceDecision.returned,
        evidence: [ClearanceDocumentKind.company_acceptance],
        returnReason: "Submit the signed acceptance form again.",
        submittedDaysAgo: 70,
      },
      {
        decision: PlacementClearanceDecision.cleared,
        evidence: CLEARANCE_EVIDENCE,
        submittedDaysAgo: 66,
      },
    ];
  }

  return [
    {
      decision: PlacementClearanceDecision.cleared,
      evidence: CLEARANCE_EVIDENCE,
      submittedDaysAgo: 68,
    },
  ];
};

const placementFor = (sequence: number, state: string) => {
  if (state !== "cleared") {
    return null;
  }

  const completed = sequence % 6 === 0;

  return {
    endsOffset: completed ? -4 : 30,
    startsOffset: -62,
    status: completed ? PlacementStatus.completed : PlacementStatus.active,
    supervisorName: `Supervisor ${sequence}`,
  };
};

const generateClearances = (context: OjtContext) => {
  const rows: ClearanceFixture[] = [];

  for (const application of eligibleApplications(context)) {
    const state = applicationState(application);

    if (state === "none") {
      continue;
    }

    const student = getOrThrow(context.studentByKey, application.studentKey);
    const posting = getOrThrow(context.postingByKey, application.postingKey);

    const position = getOrThrow(
      context.studentPositionByKey,
      application.studentKey
    );

    const sequence = position - context.baseStudentCount;

    rows.push({
      applicationKey: application.key,
      companyKey: posting.companyKey,
      key: application.key,
      placement: placementFor(sequence, state) ?? undefined,
      revisions: clearanceRevisions(sequence, state),
      status:
        state === "cleared"
          ? PlacementClearanceStatus.cleared
          : PlacementClearanceStatus.pending,
      studentKey: student.key,
    });
  }

  return rows;
};

const generateJournals = (context: OjtContext) => {
  const rows: JournalEntryFixture[] = [];

  for (const application of eligibleApplications(context)) {
    if (applicationState(application) !== "cleared") {
      continue;
    }

    const student = getOrThrow(context.studentByKey, application.studentKey);
    const posting = getOrThrow(context.postingByKey, application.postingKey);

    const sequence =
      getOrThrow(context.studentPositionByKey, student.key) -
      context.baseStudentCount;

    rows.push({
      body: `Completed a documented task for ${posting.title} and recorded the supervisor note.`,
      entryOffset: -1 - (sequence % 14),
      key: `gen-journal-${student.key}`,
      placementKey: application.key,
    });
  }

  return rows;
};

const warDraftFor = (
  key: string,
  student: StudentFixture,
  posting: PostingFixture,
  sequence: number
) => {
  if (sequence % 2 === 0) {
    return null;
  }

  return {
    days: [
      {
        accomplishments: `Finished the first ${posting.title} checklist.`,
        dayIndex: 0,
        netMinutes: 480,
        timeRanges: [
          { startMinute: 480, endMinute: 720 },
          { startMinute: 780, endMinute: 1020 },
        ],
      },
      {
        accomplishments: `Reviewed the second ${posting.title} work log.`,
        dayIndex: 1,
        netMinutes: 420,
        timeRanges: [{ startMinute: 480, endMinute: 900 }],
      },
    ],
    department: "Operations",
    reportKey: `${key}-week-1`,
    supervisorContact: `supervisor${sequence}@example.com`,
    supervisorName: student.name,
  };
};

const generateWarWeeks = (context: OjtContext) => {
  const rows: WarWeekFixture[] = [];

  for (const application of eligibleApplications(context)) {
    if (applicationState(application) !== "cleared") {
      continue;
    }

    const student = getOrThrow(context.studentByKey, application.studentKey);
    const posting = getOrThrow(context.postingByKey, application.postingKey);

    const sequence =
      getOrThrow(context.studentPositionByKey, student.key) -
      context.baseStudentCount;

    rows.push({
      draft:
        warDraftFor(application.key, student, posting, sequence) ?? undefined,
      key: `${application.key}-week-1`,
      placementKey: application.key,
      revisions: [
        {
          contentSeed: `gen-war-${student.key}-1`,
          decidedDaysAfter: 1,
          recordedMinutes: 480,
          status: WarSubmissionStatus.recorded,
          submittedDaysAfterWeekEnd: 1,
        },
      ],
      weekOffset: -2,
      weekNumber: 1,
    });
  }

  return rows;
};

const generateNarratives = (context: OjtContext) => {
  const rows: NarrativeFixture[] = [];

  for (const application of eligibleApplications(context)) {
    const student = getOrThrow(context.studentByKey, application.studentKey);

    const sequence =
      getOrThrow(context.studentPositionByKey, student.key) -
      context.baseStudentCount;

    if (applicationState(application) !== "cleared" || sequence % 6 !== 0) {
      continue;
    }

    rows.push({
      key: `gen-narrative-${student.key}`,
      placementKey: application.key,
      revisions: [
        {
          contentSeed: `gen-narrative-${student.key}-1`,
          decidedDaysAfter: 1,
          recordedMinutes: 19_200,
          status: NarrativeSubmissionStatus.accepted,
          submittedDaysAgo: 4 + (sequence % 6),
          targetMinutes: getAt(SCORE_TARGETS, sequence % SCORE_TARGETS.length),
        },
      ],
    });
  }

  return rows;
};

const companyIndex = (key: string) =>
  Math.trunc(Number(key.replace("company", "")));

const registrationRequest = (
  companyKey: string,
  index: number,
  auditorKey: string
) => {
  const closedDaysAgo = 20 + (index % 30);

  return {
    auditorKey,
    closedDaysAgo,
    companyKey,
    key: `${companyKey}-registration`,
    kind: "company_registration",
    submissions: [
      {
        decisionReason:
          "The registration details match the submitted documents.",
        decidedDaysAgo: closedDaysAgo,
        evidence: ["registration"],
        status: "approved",
        submittedDaysAgo: closedDaysAgo + 3,
      },
    ],
  } satisfies RecruitmentRequestFixture;
};

const representativeRequest = (
  companyKey: string,
  employerKey: string,
  index: number,
  auditorKey: string,
  conflict: boolean
) => {
  if (conflict) {
    return {
      auditorKey,
      companyKey,
      conflictAuditorKey: "paolomendoza",
      employerKey,
      key: `${companyKey}-representative`,
      kind: "representative_authority",
      submissions: [
        {
          evidence: ["representative_authority"],
          status: "in_review",
          submittedDaysAgo: 3,
        },
      ],
    } satisfies RecruitmentRequestFixture;
  }

  const closedDaysAgo = 20 + (index % 30);

  return {
    auditorKey,
    closedDaysAgo,
    companyKey,
    employerKey,
    key: `${companyKey}-representative`,
    kind: "representative_authority",
    submissions: [
      {
        decisionReason:
          "The company representative was confirmed from the official contact.",
        decidedDaysAgo: closedDaysAgo,
        evidence: ["representative_authority"],
        status: "approved",
        submittedDaysAgo: closedDaysAgo + 2,
      },
    ],
  } satisfies RecruitmentRequestFixture;
};

const generateRecruitmentRequests = () => {
  const employerByCompany = new Map(
    EMPLOYERS.map((employer) => [employer.companyKey, employer])
  );

  const rows: RecruitmentRequestFixture[] = [];

  for (const company of COMPANIES) {
    if (!company.key.startsWith("company")) {
      continue;
    }

    const index = companyIndex(company.key);
    const employer = getOrThrow(employerByCompany, company.key);
    const auditorKey = index % 2 === 0 ? "carmen" : "paolomendoza";

    rows.push(
      registrationRequest(company.key, index, auditorKey),
      representativeRequest(
        company.key,
        employer.key,
        index,
        auditorKey,
        index % 10 === 0
      )
    );
  }

  return rows;
};

const generateTargetChanges = (
  adviserKeyByProgram: ReadonlyMap<string, string>
) => {
  const rows: TargetChangeFixture[] = [];

  for (const program of PROGRAMS) {
    const adviserKey = adviserKeyByProgram.get(program.code);

    if (adviserKey === undefined || program.code === "bsis") {
      continue;
    }

    const legacyTarget =
      "ojtTargetMinutes" in program ? program.ojtTargetMinutes : undefined;

    const oldTargetMinutes = legacyTarget ?? 25_200;

    rows.push({
      adviserKey,
      newTargetMinutes: oldTargetMinutes + 600,
      oldTargetMinutes,
      programCode: program.code,
      recordedDaysAgo: 12 + rows.length,
    });
  }

  return rows;
};

export const generateOjtFixtures = (baseStudentCount: number) => {
  const context = buildContext(baseStudentCount);

  return {
    clearances: generateClearances(context),
    journalEntries: generateJournals(context),
    narratives: generateNarratives(context),
    recruitmentRequests: generateRecruitmentRequests(),
    targetChanges: generateTargetChanges(context.adviserKeyByProgram),
    warWeeks: generateWarWeeks(context),
  } satisfies GeneratedOjtFixtures;
};
