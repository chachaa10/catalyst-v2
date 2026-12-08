import type {
  ClearanceDocumentKind,
  DocumentType,
  NarrativeSubmissionStatus,
  OjtTemplateKind,
  PlacementClearanceDecision,
  PlacementClearanceStatus,
  PlacementStatus,
  RecruitmentReviewKind,
  RecruitmentSubmissionStatus,
  WarSubmissionStatus,
} from "../generated/client";
import { generateOjtFixtures } from "./generate-ojt";
import { BASE_STUDENTS } from "./seed.fixture";

export interface PlacementFixture {
  endedReason?: string;
  endsOffset: number;
  startsOffset: number;
  status: PlacementStatus;
  supervisorName: string;
}

export interface ClearanceRevisionFixture {
  decision: PlacementClearanceDecision;
  evidence: readonly ClearanceDocumentKind[];
  returnReason?: string;
  submittedDaysAgo: number;
}

export interface ClearanceFixture {
  applicationKey?: string;
  companyKey?: string;
  key: string;
  outsideCompanyAddress?: string;
  outsideCompanyName?: string;

  placement?: PlacementFixture;
  revisions: readonly ClearanceRevisionFixture[];
  status: PlacementClearanceStatus;
  studentKey: string;
}

export const BASE_CLEARANCES: readonly ClearanceFixture[] = [
  {
    applicationKey: "maria-northwind-support",
    companyKey: "northwind",
    key: "maria-northwind-support",
    placement: {
      endsOffset: 30,
      startsOffset: -60,
      status: "active",
      supervisorName: "Rafael Dizon",
    },
    revisions: [
      {
        decision: "returned",
        evidence: ["company_acceptance"],
        returnReason:
          "The MOA and the SCR need the attorney seal. Bring the full set again.",
        submittedDaysAgo: 66,
      },
      {
        decision: "cleared",
        evidence: [
          "company_acceptance",
          "memorandum_of_agreement",
          "statement_of_co_responsibility",
        ],
        submittedDaysAgo: 62,
      },
    ],
    status: "cleared",
    studentKey: "maria",
  },
  {
    applicationKey: "ana-northwind-data",
    companyKey: "northwind",
    key: "ana-northwind-data",
    placement: {
      endsOffset: 30,
      startsOffset: -58,
      status: "active",
      supervisorName: "Rafael Dizon",
    },
    revisions: [
      {
        decision: "cleared",
        evidence: [
          "company_acceptance",
          "memorandum_of_agreement",
          "statement_of_co_responsibility",
        ],
        submittedDaysAgo: 60,
      },
    ],
    status: "cleared",
    studentKey: "ana",
  },
  {
    applicationKey: "jose-bluehorizon-ops",
    companyKey: "bluehorizon",
    key: "jose-bluehorizon-ops",
    placement: {
      endedReason: "Required hours completed.",
      endsOffset: -5,
      startsOffset: -95,
      status: "completed",
      supervisorName: "Marisol Bautista",
    },
    revisions: [
      {
        decision: "cleared",
        evidence: [
          "company_acceptance",
          "memorandum_of_agreement",
          "statement_of_co_responsibility",
        ],
        submittedDaysAgo: 97,
      },
    ],
    status: "cleared",
    studentKey: "jose",
  },
  {
    applicationKey: "paolo-summit-project",
    companyKey: "summit",
    key: "paolo-summit-project",
    placement: {
      endsOffset: 30,
      startsOffset: -55,
      status: "active",
      supervisorName: "Manuel Roxas",
    },
    revisions: [
      {
        decision: "cleared",
        evidence: [
          "company_acceptance",
          "memorandum_of_agreement",
          "statement_of_co_responsibility",
        ],
        submittedDaysAgo: 57,
      },
    ],
    status: "cleared",
    studentKey: "paolo",
  },
  {
    applicationKey: "sofia-metrocare-hr",
    companyKey: "metrocare",
    key: "sofia-metrocare-hr",
    placement: {
      endsOffset: 30,
      startsOffset: -56,
      status: "active",
      supervisorName: "Teresa Salazar",
    },
    revisions: [
      {
        decision: "cleared",
        evidence: [
          "company_acceptance",
          "memorandum_of_agreement",
          "statement_of_co_responsibility",
        ],
        submittedDaysAgo: 58,
      },
    ],
    status: "cleared",
    studentKey: "sofia",
  },
  {
    applicationKey: "isabela-metrocare-patient",
    companyKey: "metrocare",
    key: "isabela-metrocare-patient",
    revisions: [
      {
        decision: "in_review",
        evidence: ["company_acceptance"],
        submittedDaysAgo: 2,
      },
    ],
    status: "pending",
    studentKey: "isabela",
  },
  {
    key: "camille-outside-host",
    outsideCompanyAddress: "Km 12, Bucal Road, Calamba, Laguna",
    outsideCompanyName: "San Isidro Community Clinic",
    placement: {
      endedReason: "Required hours completed.",
      endsOffset: -8,
      startsOffset: -100,
      status: "completed",
      supervisorName: "Benedicto Salcedo",
    },
    revisions: [
      {
        decision: "returned",
        evidence: ["company_acceptance"],
        returnReason:
          "The SCR guardian page is not signed. Bring the full set again.",
        submittedDaysAgo: 104,
      },
      {
        decision: "cleared",
        evidence: [
          "company_acceptance",
          "memorandum_of_agreement",
          "statement_of_co_responsibility",
        ],
        submittedDaysAgo: 101,
      },
    ],
    status: "cleared",
    studentKey: "camille",
  },
];

export interface JournalEntryFixture {
  body: string;
  entryOffset: number;
  key: string;
  placementKey: string;
}

export const BASE_JOURNAL_ENTRIES: readonly JournalEntryFixture[] = [
  {
    body: "Set up the onboarding laptop and the account for the new service desk staff.",
    entryOffset: -10,
    key: "maria-journal-1",
    placementKey: "maria-northwind-support",
  },
  {
    body: "Recorded 12 ticket details in the tracker and checked the field labels.",
    entryOffset: -9,
    key: "maria-journal-2",
    placementKey: "maria-northwind-support",
  },
  {
    body: "Checked 4 network cabinets with the senior technician.",
    entryOffset: -3,
    key: "maria-journal-3",
    placementKey: "maria-northwind-support",
  },
  {
    body: "Assisted 6 patients at the community clinic front desk.",
    entryOffset: -20,
    key: "camille-journal-1",
    placementKey: "camille-outside-host",
  },
  {
    body: "Sorted 40 patient record folders and updated the logbook.",
    entryOffset: -19,
    key: "camille-journal-2",
    placementKey: "camille-outside-host",
  },
  {
    body: "Reviewed the site minutes of the meeting and listed 5 action items.",
    entryOffset: -8,
    key: "paolo-journal-1",
    placementKey: "paolo-summit-project",
  },
];

export interface WarDraftDayFixture {
  accomplishments: string;

  dayIndex: number;
  netMinutes: number;
  timeRanges: readonly { startMinute: number; endMinute: number }[];
}

export interface WarDraftFixture {
  days: readonly WarDraftDayFixture[];
  department: string;
  reportKey: string;
  supervisorContact: string;
  supervisorName: string;
}

export interface WarRevisionFixture {
  contentSeed: string;
  decidedDaysAfter?: number;
  recordedMinutes?: number;
  returnReason?: string;
  status: WarSubmissionStatus;

  submittedDaysAfterWeekEnd: number;
}

export interface WarWeekFixture {
  draft?: WarDraftFixture;
  key: string;
  placementKey: string;
  revisions: readonly WarRevisionFixture[];

  weekOffset: number;
  weekNumber: number;
}

const recordedWeeks = (
  placementKey: string,
  count: number,
  minutes: number,
  firstWeekOffset: number
) =>
  Array.from({ length: count }, (_item, index) => ({
    key: `${placementKey}-week-${index + 1}`,
    placementKey,
    revisions: [
      {
        contentSeed: `signed-war-${placementKey}-${index + 1}`,
        decidedDaysAfter: 1,
        recordedMinutes: minutes,
        status: "recorded",
        submittedDaysAfterWeekEnd: 1,
      },
    ],
    weekNumber: index + 1,
    weekOffset: firstWeekOffset + index,
  })) satisfies readonly WarWeekFixture[];

export const BASE_WAR_WEEKS: readonly WarWeekFixture[] = [
  {
    draft: {
      days: [
        {
          accomplishments: "Prepared 1 onboarding laptop and 1 staff account.",
          dayIndex: 0,
          netMinutes: 480,
          timeRanges: [
            { startMinute: 480, endMinute: 720 },
            { startMinute: 780, endMinute: 1020 },
          ],
        },
        {
          accomplishments: "Closed 6 service desk tickets.",
          dayIndex: 1,
          netMinutes: 480,
          timeRanges: [{ startMinute: 480, endMinute: 960 }],
        },
        {
          accomplishments: "Updated the 2 switch cabinet labels.",
          dayIndex: 2,
          netMinutes: 420,
          timeRanges: [{ startMinute: 480, endMinute: 900 }],
        },
      ],
      department: "Service Desk",
      reportKey: "maria-northwind-support-week-1",
      supervisorContact: "rafael.dizon@northwindsystems.example",
      supervisorName: "Rafael Dizon",
    },
    key: "maria-northwind-support-week-1",
    placementKey: "maria-northwind-support",
    revisions: [
      {
        contentSeed: "signed-war-maria-week-1",
        decidedDaysAfter: 2,
        recordedMinutes: 2400,
        status: "recorded",
        submittedDaysAfterWeekEnd: 1,
      },
    ],
    weekNumber: 5,
    weekOffset: -3,
  },
  {
    draft: {
      days: [
        {
          accomplishments: "Checked 10 backup jobs and logged 2 failures.",
          dayIndex: 0,
          netMinutes: 480,
          timeRanges: [{ startMinute: 480, endMinute: 960 }],
        },
        {
          accomplishments: "Answered 9 password reset requests.",
          dayIndex: 2,
          netMinutes: 480,
          timeRanges: [{ startMinute: 480, endMinute: 960 }],
        },
      ],
      department: "Service Desk",
      reportKey: "maria-northwind-support-week-2",
      supervisorContact: "rafael.dizon@northwindsystems.example",
      supervisorName: "Rafael Dizon",
    },
    key: "maria-northwind-support-week-2",
    placementKey: "maria-northwind-support",
    revisions: [
      {
        contentSeed: "unsigned-war-maria-week-2-r1",
        decidedDaysAfter: 1,
        returnReason:
          "The copy has no supervisor signature. Get the signature again and upload the signed copy.",
        status: "returned",
        submittedDaysAfterWeekEnd: 1,
      },
      {
        contentSeed: "signed-war-maria-week-2-r2",
        decidedDaysAfter: 2,
        recordedMinutes: 2400,
        status: "recorded",
        submittedDaysAfterWeekEnd: 3,
      },
    ],
    weekNumber: 6,
    weekOffset: -2,
  },
  {
    draft: {
      days: [
        {
          accomplishments: "Rebuilt 1 workstation image and tested 3 devices.",
          dayIndex: 0,
          netMinutes: 480,
          timeRanges: [{ startMinute: 480, endMinute: 960 }],
        },
      ],
      department: "Service Desk",
      reportKey: "maria-northwind-support-week-3",
      supervisorContact: "rafael.dizon@northwindsystems.example",
      supervisorName: "Rafael Dizon",
    },
    key: "maria-northwind-support-week-3",
    placementKey: "maria-northwind-support",
    revisions: [
      {
        contentSeed: "signed-war-maria-week-3-r1",
        status: "in_review",
        submittedDaysAfterWeekEnd: 1,
      },
    ],
    weekNumber: 7,
    weekOffset: -1,
  },
  {
    draft: {
      days: [
        {
          accomplishments: "Drafted 2 user guide pages for the printer setup.",
          dayIndex: 0,
          netMinutes: 480,
          timeRanges: [
            { startMinute: 480, endMinute: 720 },
            { startMinute: 780, endMinute: 1020 },
          ],
        },
        {
          accomplishments: "Checked 5 laptops for the software update.",
          dayIndex: 1,
          netMinutes: 300,
          timeRanges: [{ startMinute: 480, endMinute: 780 }],
        },
      ],
      department: "Service Desk",
      reportKey: "maria-northwind-support-week-4",
      supervisorContact: "rafael.dizon@northwindsystems.example",
      supervisorName: "Rafael Dizon",
    },
    key: "maria-northwind-support-week-4",
    placementKey: "maria-northwind-support",
    revisions: [],
    weekNumber: 8,
    weekOffset: 0,
  },
  {
    key: "ana-northwind-data-week-1",
    placementKey: "ana-northwind-data",
    revisions: [
      {
        contentSeed: "signed-war-ana-week-1",
        decidedDaysAfter: 1,
        recordedMinutes: 1200,
        status: "recorded",
        submittedDaysAfterWeekEnd: 1,
      },
    ],
    weekNumber: 1,
    weekOffset: -4,
  },
  {
    key: "ana-northwind-data-week-2",
    placementKey: "ana-northwind-data",
    revisions: [
      {
        contentSeed: "signed-war-ana-week-2",
        decidedDaysAfter: 1,
        recordedMinutes: 1200,
        status: "recorded",
        submittedDaysAfterWeekEnd: 1,
      },
    ],
    weekNumber: 2,
    weekOffset: -3,
  },
  ...recordedWeeks("jose-bluehorizon-ops", 8, 2400, -9),
  ...recordedWeeks("camille-outside-host", 11, 2400, -13),
  {
    draft: {
      days: [
        {
          accomplishments: "Prepared 4 project folders for the site visit.",
          dayIndex: 0,
          netMinutes: 480,
          timeRanges: [{ startMinute: 480, endMinute: 960 }],
        },
      ],
      department: "Project Controls",
      reportKey: "paolo-summit-project-week-1",
      supervisorContact: "manuel.roxas@summitbuilders.example",
      supervisorName: "Manuel Roxas",
    },
    key: "paolo-summit-project-week-1",
    placementKey: "paolo-summit-project",
    revisions: [
      {
        contentSeed: "unsigned-war-paolo-week-1-r1",
        decidedDaysAfter: 1,
        returnReason:
          "The weekly total does not match the daily hours. Correct the total and get the supervisor signature again.",
        status: "returned",
        submittedDaysAfterWeekEnd: 1,
      },
      {
        contentSeed: "signed-war-paolo-week-1-r2",
        status: "in_review",
        submittedDaysAfterWeekEnd: 4,
      },
    ],
    weekNumber: 1,
    weekOffset: -2,
  },
  {
    key: "sofia-metrocare-hr-week-1",
    placementKey: "sofia-metrocare-hr",
    revisions: [
      {
        contentSeed: "signed-war-sofia-week-1",
        decidedDaysAfter: 1,
        recordedMinutes: 2400,
        status: "recorded",
        submittedDaysAfterWeekEnd: 1,
      },
    ],
    weekNumber: 1,
    weekOffset: -4,
  },
];

export interface NarrativeRevisionFixture {
  contentSeed: string;
  decidedDaysAfter?: number;
  recordedMinutes?: number;
  returnReason?: string;
  status: NarrativeSubmissionStatus;
  submittedDaysAgo: number;
  targetMinutes?: number;
}

export interface NarrativeFixture {
  key: string;
  placementKey: string;
  revisions: readonly NarrativeRevisionFixture[];
}

export const BASE_NARRATIVES: readonly NarrativeFixture[] = [
  {
    key: "jose-narrative",
    placementKey: "jose-bluehorizon-ops",
    revisions: [
      {
        contentSeed: "narrative-jose-r1",
        decidedDaysAfter: 1,
        recordedMinutes: 19_200,
        status: "accepted",
        submittedDaysAgo: 6,
        targetMinutes: 18_000,
      },
    ],
  },
  {
    key: "camille-narrative",
    placementKey: "camille-outside-host",
    revisions: [
      {
        contentSeed: "narrative-camille-r1",
        decidedDaysAfter: 2,
        recordedMinutes: 26_400,
        status: "accepted",
        submittedDaysAgo: 11,
        targetMinutes: 25_800,
      },
    ],
  },
  {
    key: "ana-narrative",
    placementKey: "ana-northwind-data",
    revisions: [
      {
        contentSeed: "narrative-ana-r1",
        decidedDaysAfter: 1,
        returnReason:
          "The signed PEF is missing. Add the signed copy and submit the report again.",
        status: "returned",
        submittedDaysAgo: 5,
      },
      {
        contentSeed: "narrative-ana-r2",
        status: "in_review",
        submittedDaysAgo: 2,
      },
    ],
  },
  {
    key: "maria-narrative",
    placementKey: "maria-northwind-support",
    revisions: [
      {
        contentSeed: "narrative-maria-r1",
        decidedDaysAfter: 1,
        returnReason:
          "The report needs the signed WAR files and the signed PEF. The recorded hours are also below the program target.",
        status: "returned",
        submittedDaysAgo: 2,
      },
    ],
  },
];

export interface TemplateFixture {
  instructions: string;
  kind: OjtTemplateKind;
  publishedDaysAgo: number;
  retiredDaysAgo?: number;
  version: number;
}

export const OJT_TEMPLATES: readonly TemplateFixture[] = [
  {
    instructions:
      "Use the adviser-signed letter when you approach a company. Keep one copy for the folder.",
    kind: "endorsement_letter",
    publishedDaysAgo: 120,
    version: 1,
  },
  {
    instructions:
      "Bring the signed copy to the adviser with the sealed MOA and SCR.",
    kind: "company_acceptance",
    publishedDaysAgo: 120,
    version: 1,
  },
  {
    instructions:
      "The guardian page needs a signature. The SCR carries the attorney seal.",
    kind: "statement_of_co_responsibility",
    publishedDaysAgo: 120,
    version: 1,
  },
  {
    instructions:
      "Use the school draft. Do not change a clause without the adviser.",
    kind: "memorandum_of_agreement",
    publishedDaysAgo: 120,
    version: 1,
  },
  {
    instructions:
      "Fill the placement and schedule details and attach it to the Narrative Report.",
    kind: "apprentice_ledger",
    publishedDaysAgo: 120,
    version: 1,
  },
  {
    instructions:
      "Print the draft, get the supervisor signature, and upload the signed copy.",
    kind: "weekly_accomplishment_report",
    publishedDaysAgo: 200,
    retiredDaysAgo: 120,
    version: 1,
  },
  {
    instructions:
      "Print the draft, get the supervisor signature, and upload the signed copy. Enter net minutes for each day.",
    kind: "weekly_accomplishment_report",
    publishedDaysAgo: 120,
    version: 2,
  },
  {
    instructions:
      "Download this form when the adviser confirms that your recorded hours meet the target. The adviser signs first.",
    kind: "performance_evaluation_form",
    publishedDaysAgo: 120,
    version: 1,
  },
];

export interface RecruitmentSubmissionFixture {
  decisionItem?: string;
  decisionReason?: string;
  decidedDaysAgo?: number;
  evidence: readonly DocumentType[];
  status: RecruitmentSubmissionStatus;
  submittedDaysAgo: number;
}

export interface RecruitmentRequestFixture {
  auditorKey?: string;
  closedDaysAgo?: number;
  companyKey: string;
  conflictAuditorKey?: string;
  employerKey?: string;
  key: string;
  kind: RecruitmentReviewKind;
  submissions: readonly RecruitmentSubmissionFixture[];
}

export const BASE_RECRUITMENT_REQUESTS: readonly RecruitmentRequestFixture[] = [
  {
    auditorKey: "carmen",
    closedDaysAgo: 96,
    companyKey: "northwind",
    key: "northwind-registration",
    kind: "company_registration",
    submissions: [
      {
        decisionReason:
          "The certificate matches the company name and the registered address.",
        decidedDaysAgo: 96,
        evidence: ["registration"],
        status: "approved",
        submittedDaysAgo: 99,
      },
    ],
  },
  {
    auditorKey: "carmen",
    closedDaysAgo: 95,
    companyKey: "northwind",
    employerKey: "roberto",
    key: "northwind-representative",
    kind: "representative_authority",
    submissions: [
      {
        decisionReason:
          "The company contact confirmed the representative role from the official domain.",
        decidedDaysAgo: 95,
        evidence: ["representative_authority"],
        status: "approved",
        submittedDaysAgo: 98,
      },
    ],
  },
  {
    companyKey: "greenfield",
    conflictAuditorKey: "paolomendoza",
    key: "greenfield-registration",
    kind: "company_registration",
    submissions: [
      {
        evidence: ["registration"],
        status: "in_review",
        submittedDaysAgo: 3,
      },
    ],
  },
  {
    auditorKey: "carmen",
    companyKey: "greenfield",
    employerKey: "teresa",
    key: "greenfield-representative",
    kind: "representative_authority",
    submissions: [
      {
        decidedDaysAgo: 4,
        decisionItem: "Company email confirmation",
        decisionReason:
          "The confirmation uses a personal mailbox. Submit a company email or a letter from an official contact.",
        evidence: ["representative_authority"],
        status: "returned",
        submittedDaysAgo: 6,
      },
    ],
  },
];

export const TERMS_VERSION = {
  body: "Sample terms for local seed data. The school confirms the published text before the pilot.",
  effectiveDaysAgo: 30,
  needsAcceptance: true,
  publishedDaysAgo: 35,
  version: "2026-11-25",
} as const;

export const TERMS_PENDING_ACCEPTANCE = ["rafael"] as const;

export interface TargetChangeFixture {
  adviserKey: string;
  newTargetMinutes: number;
  oldTargetMinutes: number;
  programCode: string;
  recordedDaysAgo: number;
}

export const BASE_PROGRAM_TARGET_CHANGES: readonly TargetChangeFixture[] = [
  {
    adviserKey: "elena",
    newTargetMinutes: 25_800,
    oldTargetMinutes: 25_200,
    programCode: "bsis",
    recordedDaysAgo: 20,
  },
];

const generated = generateOjtFixtures(BASE_STUDENTS.length);

export const CLEARANCES: readonly ClearanceFixture[] = [
  ...BASE_CLEARANCES,
  ...generated.clearances,
];

export const JOURNAL_ENTRIES: readonly JournalEntryFixture[] = [
  ...BASE_JOURNAL_ENTRIES,
  ...generated.journalEntries,
];

export const WAR_WEEKS: readonly WarWeekFixture[] = [
  ...BASE_WAR_WEEKS,
  ...generated.warWeeks,
];

export const NARRATIVES: readonly NarrativeFixture[] = [
  ...BASE_NARRATIVES,
  ...generated.narratives,
];

export const RECRUITMENT_REQUESTS: readonly RecruitmentRequestFixture[] = [
  ...BASE_RECRUITMENT_REQUESTS,
  ...generated.recruitmentRequests,
];

export const PROGRAM_TARGET_CHANGES: readonly TargetChangeFixture[] = [
  ...BASE_PROGRAM_TARGET_CHANGES,
  ...generated.targetChanges,
];
