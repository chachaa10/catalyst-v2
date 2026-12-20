import type { Database } from "@catalyst-v2/db";
import type {
  ApplicationStatus as DbApplicationStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type {
  ApplicationConflictReason,
  ApplicationDatabaseReason,
} from "@core/modules/applications/application/application-errors";
import {
  applicationConflictError,
  applicationDatabaseError,
  applicationValidationError,
  isApplicationError,
} from "@core/modules/applications/application/application-errors";
import { isNumericId, toBigIntId } from "@core/shared/keys";

export type TransactionClient = Parameters<
  Parameters<Database["$transaction"]>[0]
>[0];

export const ongoingPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

export const ongoingApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

export const terminalApplicationStatuses: DbApplicationStatus[] = [
  "offer_accepted",
  "rejected",
  "withdrawn",
  "closed",
];

export const outstandingExternalRequestStatuses = [
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
] as const;

export const activeStudentApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

export const withdrawableApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

export const asApplicationError = (
  cause: unknown,
  reason: ApplicationDatabaseReason
) => {
  if (isApplicationError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isApplicationError(cause.cause)) {
    return cause.cause;
  }

  return applicationDatabaseError(reason, cause);
};

export const slugOrIdWhere = (value: string) => {
  if (isNumericId(value)) {
    return { OR: [{ slug: value }, { id: BigInt(value) }] };
  }

  return { slug: value };
};

export const philippineDeadlineEndMs = (deadline: Date) =>
  deadline.getTime() + 86_400_000 - 8 * 3_600_000 - 1;

export const dateOnly = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

export const metadataOf = (value: Prisma.JsonValue | null | undefined) => {
  if (value === null || value === undefined || typeof value !== "object") {
    return null;
  }

  if (Array.isArray(value)) {
    return null;
  }

  return Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== "outcome")
  ) as Record<string, unknown>;
};

export const stringField = (
  record: Record<string, unknown> | null,
  key: string
) => {
  const value = record?.[key];

  return typeof value === "string" ? value : null;
};

export const numberField = (
  record: Record<string, unknown> | null,
  key: string
) => {
  const value = record?.[key];

  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

export const nestedRecord = (
  record: Record<string, unknown> | null,
  key: string
) => {
  const value = record?.[key];

  if (
    value === null ||
    value === undefined ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return null;
  }

  return value as Record<string, unknown>;
};

export const postingProgramSelect = {
  program: {
    select: {
      abbreviation: true,
      id: true,
      name: true,
      ojtStartYear: true,
      requiredHoursDefault: true,
      slug: true,
    },
  },
  programId: true,
} as const;

export const postingSkillSelect = {
  skill: { select: { name: true, slug: true } },
  skillType: true,
} as const;

export const studentPostingSelect = {
  allowanceCentavos: true,
  allowReapply: true,
  archivedAt: true,
  availableSlots: true,
  company: {
    select: {
      address: true,
      archivedAt: true,
      description: true,
      employerUserId: true,
      id: true,
      industry: true,
      registeredName: true,
      slug: true,
      status: true,
      suspendedAt: true,
      website: true,
    },
  },
  companyId: true,
  deadline: true,
  description: true,
  eligibleAllPrograms: true,
  expectedStartDate: true,
  id: true,
  location: true,
  positionTitle: true,
  postingPrograms: {
    orderBy: { programId: "asc" },
    select: postingProgramSelect,
  },
  postingSkills: {
    orderBy: { id: "asc" },
    select: postingSkillSelect,
  },
  qualifications: true,
  responsibilities: true,
  schedule: true,
  slug: true,
  status: true,
  workArrangement: true,
} as const satisfies Prisma.PostingSelect;

export type StudentPostingRecord = Prisma.PostingGetPayload<{
  select: typeof studentPostingSelect;
}>;

export const studentOfferWithPostingSelect = {
  application: {
    select: {
      id: true,
      slug: true,
      status: true,
      studentId: true,
      posting: { select: studentPostingSelect },
    },
  },
  applicationId: true,
  createdAt: true,
  expiresAt: true,
  id: true,
  respondedAt: true,
  senderNote: true,
  slug: true,
  status: true,
} as const satisfies Prisma.OfferSelect;

export type StudentOfferRecord = Prisma.OfferGetPayload<{
  select: typeof studentOfferWithPostingSelect;
}>;

export const studentApplicationSelect = {
  appliedAt: true,
  coverNote: true,
  decidedAt: true,
  enrollment: {
    select: {
      id: true,
      program: {
        select: {
          abbreviation: true,
          id: true,
          name: true,
          ojtStartYear: true,
          requiredHoursDefault: true,
          slug: true,
        },
      },
      programId: true,
      section: { select: { generatedName: true, id: true, slug: true } },
      sectionId: true,
      status: true,
      term: { select: { id: true, name: true, status: true } },
      termId: true,
      yearLevel: true,
    },
  },
  enrollmentId: true,
  id: true,
  offers: {
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      expiresAt: true,
      id: true,
      respondedAt: true,
      senderNote: true,
      slug: true,
      status: true,
    },
  },
  placement: {
    select: {
      adviser: { select: { name: true } },
      id: true,
      requiredHoursSnapshot: true,
      slug: true,
      status: true,
    },
  },
  posting: {
    select: studentPostingSelect,
  },
  postingId: true,
  rejectionReason: true,
  resumeFile: {
    select: {
      createdAt: true,
      id: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
    },
  },
  resumeFileId: true,
  slug: true,
  status: true,
  student: {
    select: {
      email: true,
      givenName: true,
      id: true,
      name: true,
      phoneNumber: true,
      slug: true,
      surname: true,
    },
  },
  studentId: true,
} as const satisfies Prisma.ApplicationSelect;

export type StudentApplicationRecord = Prisma.ApplicationGetPayload<{
  select: typeof studentApplicationSelect;
}>;

export const enrollmentDisplaySelect = {
  id: true,
  program: {
    select: {
      abbreviation: true,
      id: true,
      name: true,
      ojtStartYear: true,
      requiredHoursDefault: true,
      slug: true,
    },
  },
  programId: true,
  section: { select: { generatedName: true, id: true, slug: true } },
  sectionId: true,
  status: true,
  term: { select: { id: true, name: true, status: true } },
  termId: true,
  yearLevel: true,
} as const satisfies Prisma.EnrollmentSelect;

export type EnrollmentRecord = Prisma.EnrollmentGetPayload<{
  select: typeof enrollmentDisplaySelect;
}>;

export const activeEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint
) =>
  await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: enrollmentDisplaySelect,
    where: { status: "enrolled", studentId, term: { status: "active" } },
  });

export const latestEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint
) =>
  await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: enrollmentDisplaySelect,
    where: { studentId },
  });

export const ongoingPlacementFor = async (
  client: TransactionClient,
  studentId: bigint
) =>
  await client.placement.findFirst({
    select: { id: true, slug: true, status: true },
    where: { status: { in: [...ongoingPlacementStatuses] }, studentId },
  });

export const ongoingPlacementCountFor = async (
  client: TransactionClient,
  postingId: bigint
) =>
  await client.placement.count({
    where: { postingId, status: { in: [...ongoingPlacementStatuses] } },
  });

export const liveOfferCountFor = async (
  client: TransactionClient,
  postingId: bigint,
  now: Date,
  excludeOfferId?: bigint
) =>
  await client.offer.count({
    where: {
      ...(excludeOfferId === undefined ? {} : { id: { not: excludeOfferId } }),
      application: { postingId },
      expiresAt: { gt: now },
      status: "pending",
    },
  });

export const freeSlotsForPosting = async (
  client: TransactionClient,
  posting: { availableSlots: number; id: bigint },
  now: Date,
  excludeOfferId?: bigint
) => {
  const placements = await ongoingPlacementCountFor(client, posting.id);

  const offers = await liveOfferCountFor(
    client,
    posting.id,
    now,
    excludeOfferId
  );

  return posting.availableSlots - placements - offers;
};

export const firstPostingOpenReasonFor = (input: {
  now: Date;
  posting: StudentPostingRecord;
}) => {
  const { posting } = input;
  const { company } = posting;

  if (company.archivedAt !== null) {
    return "company_unavailable";
  }

  if (company.suspendedAt !== null || company.status === "suspended") {
    return "company_suspended";
  }

  if (company.status !== "verified") {
    return "company_unverified";
  }

  if (posting.archivedAt !== null || posting.status !== "published") {
    return "posting_not_open";
  }

  if (philippineDeadlineEndMs(posting.deadline) < input.now.getTime()) {
    return "application_deadline_passed";
  }

  return null;
};

interface EligibilityProblemRecord {
  readonly message: string;
  readonly reason: ApplicationConflictReason;
  readonly requiredYearLevel?: number;
}

const eligibilityProblemRecordsFor = (input: {
  enrollment: EnrollmentRecord | null;
  hasPlacement: boolean;
  posting: StudentPostingRecord;
}) => {
  const { enrollment, posting } = input;
  const problems: EligibilityProblemRecord[] = [];

  if (input.hasPlacement) {
    problems.push({
      message: "You already hold an ongoing placement.",
      reason: "ongoing_placement_exists",
    });
  }

  if (
    enrollment === null ||
    enrollment.status !== "enrolled" ||
    enrollment.term.status !== "active"
  ) {
    problems.push({
      message: "You must be enrolled in the active term.",
      reason: "enrollment_required",
    });

    return problems;
  }

  const matched = posting.postingPrograms.find(
    (row) => row.programId === enrollment.programId
  );

  if (!posting.eligibleAllPrograms && matched === undefined) {
    problems.push({
      message: "This posting is for another program.",
      reason: "posting_program_mismatch",
    });
  }

  const startYear =
    matched?.program.ojtStartYear ?? enrollment.program.ojtStartYear;

  if (enrollment.yearLevel < startYear) {
    problems.push({
      message: `This posting needs year level ${startYear} or higher.`,
      reason: "posting_year_level_too_low",
      requiredYearLevel: startYear,
    });
  }

  return problems;
};

export const eligibilityProblemsForEnrollment = (input: {
  enrollment: EnrollmentRecord | null;
  hasPlacement: boolean;
  posting: StudentPostingRecord;
}) => eligibilityProblemRecordsFor(input).map((problem) => problem.message);

export const firstEligibilityConflictFor = (input: {
  enrollment: EnrollmentRecord | null;
  hasPlacement: boolean;
  posting: StudentPostingRecord;
}) => {
  const [first] = eligibilityProblemRecordsFor(input);

  if (first === undefined) {
    return null;
  }

  return applicationConflictError(first.reason, first.requiredYearLevel);
};

const adviserScopeScore = (assignment: {
  readonly programId: bigint | null;
  readonly sectionId: bigint | null;
  readonly yearLevel: number | null;
}) =>
  (assignment.sectionId === null ? 0 : 4) +
  (assignment.programId === null ? 0 : 2) +
  (assignment.yearLevel === null ? 0 : 1);

export const resolveAdviserIdFor = async (
  client: TransactionClient,
  enrollment: EnrollmentRecord
) => {
  const sectionMatches =
    enrollment.sectionId === null
      ? [{ sectionId: null }]
      : [{ sectionId: null }, { sectionId: enrollment.sectionId }];

  const assignments = await client.adviserAssignment.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: {
      adviserId: true,
      programId: true,
      sectionId: true,
      yearLevel: true,
    },
    where: {
      AND: [
        { OR: sectionMatches },
        { OR: [{ programId: null }, { programId: enrollment.programId }] },
        {
          OR: [{ yearLevel: null }, { yearLevel: enrollment.yearLevel }],
        },
      ],
      status: "active",
      termId: enrollment.termId,
    },
  });

  const ordered = [...assignments].sort(
    (left, right) => adviserScopeScore(right) - adviserScopeScore(left)
  );

  return ordered[0]?.adviserId ?? null;
};

export const requireStudentUserId = (userId: string) => {
  const id = toBigIntId(userId);

  if (id === null) {
    throw applicationValidationError("student_record_missing");
  }

  return id;
};
