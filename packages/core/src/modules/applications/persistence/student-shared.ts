import type { Database } from "@catalyst-v2/db";
import type {
  ApplicationStatus as DbApplicationStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type { ApplicationDatabaseReason } from "@core/modules/applications/application/application-errors";
import {
  applicationConflictError,
  applicationDatabaseError,
  applicationValidationError,
  isApplicationError,
} from "@core/modules/applications/application/application-errors";
import { firstEligibilityProblemFor } from "@core/modules/applications/domain/application-rules";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Option, Result, Schema } from "effect";

import {
  adviserAssignmentScopeSchema,
  enrollmentRecordSchema,
  placementSummarySchema,
} from "./application-row-schemas";

const databaseErrorInfoSchema = Schema.Struct({
  cause: Schema.optional(Schema.Unknown),
  code: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  meta: Schema.optional(
    Schema.Struct({
      constraint: Schema.optional(Schema.String),
      target: Schema.optional(
        Schema.Union([Schema.String, Schema.Array(Schema.String)])
      ),
    })
  ),
});

type DatabaseErrorInfo = Schema.Schema.Type<typeof databaseErrorInfoSchema>;

const uniqueApplicationViolation = (info: DatabaseErrorInfo) => {
  if (info.code !== "P2002") {
    return false;
  }

  const target = info.meta?.target;
  const targetText = Array.isArray(target) ? target.join(" ") : (target ?? "");

  const hasTarget =
    targetText.includes("student_id") && targetText.includes("posting_id");

  const mentionsConstraint =
    info.meta?.constraint?.includes("uq_one_ongoing_application") ?? false;

  const mentionsMessage =
    info.message?.includes("uq_one_ongoing_application") ?? false;

  return hasTarget || mentionsConstraint || mentionsMessage;
};

const uniquePendingOfferViolation = (info: DatabaseErrorInfo) => {
  if (info.code !== "P2002") {
    return false;
  }

  return (
    (info.meta?.constraint?.includes("uq_one_pending_offer_per_application") ??
      false) ||
    (info.message?.includes("uq_one_pending_offer_per_application") ?? false)
  );
};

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

export { ongoingApplicationStatuses } from "./competing-records";

export const applicationDocumentUploadTypes = [
  "endorsement_letter",
  "other",
  "resume",
] as const;

export type ApplicationDocumentUploadType =
  (typeof applicationDocumentUploadTypes)[number];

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

  const directInfo = Option.getOrUndefined(
    Schema.decodeUnknownOption(databaseErrorInfoSchema)(cause)
  );

  const wrappedCause = cause instanceof Error ? cause.cause : undefined;

  const wrappedInfo = Option.getOrUndefined(
    Schema.decodeUnknownOption(databaseErrorInfoSchema)(wrappedCause)
  );

  if (
    (directInfo !== undefined && uniqueApplicationViolation(directInfo)) ||
    (wrappedInfo !== undefined && uniqueApplicationViolation(wrappedInfo))
  ) {
    return applicationConflictError("application_already_open");
  }

  if (
    (directInfo !== undefined && uniquePendingOfferViolation(directInfo)) ||
    (wrappedInfo !== undefined && uniquePendingOfferViolation(wrappedInfo))
  ) {
    return applicationConflictError("application_offer_already_open");
  }

  return applicationDatabaseError(reason, cause);
};

export const slugOrIdWhere = (value: string) => {
  if (isNumericId(value)) {
    return { OR: [{ slug: value }, { id: BigInt(value) }] };
  }

  return { slug: value };
};

export const firstEligibilityConflictFor = (input: {
  enrollment: EnrollmentRecord | null;
  hasPlacement: boolean;
  posting: StudentPostingRecord;
}) => {
  const first = firstEligibilityProblemFor(input);

  return first === null
    ? null
    : applicationConflictError(first.reason, first.requiredYearLevel);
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
  applicationRequirements: true,
  branches: {
    orderBy: { id: "asc" },
    select: {
      closedAt: true,
      closeReason: true,
      id: true,
      location: { select: { address: true } },
      target: true,
    },
  },
  allowanceCategory: true,
  allowanceCentavos: true,
  allowReapply: true,
  archivedAt: true,
  availableSlots: true,
  branchBased: true,
  company: {
    select: {
      address: true,
      archivedAt: true,
      contactEmail: true,
      contactPhone: true,
      description: true,
      employerUserId: true,
      evidenceObligations: {
        select: {
          corrections: true,
          expiry: true,
          extensionStart: true,
          pending: true,
          required: true,
          submitted: true,
        },
      },
      id: true,
      industry: true,
      registeredName: true,
      slug: true,
      status: true,
      suspendedAt: true,
      vacantAt: true,
      website: true,
      companyRepresentatives: {
        orderBy: { createdAt: "desc" },
        select: { fullName: true },
        take: 1,
        where: { status: "active" },
      },
    },
  },
  companyId: true,
  deadline: true,
  department: true,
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
  reviewReason: true,
  schedule: true,
  slug: true,
  status: true,
  takedownStatus: true,
  workArrangement: true,
} as const satisfies Prisma.PostingSelect;

export type StudentPostingRecord = Prisma.PostingGetPayload<{
  select: typeof studentPostingSelect;
}>;

export const studentOfferWithPostingSelect = {
  acceptedBranchId: true,
  alternateBranchConsentAt: true,
  alternateBranchConsentText: true,
  application: {
    select: {
      branch: {
        select: { id: true, location: { select: { address: true } } },
      },
      branchId: true,
      enrollmentId: true,
      id: true,
      slug: true,
      status: true,
      studentId: true,
      student: { select: { email: true, id: true, name: true } },
      posting: { select: studentPostingSelect },
    },
  },
  applicationId: true,
  appliedBranchId: true,
  companyPdfFile: {
    select: { originalFilename: true, scanStatus: true, slug: true },
  },
  companyPdfFileId: true,
  createdAt: true,
  declineReason: true,
  expiresAt: true,
  extensionRequests: {
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      decidedAt: true,
      decisionReason: true,
      id: true,
      reason: true,
      requestedUntil: true,
      slug: true,
      status: true,
    },
  },
  id: true,
  letterSnapshot: true,
  offeredBranchId: true,
  previousOffer: { select: { slug: true } },
  previousOfferId: true,
  respondedAt: true,
  resolvedById: true,
  senderNote: true,
  slug: true,
  status: true,
  termsSnapshot: true,
  versionNo: true,
  withdrawnReason: true,
} as const satisfies Prisma.OfferSelect;

export type StudentOfferRecord = Prisma.OfferGetPayload<{
  select: typeof studentOfferWithPostingSelect;
}>;

export const studentApplicationSelect = {
  acknowledgedAt: true,
  acknowledgmentText: true,
  acknowledgmentVersion: true,
  appliedAt: true,
  branch: {
    select: {
      id: true,
      location: { select: { address: true } },
    },
  },
  branchId: true,
  coverNote: true,
  decidedAt: true,
  documentsSnapshot: true,
  endorsementFile: {
    select: {
      createdAt: true,
      id: true,
      originalFilename: true,
      slug: true,
    },
  },
  endorsementFileId: true,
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
      declineReason: true,
      expiresAt: true,
      id: true,
      offeredBranchId: true,
      previousOfferId: true,
      respondedAt: true,
      senderNote: true,
      slug: true,
      status: true,
      versionNo: true,
      withdrawnReason: true,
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
  termsSnapshot: true,
  withdrawalReason: true,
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
  studentId: bigint,
  enrollmentId?: bigint | null
) => {
  const record = await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: enrollmentDisplaySelect,
    where: {
      id: enrollmentId ?? { gt: 0n },
      status: "enrolled",
      studentId,
      term: { status: "active" },
    },
  });

  return record === null
    ? Result.succeed(null)
    : decodeRowResult(enrollmentRecordSchema, record);
};

export const cohortSnapshotFor = async (
  client: TransactionClient,
  enrollment: Pick<EnrollmentRecord, "programId" | "termId">,
  fallbackRequiredHours: number
) => {
  const setting = await client.programCohortSettings.findUnique({
    where: {
      termId_programId: {
        programId: enrollment.programId,
        termId: enrollment.termId,
      },
    },
  });

  return {
    creditCeilingHoursSnapshot: setting?.creditCeilingHours ?? null,
    pefThresholdHoursSnapshot: setting?.pefThresholdHours ?? null,
    requiredHoursSnapshot: setting?.requiredHours ?? fallbackRequiredHours,
  };
};

export const latestEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const record = await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: enrollmentDisplaySelect,
    where: { studentId },
  });

  return record === null
    ? Result.succeed(null)
    : decodeRowResult(enrollmentRecordSchema, record);
};

export const ongoingPlacementFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const record = await client.placement.findFirst({
    select: { id: true, slug: true, status: true },
    where: { status: { in: [...ongoingPlacementStatuses] }, studentId },
  });

  return record === null
    ? Result.succeed(null)
    : decodeRowResult(placementSummarySchema, record);
};

export const countedPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
  "completed",
] as const;

export const confirmedPlacementCountForBranch = async (
  client: TransactionClient,
  input: {
    branchId: bigint | null;
    postingId: bigint;
  }
) => {
  if (input.branchId === null) {
    return await client.placement.count({
      where: {
        branchId: null,
        postingId: input.postingId,
        source: "internal",
        status: { in: [...countedPlacementStatuses] },
      },
    });
  }

  return await client.placement.count({
    where: {
      branchId: input.branchId,
      postingId: input.postingId,
      source: "internal",
      status: { in: [...countedPlacementStatuses] },
    },
  });
};

export const validPendingOfferCountForBranch = async (
  client: TransactionClient,
  input: {
    branchId: bigint | null;
    excludeOfferId?: bigint | undefined;
    now: Date;
    postingId: bigint;
  }
) => {
  const where: Prisma.OfferWhereInput = {
    application: { postingId: input.postingId },
    expiresAt: { gt: input.now },
    offeredBranchId: input.branchId,
    status: "pending",
  };

  if (input.excludeOfferId !== undefined) {
    where.id = { not: input.excludeOfferId };
  }

  return await client.offer.count({ where });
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

  const assignmentRows = await client.adviserAssignment.findMany({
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

  return Result.map(
    Result.all(
      assignmentRows.map((row) =>
        decodeRowResult(adviserAssignmentScopeSchema, row)
      )
    ),
    (assignments) => {
      const ordered = assignments.toSorted(
        (left, right) => adviserScopeScore(right) - adviserScopeScore(left)
      );

      return ordered[0]?.adviserId ?? null;
    }
  );
};

export const requireStudentUserId = (userId: string) => {
  const id = toBigIntId(userId);

  if (id === null) {
    throw applicationValidationError("student_record_missing");
  }

  return id;
};
