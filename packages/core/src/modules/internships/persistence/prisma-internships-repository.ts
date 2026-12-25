import { createHash, randomUUID } from "node:crypto";

import type {
  PlacementStatus as DbPlacementStatus,
  PostingStatus as DbPostingStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  internshipConflictError,
  internshipDatabaseError,
  internshipForbiddenError,
  internshipNotFoundError,
  internshipValidationError,
  isInternshipError,
} from "@core/modules/internships/application/internship-errors";
import type { InternshipDatabaseReason } from "@core/modules/internships/application/internship-errors";
import type {
  InternshipsRepositoryContract,
  PostingOutcome,
  PostingTakedownOutcome,
  PostingWriteInput,
  PostingsQuery,
} from "@core/modules/internships/application/ports/internships-repository";
import type {
  BookmarkRecord,
  CompanyPublicInfo,
  DiscoveryPostingRecord,
  DiscoveryProfile,
  SavedSearchRecord,
} from "@core/modules/internships/domain/discovery";
import { parsePreferredLocations } from "@core/modules/internships/domain/discovery";
import type {
  PostingDetail,
  PostingRow,
} from "@core/modules/internships/domain/posting";
import type {
  PostingFacts,
  PostingStatus,
  PostingTakedownCategory,
} from "@core/modules/internships/domain/posting-policy";
import {
  canClosePosting,
  canEditPosting,
  canPublishPosting,
  canReopenPosting,
  isPostingTakedownActive,
  isPostingTakedownCategory,
  isPostingTakedownStatus,
} from "@core/modules/internships/domain/posting-policy";
import { isNumericId, slugify, toBigIntId } from "@core/shared/keys";
import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import {
  bookmarkPayloadSchema,
  companyRefRowSchema,
  discoveryApplicationRowSchema,
  discoveryBookmarkRowSchema,
  discoveryPostingPayloadSchema,
  discoveryStudentProfileRowSchema,
  enrollmentDiscoveryRowSchema,
  idRowSchema,
  postingRecordSchema,
  programIdRowSchema,
  programOptionRowSchema,
  publicCompanyPayloadSchema,
  jsonObjectSchema,
  savedSearchRowSchema,
  studentSkillRowSchema,
} from "./internships-row-schemas";

const ongoingPlacementStatuses: DbPlacementStatus[] = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
];

const postingStatusToDomain = (status: DbPostingStatus) => {
  let domain: PostingStatus = "draft";

  if (status === "published") {
    domain = "published";
  }

  if (status === "closed" || status === "inactive" || status === "archived") {
    domain = "closed";
  }

  return domain;
};

const postingStatusesToDatabase = (status: PostingStatus) => {
  let database: DbPostingStatus[] = [
    "draft",
    "pending_review",
    "needs_revision",
    "approved",
    "rejected",
  ];

  if (status === "published") {
    database = ["published"];
  }

  if (status === "closed") {
    database = ["closed", "inactive", "archived"];
  }

  return database;
};

const postingSelect = {
  _count: {
    select: {
      applications: true,
      placements: { where: { status: { in: ongoingPlacementStatuses } } },
    },
  },
  availableSlots: true,
  closedAt: true,
  company: {
    select: {
      address: true,
      companyRepresentatives: {
        select: { fullName: true },
        where: { status: "active" },
      },
      description: true,
      id: true,
      industry: true,
      registeredName: true,
      slug: true,
      vacantAt: true,
      website: true,
    },
  },
  companyId: true,
  deadline: true,
  description: true,
  expectedStartDate: true,
  id: true,
  location: true,
  positionTitle: true,
  postingPrograms: {
    orderBy: { programId: "asc" },
    select: {
      program: {
        select: {
          abbreviation: true,
          name: true,
          ojtStartYear: true,
          requiredHoursDefault: true,
          slug: true,
        },
      },
    },
    take: 1,
  },
  postingSkills: {
    orderBy: { createdAt: "asc" },
    select: { skill: { select: { name: true } } },
  },
  publishedAt: true,
  qualifications: true,
  reviewReason: true,
  slug: true,
  status: true,
  takedownAt: true,
  takedownCategory: true,
  takedownExplanation: true,
  takedownRequestedAt: true,
  takedownReviewNote: true,
  takedownReviewedAt: true,
  takedownStatus: true,
  workArrangement: true,
} as const satisfies Prisma.PostingSelect;

type PostingRecord = Prisma.PostingGetPayload<{ select: typeof postingSelect }>;

type TransactionClient = DatabaseClient;

const asInternshipError = (cause: unknown, reason: InternshipDatabaseReason) =>
  isInternshipError(cause) ? cause : internshipDatabaseError(reason, cause);

const decode = <A>(
  reason: InternshipDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asInternshipError(cause, reason));

const dbResultCall = <A>(
  reason: InternshipDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asInternshipError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const trimmedOrNull = (value: string | null) => {
  if (value === null) {
    return null;
  }

  const text = value.trim();

  return text.length > 0 ? text : null;
};

const slugOrIdWhere = (value: string) => {
  const where: Prisma.PostingWhereInput = isNumericId(value)
    ? { OR: [{ slug: value }, { id: BigInt(value) }] }
    : { slug: value };

  return where;
};

const programWhere = (value: string) => {
  const where: Prisma.ProgramWhereInput = isNumericId(value)
    ? { OR: [{ slug: value }, { id: BigInt(value) }] }
    : { slug: value };

  return where;
};

const companyWhere = (value: string) => {
  const where: Prisma.CompanyWhereInput = isNumericId(value)
    ? { OR: [{ slug: value }, { id: BigInt(value) }] }
    : { slug: value };

  return where;
};

const takedownCategoryOf = (value: string | null) =>
  value !== null && isPostingTakedownCategory(value) ? value : null;

const takedownStatusOf = (value: string | null) =>
  value !== null && isPostingTakedownStatus(value) ? value : null;

const startDateOf = (record: PostingRecord) =>
  record.expectedStartDate ?? record.deadline;

const contactNameOf = (record: PostingRecord) =>
  record.company.companyRepresentatives[0]?.fullName ?? "";

const programOf = (record: PostingRecord) => record.postingPrograms[0]?.program;

const rowFromRecord = (record: PostingRecord) => {
  const program = programOf(record);
  const startsAt = startDateOf(record);

  return {
    applicationCount: record._count.applications,
    applicationDeadline: record.deadline.toISOString(),
    companyAddress: record.company.address,
    companyContactName: contactNameOf(record),
    companyDescription: record.company.description,
    companyId: record.company.slug,
    companyIndustry: record.company.industry,
    companyName: record.company.registeredName,
    companyWebsite: record.company.website,
    conditions: record.qualifications,
    description: record.description,
    endsAt: startsAt.toISOString(),
    filledSlots: record._count.placements,
    id: record.slug,
    location: record.location,
    moaEndsAt: null,
    moaStatus: null,
    ojtStartYear: program?.ojtStartYear ?? 0,
    ojtTargetMinutes:
      program === undefined ? null : program.requiredHoursDefault * 60,
    programCode: program?.abbreviation ?? "",
    programName: program?.name ?? "",
    skills: record.postingSkills.map((skillRow) => skillRow.skill.name),
    startsAt: startsAt.toISOString(),
    termCode: "",
    termState: "active",
    slots: record.availableSlots,
    status: postingStatusToDomain(record.status),
    takedownAt: record.takedownAt?.toISOString() ?? null,
    takedownCategory: takedownCategoryOf(record.takedownCategory),
    takedownExplanation: record.takedownExplanation,
    takedownRequestedAt: record.takedownRequestedAt?.toISOString() ?? null,
    takedownReviewNote: record.takedownReviewNote,
    takedownReviewedAt: record.takedownReviewedAt?.toISOString() ?? null,
    takedownStatus: takedownStatusOf(record.takedownStatus),
    title: record.positionTitle,
    workMode: record.workArrangement,
  } satisfies PostingRow;
};

const toRow = (recordInput: PostingRecord) =>
  Result.map(decodeRowResult(postingRecordSchema, recordInput), rowFromRecord);

const detailFromRecord = (record: PostingRecord) => {
  const program = programOf(record);

  return {
    ...rowFromRecord(record),
    closeReason: record.reviewReason,
    programId: program?.slug ?? "",
    publishedAt: record.publishedAt?.toISOString() ?? null,
    termId: "",
  } satisfies PostingDetail;
};

const toDetail = (recordInput: PostingRecord) =>
  Result.map(
    decodeRowResult(postingRecordSchema, recordInput),
    detailFromRecord
  );

const factsFromRecord = (record: PostingRecord) =>
  ({
    applicationCount: record._count.applications,
    applicationDeadline: record.deadline,
    companyId: record.company.slug,
    companyVacant: record.company.vacantAt !== null,
    filledSlots: record._count.placements,
    slots: record.availableSlots,
    status: postingStatusToDomain(record.status),
    takedownStatus: takedownStatusOf(record.takedownStatus),
    termState: "active",
  }) satisfies PostingFacts;

const factsOf = (recordInput: PostingRecord) =>
  Result.map(
    decodeRowResult(postingRecordSchema, recordInput),
    factsFromRecord
  );

const assertPostingEditable = (
  facts: PostingFacts,
  slots: number,
  applicationCount: number
) => {
  if (facts.companyVacant === true) {
    throw internshipConflictError("representative_vacant");
  }

  if (facts.takedownStatus === "pending_review") {
    throw internshipConflictError("posting_correction_under_review");
  }

  if (facts.takedownStatus === "approved") {
    throw internshipConflictError("posting_correction_approved");
  }

  if (!canEditPosting(facts)) {
    throw internshipConflictError(
      applicationCount > 0
        ? "close_the_posting_and_open_a_new_one_after_the_first_application"
        : "a_closed_posting_does_not_change"
    );
  }

  if (slots < facts.filledSlots) {
    throw internshipConflictError(
      "the_slots_cannot_fall_below_the_filled_slots"
    );
  }
};

const resolveProgramId = async (client: TransactionClient, ref: string) => {
  const program = await client.program.findFirst({
    select: { id: true },
    where: { archivedAt: null, ...programWhere(ref) },
  });

  if (program === null) {
    throw internshipValidationError("choose_the_program_for_the_posting");
  }

  return Result.map(decodeRowResult(idRowSchema, program), (row) => row.id);
};

const resolveCompany = async (client: TransactionClient, ref: string) => {
  const company = await client.company.findFirst({
    select: { id: true, slug: true, vacantAt: true },
    where: { archivedAt: null, ...companyWhere(ref) },
  });

  if (company === null) {
    throw internshipValidationError("choose_the_company_for_the_posting");
  }

  return decodeRowResult(companyRefRowSchema, company);
};

const readPosting = async (
  client: TransactionClient,
  postingId: string,
  companyId: string
) => {
  const record = await client.posting.findFirst({
    select: postingSelect,
    where: { archivedAt: null, ...slugOrIdWhere(postingId) },
  });

  if (record === null) {
    throw internshipNotFoundError("posting_not_found");
  }

  const decoded = decodeRowResult(postingRecordSchema, record);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  if (
    decoded.success.company.slug !== companyId &&
    String(decoded.success.companyId) !== companyId
  ) {
    throw internshipNotFoundError("posting_not_found");
  }

  return Result.succeed(decoded.success);
};

const lockPostingById = async (client: TransactionClient, id: bigint) => {
  await client.$queryRaw<{ id: bigint }[]>`
    SELECT id FROM "postings" WHERE id = ${id} FOR UPDATE
  `;
};

const assertPostingNotVacant = (vacantAt: Date | null) => {
  if (vacantAt !== null) {
    throw internshipConflictError("representative_vacant");
  }
};

const assertPostingOwnedByCompany = (
  posting: { company: { slug: string }; companyId: bigint },
  companyId: string
) => {
  if (
    posting.company.slug !== companyId &&
    String(posting.companyId) !== companyId
  ) {
    throw internshipNotFoundError("posting_not_found");
  }
};

const assertRepublishReviewRequestable = (status: string | null) => {
  if (status === "pending_review") {
    throw internshipConflictError("posting_takedown_review_pending");
  }

  if (status !== "taken_down" && status !== "returned") {
    throw internshipConflictError("posting_not_taken_down");
  }
};

const readPostingById = async (client: TransactionClient, id: bigint) => {
  const record = await client.posting.findUnique({
    select: postingSelect,
    where: { id },
  });

  if (record === null) {
    throw internshipNotFoundError("posting_not_found");
  }

  return decodeRowResult(postingRecordSchema, record);
};

const representativeRecipientsFor = async (
  client: TransactionClient,
  companyId: bigint
) => {
  const company = await client.company.findUnique({
    select: {
      companyRepresentatives: {
        select: { userId: true },
        where: { status: "active", userId: { not: null } },
      },
      employerUserId: true,
    },
    where: { id: companyId },
  });

  if (company === null) {
    return [];
  }

  const userIds = new Set<bigint>();

  if (company.employerUserId !== null) {
    userIds.add(company.employerUserId);
  }

  for (const representative of company.companyRepresentatives) {
    if (representative.userId !== null) {
      userIds.add(representative.userId);
    }
  }

  if (userIds.size === 0) {
    return [];
  }

  const users = await client.user.findMany({
    orderBy: { id: "asc" },
    select: { email: true, id: true },
    where: { id: { in: [...userIds] }, status: "active" },
  });

  return users.map((user) => ({
    email: user.email,
    userId: String(user.id),
  }));
};

const toDate = (date: string) => new Date(date);

const writeFields = (input: PostingWriteInput) => ({
  availableSlots: input.input.slots,
  deadline: toDate(input.input.applicationDeadline),
  description: input.input.description.trim(),
  expectedStartDate: toDate(input.input.startsAt),
  location: input.input.location.trim(),
  positionTitle: input.input.title.trim(),
  qualifications: trimmedOrNull(input.input.conditions),
  workArrangement: input.input.workMode,
});

const postingSlug = (title: string) =>
  `${slugify(title, 32)}-${randomUUID().slice(0, 8)}`;

const actorBigIntId = (actorId: string) => {
  const id = toBigIntId(actorId);

  if (id === null) {
    throw internshipValidationError("the_account_is_invalid");
  }

  return id;
};

type PostingReader = Pick<DatabaseClient, "enrollment" | "posting">;

const findEmployerPostings = async (
  client: PostingReader,
  companyId: string | null | undefined,
  where: Prisma.PostingWhereInput
) => {
  if (companyId === undefined || companyId === null || companyId.length === 0) {
    return Result.succeed([] satisfies PostingRow[]);
  }

  const employerWhere: Prisma.PostingWhereInput = {
    ...where,
    company: companyWhere(companyId),
  };

  const records = await client.posting.findMany({
    orderBy: { deadline: "asc" },
    select: postingSelect,
    where: employerWhere,
  });

  return Result.all(records.map(toRow));
};

const findStudentPostings = async (
  client: PostingReader,
  query: PostingsQuery,
  where: Prisma.PostingWhereInput
) => {
  const studentId = toBigIntId(query.userId);

  if (studentId === null) {
    return Result.succeed([] satisfies PostingRow[]);
  }

  const enrollmentRow = await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: { programId: true },
    where: { status: "enrolled", studentId },
  });

  if (enrollmentRow === null) {
    return Result.succeed([] satisfies PostingRow[]);
  }

  const decodedEnrollment = decodeRowResult(programIdRowSchema, enrollmentRow);

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  const enrollment = decodedEnrollment.success;

  const studentWhere: Prisma.PostingWhereInput = {
    ...where,
    company: { archivedAt: null, status: { not: "suspended" }, vacantAt: null },
  };

  const conditions: Prisma.PostingWhereInput[] = [];

  if (query.scope !== "all") {
    conditions.push({
      OR: [
        { eligibleAllPrograms: true },
        { postingPrograms: { some: { programId: enrollment.programId } } },
      ],
    });
  }

  if (query.search.length > 0) {
    conditions.push({
      OR: [
        { positionTitle: { contains: query.search, mode: "insensitive" } },
        { location: { contains: query.search, mode: "insensitive" } },
        {
          company: {
            registeredName: { contains: query.search, mode: "insensitive" },
          },
        },
      ],
    });
  }

  if (conditions.length > 0) {
    studentWhere.AND = conditions;
  }

  const records = await client.posting.findMany({
    orderBy: { deadline: "asc" },
    select: postingSelect,
    where: studentWhere,
  });

  return Result.all(records.map(toRow));
};

const findAllPostings = async (
  client: PostingReader,
  where: Prisma.PostingWhereInput
) => {
  const records = await client.posting.findMany({
    orderBy: { deadline: "asc" },
    select: postingSelect,
    where,
  });

  return Result.all(records.map(toRow));
};

const postingWhereFor = (query: PostingsQuery) => {
  const where: Prisma.PostingWhereInput = { archivedAt: null };

  const status =
    query.status ?? (query.role === "student" ? "published" : undefined);

  if (status !== undefined) {
    where.status = { in: postingStatusesToDatabase(status) };
  }

  if (query.search.length > 0 && query.role !== "student") {
    where.OR = [
      { positionTitle: { contains: query.search, mode: "insensitive" } },
      { location: { contains: query.search, mode: "insensitive" } },
      {
        company: {
          registeredName: { contains: query.search, mode: "insensitive" },
        },
      },
    ];
  }

  return where;
};

const listPostingsWith = async (
  client: PostingReader,
  query: PostingsQuery
) => {
  const where = postingWhereFor(query);

  if (query.role === "company_representative") {
    return await findEmployerPostings(client, query.companyId, where);
  }

  if (query.role === "student") {
    return await findStudentPostings(client, query, where);
  }

  return await findAllPostings(client, where);
};

const liveOfferWhere = (now: Date) => {
  const where: Prisma.OfferWhereInput = {
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    status: "pending",
  };

  return where;
};

const discoveryPostingSelect = (now: Date) =>
  ({
    _count: {
      select: {
        placements: { where: { status: { in: ongoingPlacementStatuses } } },
      },
    },
    allowanceCentavos: true,
    allowReapply: true,
    applications: {
      select: {
        offers: { where: liveOfferWhere(now), select: { id: true } },
      },
    },
    availableSlots: true,
    company: {
      select: {
        address: true,
        description: true,
        industry: true,
        registeredName: true,
        slug: true,
        status: true,
        website: true,
      },
    },
    deadline: true,
    description: true,
    eligibleAllPrograms: true,
    expectedStartDate: true,
    location: true,
    positionTitle: true,
    postingPrograms: {
      select: {
        program: {
          select: {
            abbreviation: true,
            name: true,
            ojtStartYear: true,
            slug: true,
          },
        },
      },
    },
    postingSkills: {
      orderBy: { createdAt: "asc" },
      select: {
        skill: { select: { name: true, slug: true } },
        skillType: true,
      },
    },
    publishedAt: true,
    qualifications: true,
    responsibilities: true,
    schedule: true,
    slug: true,
    workArrangement: true,
  }) satisfies Prisma.PostingSelect;

type DiscoveryPostingPayload = Prisma.PostingGetPayload<{
  select: ReturnType<typeof discoveryPostingSelect>;
}>;

const remainingAfterReservations = (
  capacity: number,
  placementCount: number,
  liveOffers: number
) => Math.max(0, capacity - placementCount - liveOffers);

const liveOffersIn = (
  applications: readonly { readonly offers: readonly unknown[] }[]
) =>
  applications.reduce(
    (total, application) => total + application.offers.length,
    0
  );

const toDiscoveryPostingRecord = (recordInput: DiscoveryPostingPayload) =>
  Result.map(
    decodeRowResult(discoveryPostingPayloadSchema, recordInput),
    (record) =>
      ({
        allowanceCentavos:
          record.allowanceCentavos === null
            ? null
            : Number(record.allowanceCentavos),
        allowReapply: record.allowReapply,
        capacity: record.availableSlots,
        company: {
          address: record.company.address,
          description: record.company.description,
          industry: record.company.industry,
          name: record.company.registeredName,
          slug: record.company.slug,
          verified: record.company.status === "verified",
          website: record.company.website,
        },
        deadline: record.deadline.toISOString().slice(0, 10),
        description: record.description,
        eligibleAllPrograms: record.eligibleAllPrograms,
        expectedStartDate:
          record.expectedStartDate?.toISOString().slice(0, 10) ?? null,
        location: record.location,
        preferredSkills: record.postingSkills
          .filter((row) => row.skillType === "preferred")
          .map((row) => row.skill),
        programs: record.postingPrograms.map((row) => row.program),
        publishedAt: record.publishedAt?.toISOString() ?? null,
        qualifications: record.qualifications,
        remainingSlots: remainingAfterReservations(
          record.availableSlots,
          record._count.placements,
          liveOffersIn(record.applications)
        ),
        requiredSkills: record.postingSkills
          .filter((row) => row.skillType === "required")
          .map((row) => row.skill),
        responsibilities: record.responsibilities,
        schedule: record.schedule,
        slug: record.slug,
        title: record.positionTitle,
        workArrangement: record.workArrangement,
      }) satisfies DiscoveryPostingRecord
  );

const publicCompanySelect = {
  address: true,
  description: true,
  industry: true,
  registeredName: true,
  slug: true,
  website: true,
} as const;

type PublicCompanyPayload = Prisma.CompanyGetPayload<{
  select: typeof publicCompanySelect;
}>;

const publicCompanyFromRecord = (record: PublicCompanyPayload) =>
  ({
    address: record.address,
    description: record.description,
    industry: record.industry,
    name: record.registeredName,
    slug: record.slug,
    verified: true,
    website: record.website,
  }) satisfies CompanyPublicInfo;

const toPublicCompany = (recordInput: PublicCompanyPayload) =>
  Result.map(
    decodeRowResult(publicCompanyPayloadSchema, recordInput),
    publicCompanyFromRecord
  );

const emptyDiscoveryProfile: DiscoveryProfile = {
  activeEnrolled: false,
  applications: [],
  bookmarkedPostingSlugs: [],
  hasResume: false,
  ongoingPlacement: false,
  preferredLocations: [],
  program: null,
  skills: [],
  yearLevel: null,
};

const enrollmentDiscoverySelect = {
  program: {
    select: {
      abbreviation: true,
      name: true,
      ojtStartYear: true,
      slug: true,
    },
  },
  yearLevel: true,
} as const;

const readDiscoveryProfileFromDb = async (
  db: DatabaseClient,
  input: { now: Date; userId: string }
) => {
  const studentId = toBigIntId(input.userId);

  if (studentId === null) {
    return Result.succeed(emptyDiscoveryProfile);
  }

  const activeEnrollmentRow = await db.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: enrollmentDiscoverySelect,
    where: {
      status: "enrolled",
      studentId,
      term: { status: "active" },
    },
  });

  const activeEnrollmentResult =
    activeEnrollmentRow === null
      ? Result.succeed(null)
      : decodeRowResult(enrollmentDiscoveryRowSchema, activeEnrollmentRow);

  if (Result.isFailure(activeEnrollmentResult)) {
    return Result.fail(activeEnrollmentResult.failure);
  }

  const activeEnrollment = activeEnrollmentResult.success;

  const latestEnrollmentRow =
    activeEnrollmentRow ??
    (await db.enrollment.findFirst({
      orderBy: { enrolledAt: "desc" },
      select: enrollmentDiscoverySelect,
      where: { studentId },
    }));

  const latestEnrollmentResult =
    latestEnrollmentRow === null
      ? Result.succeed(null)
      : decodeRowResult(enrollmentDiscoveryRowSchema, latestEnrollmentRow);

  if (Result.isFailure(latestEnrollmentResult)) {
    return Result.fail(latestEnrollmentResult.failure);
  }

  const latestEnrollment = latestEnrollmentResult.success;

  const [
    skillRowInputs,
    profileRow,
    placementRow,
    applicationRowInputs,
    bookmarkRowInputs,
  ] = await Promise.all([
    db.studentSkill.findMany({
      select: { skill: { select: { name: true, slug: true } } },
      where: { skill: { archivedAt: null }, studentId },
    }),
    db.studentProfile.findUnique({
      select: { preferredLocations: true, resumeFileId: true },
      where: { userId: studentId },
    }),
    db.placement.findFirst({
      select: { id: true },
      where: { status: { in: ongoingPlacementStatuses }, studentId },
    }),
    db.application.findMany({
      orderBy: { appliedAt: "desc" },
      select: {
        posting: { select: { slug: true } },
        slug: true,
        status: true,
      },
      where: { studentId },
    }),
    db.studentBookmark.findMany({
      select: { posting: { select: { slug: true } } },
      where: { studentId },
    }),
  ]);

  const decoded = Result.all({
    applications: Result.all(
      applicationRowInputs.map((row) =>
        decodeRowResult(discoveryApplicationRowSchema, row)
      )
    ),
    bookmarks: Result.all(
      bookmarkRowInputs.map((row) =>
        decodeRowResult(discoveryBookmarkRowSchema, row)
      )
    ),
    placement:
      placementRow === null
        ? Result.succeed(null)
        : decodeRowResult(idRowSchema, placementRow),
    profile:
      profileRow === null
        ? Result.succeed(null)
        : decodeRowResult(discoveryStudentProfileRowSchema, profileRow),
    skills: Result.all(
      skillRowInputs.map((row) => decodeRowResult(studentSkillRowSchema, row))
    ),
  });

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const {
    applications: applicationRows,
    bookmarks: bookmarkRows,
    placement,
    profile,
    skills: skillRows,
  } = decoded.success;

  const skills = skillRows
    .map((row) => row.skill)
    .toSorted((left, right) => left.name.localeCompare(right.name));

  return Result.succeed({
    activeEnrolled: activeEnrollment !== null,
    applications: applicationRows.map((row) => ({
      postingSlug: row.posting.slug,
      slug: row.slug,
      status: row.status,
    })),
    bookmarkedPostingSlugs: bookmarkRows.map((row) => row.posting.slug),
    hasResume:
      profile !== null &&
      profile.resumeFileId !== null &&
      profile.resumeFileId !== undefined,
    ongoingPlacement: placement !== null,
    preferredLocations: parsePreferredLocations(profile?.preferredLocations),
    program: latestEnrollment?.program ?? null,
    skills,
    yearLevel: latestEnrollment?.yearLevel ?? null,
  } satisfies DiscoveryProfile);
};

const bookmarkRecordSelect = (now: Date) =>
  ({
    posting: {
      select: {
        _count: {
          select: {
            placements: { where: { status: { in: ongoingPlacementStatuses } } },
          },
        },
        applications: {
          select: {
            offers: { where: liveOfferWhere(now), select: { id: true } },
          },
        },
        archivedAt: true,
        availableSlots: true,
        company: {
          select: { archivedAt: true, registeredName: true, status: true },
        },
        deadline: true,
        location: true,
        positionTitle: true,
        slug: true,
        status: true,
      },
    },
  }) satisfies Prisma.StudentBookmarkSelect;

type BookmarkPayload = Prisma.StudentBookmarkGetPayload<{
  select: ReturnType<typeof bookmarkRecordSelect>;
}>;

const toBookmarkRecord = (recordInput: BookmarkPayload) =>
  Result.map(decodeRowResult(bookmarkPayloadSchema, recordInput), (record) => {
    const { posting } = record;

    return {
      capacity: posting.availableSlots,
      companyArchived: posting.company.archivedAt !== null,
      companyName: posting.company.registeredName,
      companyStatus: posting.company.status,
      deadline: posting.deadline.toISOString().slice(0, 10),
      location: posting.location,
      postingArchived: posting.archivedAt !== null,
      postingSlug: posting.slug,
      postingStatus: posting.status,
      remainingSlots: remainingAfterReservations(
        posting.availableSlots,
        posting._count.placements,
        liveOffersIn(posting.applications)
      ),
      title: posting.positionTitle,
    } satisfies BookmarkRecord;
  });

const savedSearchKeyOf = (id: bigint) =>
  createHash("sha256").update(`saved-search:${id}`).digest("hex").slice(0, 24);

const toSavedSearchRecord = (recordInput: {
  createdAt: Date;
  filters: unknown;
  id: bigint;
  name: string | null;
  updatedAt: Date;
}) =>
  Result.map(
    decodeRowResult(savedSearchRowSchema, recordInput),
    (record) =>
      ({
        createdAt: record.createdAt.toISOString(),
        filters: record.filters,
        key: savedSearchKeyOf(record.id),
        name: record.name ?? "Untitled search",
        updatedAt: record.updatedAt.toISOString(),
      }) satisfies SavedSearchRecord
  );

const assertCompanyCanPublishPosting = async (
  db: DatabaseClient,
  companyId: bigint
) => {
  await db.$queryRaw`SELECT id FROM companies WHERE id = ${companyId} FOR SHARE`;

  const company = await db.company.findUnique({
    select: { archivedAt: true, status: true, suspendedAt: true },
    where: { id: companyId },
  });

  if (company === null) {
    throw internshipForbiddenError("company_review_missing");
  }

  if (company.status === "suspended" || company.suspendedAt !== null) {
    throw internshipForbiddenError("company_suspended");
  }

  if (company.archivedAt !== null || company.status !== "verified") {
    throw internshipForbiddenError("company_review_missing");
  }
};

const createInternshipsRepositoryFor = (db: DatabaseClient) =>
  ({
    takeDownPosting: (input: {
      actorId: string;
      actorRole: string;
      category: PostingTakedownCategory;
      explanation: string;
      now: Date;
      postingId: string;
    }) =>
      dbResultCall("could_not_take_down_the_posting", async () => {
        const found = await db.posting.findFirst({
          select: { id: true },
          where: { archivedAt: null, ...slugOrIdWhere(input.postingId) },
        });

        if (found === null) {
          throw internshipNotFoundError("posting_not_found");
        }

        await lockPostingById(db, found.id);

        const decodedCurrent = await readPostingById(db, found.id);

        if (Result.isFailure(decodedCurrent)) {
          return Result.fail(decodedCurrent.failure);
        }

        const current = decodedCurrent.success;

        if (isPostingTakedownActive(current.takedownStatus)) {
          throw internshipConflictError("posting_already_taken_down");
        }

        if (
          postingStatusToDomain(current.status) !== "published" &&
          postingStatusToDomain(current.status) !== "closed"
        ) {
          throw internshipConflictError(
            "only_a_published_posting_can_be_taken_down"
          );
        }

        const updated = await db.posting.update({
          data: {
            closedAt: null,
            reviewReason: null,
            status: "inactive",
            takedownAt: input.now,
            takedownCategory: input.category,
            takedownExplanation: input.explanation,
            takedownRequestedAt: null,
            takedownReviewNote: null,
            takedownReviewedAt: null,
            takedownReviewedById: null,
            takedownStatus: "taken_down",
            takenDownById: actorBigIntId(input.actorId),
          },
          select: postingSelect,
          where: { id: current.id },
        });

        const representativeRecipients = await representativeRecipientsFor(
          db,
          current.companyId
        );

        const auditEvents: AuditInput[] = [
          {
            action: "posting.takedown",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              category: input.category,
              companyId: current.company.slug,
            },
            outcome: "done",
            reason: input.explanation,
            targetId: current.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(updated),
          (posting) =>
            ({
              auditEvents,
              posting,
              representativeRecipients,
            }) satisfies PostingTakedownOutcome
        );
      }),

    requestPostingRepublishReview: (input: {
      actorId: string;
      actorRole: string;
      companyId: string;
      now: Date;
      postingId: string;
    }) =>
      dbResultCall("could_not_request_posting_republish", async () => {
        const found = await db.posting.findFirst({
          select: { id: true },
          where: { archivedAt: null, ...slugOrIdWhere(input.postingId) },
        });

        if (found === null) {
          throw internshipNotFoundError("posting_not_found");
        }

        await lockPostingById(db, found.id);

        const decodedCurrent = await readPostingById(db, found.id);

        if (Result.isFailure(decodedCurrent)) {
          return Result.fail(decodedCurrent.failure);
        }

        const current = decodedCurrent.success;

        assertPostingOwnedByCompany(current, input.companyId);
        assertPostingNotVacant(current.company.vacantAt);
        assertRepublishReviewRequestable(current.takedownStatus);

        const updated = await db.posting.update({
          data: {
            takedownRequestedAt: input.now,
            takedownStatus: "pending_review",
          },
          select: postingSelect,
          where: { id: current.id },
        });

        const auditEvents: AuditInput[] = [
          {
            action: "posting.republish_request",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: current.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(updated),
          (posting) => ({ auditEvents, posting }) satisfies PostingOutcome
        );
      }),

    reviewPostingRepublish: (input: {
      actorId: string;
      actorRole: string;
      decision: "approve" | "return";
      note: string | null;
      now: Date;
      postingId: string;
    }) =>
      dbResultCall("could_not_review_posting_republish", async () => {
        const found = await db.posting.findFirst({
          select: { id: true },
          where: { archivedAt: null, ...slugOrIdWhere(input.postingId) },
        });

        if (found === null) {
          throw internshipNotFoundError("posting_not_found");
        }

        await lockPostingById(db, found.id);

        const decodedCurrent = await readPostingById(db, found.id);

        if (Result.isFailure(decodedCurrent)) {
          return Result.fail(decodedCurrent.failure);
        }

        const current = decodedCurrent.success;

        assertPostingNotVacant(current.company.vacantAt);

        if (current.takedownStatus !== "pending_review") {
          throw internshipConflictError("posting_takedown_review_not_pending");
        }

        const reviewedById = actorBigIntId(input.actorId);

        const updated = await db.posting.update({
          data:
            input.decision === "approve"
              ? {
                  closedAt: null,
                  reviewReason: null,
                  status: "draft",
                  takedownReviewNote: input.note,
                  takedownReviewedAt: input.now,
                  takedownReviewedById: reviewedById,
                  takedownStatus: "approved",
                }
              : {
                  takedownReviewNote: input.note,
                  takedownReviewedAt: input.now,
                  takedownReviewedById: reviewedById,
                  takedownStatus: "returned",
                },
          select: postingSelect,
          where: { id: current.id },
        });

        const representativeRecipients = await representativeRecipientsFor(
          db,
          current.companyId
        );

        const auditEvents: AuditInput[] = [
          {
            action:
              input.decision === "approve"
                ? "posting.republish_approve"
                : "posting.republish_return",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { decision: input.decision },
            outcome: "done",
            reason: input.note,
            targetId: current.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(updated),
          (posting) =>
            ({
              auditEvents,
              posting,
              representativeRecipients,
            }) satisfies PostingTakedownOutcome
        );
      }),

    closePosting: (input: PostingTargetInput & { reason: string }) =>
      dbResultCall("could_not_close_the_posting", async () => {
        const decodedRecord = await readPosting(
          db,
          input.postingId,
          input.companyId
        );

        if (Result.isFailure(decodedRecord)) {
          return Result.fail(decodedRecord.failure);
        }

        const record = decodedRecord.success;
        const facts = factsOf(record);

        if (Result.isFailure(facts)) {
          return Result.fail(facts.failure);
        }

        if (!canClosePosting(facts.success)) {
          throw internshipConflictError("only_a_published_posting_closes");
        }

        const updated = await db.posting.update({
          data: {
            closedAt: new Date(),
            reviewReason: input.reason,
            status: "closed",
          },
          select: postingSelect,
          where: { id: record.id },
        });

        const auditEvents: AuditInput[] = [
          {
            action: "posting.close",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { companyId: record.company.slug },
            outcome: "done",
            reason: input.reason,
            targetId: record.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(updated),
          (posting) => ({ auditEvents, posting }) satisfies PostingOutcome
        );
      }),

    createPosting: (input: PostingWriteInput) =>
      dbResultCall("could_not_create_the_posting", async () => {
        const decodedCompany = await resolveCompany(db, input.companyId);
        const decodedProgramId = await resolveProgramId(db, input.programId);

        if (Result.isFailure(decodedCompany)) {
          return Result.fail(decodedCompany.failure);
        }

        if (Result.isFailure(decodedProgramId)) {
          return Result.fail(decodedProgramId.failure);
        }

        const company = decodedCompany.success;

        if (company.vacantAt !== null) {
          throw internshipConflictError("representative_vacant");
        }

        const programId = decodedProgramId.success;
        const createdById = actorBigIntId(input.actorId);

        const created = await db.posting.create({
          data: {
            ...writeFields(input),
            companyId: company.id,
            createdById,
            eligibleAllPrograms: false,
            postingPrograms: { create: { programId } },
            slug: postingSlug(input.input.title),
            status: "draft",
          },
          select: postingSelect,
        });

        const auditEvents: AuditInput[] = [
          {
            action: "posting.create",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              programId: input.programId,
              slots: input.input.slots,
            },
            outcome: "done",
            targetId: created.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(created),
          (posting) => ({ auditEvents, posting }) satisfies PostingOutcome
        );
      }),

    getPosting: (id: string) =>
      Effect.flatMap(
        Effect.tryPromise({
          catch: (cause) =>
            asInternshipError(cause, "could_not_read_the_posting"),
          try: async () =>
            await db.posting.findFirst({
              select: postingSelect,
              where: { archivedAt: null, ...slugOrIdWhere(id) },
            }),
        }),
        (record) =>
          record === null
            ? Effect.succeed(null)
            : Effect.map(
                decodeRowEffect(postingRecordSchema, record, (cause) =>
                  asInternshipError(cause, "could_not_read_the_posting")
                ),
                detailFromRecord
              )
      ),

    getPostingFacts: (id: string) =>
      dbResultCall("could_not_read_the_posting", async () => {
        const record = await db.posting.findFirst({
          select: postingSelect,
          where: { archivedAt: null, ...slugOrIdWhere(id) },
        });

        return record === null ? Result.succeed(null) : factsOf(record);
      }),

    listProgramOptions: dbResultCall(
      "could_not_read_the_programs",
      async () => {
        const rows = await db.program.findMany({
          orderBy: { abbreviation: "asc" },
          select: { abbreviation: true, name: true, slug: true },
          where: { archivedAt: null },
        });

        return Result.map(
          Result.all(
            rows.map((row) => decodeRowResult(programOptionRowSchema, row))
          ),
          (records) =>
            records.map((record) => ({
              code: record.abbreviation,
              id: record.slug,
              name: record.name,
            }))
        );
      }
    ),

    listPostings: (query: PostingsQuery) =>
      dbResultCall(
        "could_not_read_the_postings",
        async () => await listPostingsWith(db, query)
      ),

    readDiscoveryProfile: (input) =>
      dbResultCall(
        "could_not_read_your_profile_details",
        async () => await readDiscoveryProfileFromDb(db, input)
      ),

    listDiscoveryPostings: (input) =>
      dbResultCall("could_not_read_the_internship_postings", async () => {
        const records = await db.posting.findMany({
          orderBy: [{ deadline: "asc" }, { slug: "asc" }],
          select: discoveryPostingSelect(input.now),
          where: {
            archivedAt: null,
            availableSlots: { gt: 0 },
            company: { archivedAt: null, status: "verified", vacantAt: null },
            status: "published",
          },
        });

        return Result.all(records.map(toDiscoveryPostingRecord));
      }),

    listDiscoveryPrograms: dbResultCall(
      "could_not_read_the_programs",
      async () => {
        const rows = await db.program.findMany({
          orderBy: { abbreviation: "asc" },
          select: { abbreviation: true, name: true, slug: true },
          where: { archivedAt: null, status: "active" },
        });

        return Result.map(
          Result.all(
            rows.map((row) => decodeRowResult(programOptionRowSchema, row))
          ),
          (records) =>
            records.map((record) => ({
              label: `${record.abbreviation} — ${record.name}`,
              slug: record.slug,
            }))
        );
      }
    ),

    listPublicCompanies: dbResultCall(
      "could_not_read_the_companies",
      async () => {
        const records = await db.company.findMany({
          orderBy: { registeredName: "asc" },
          select: publicCompanySelect,
          where: { archivedAt: null, status: "verified" },
        });

        return Result.all(records.map(toPublicCompany));
      }
    ),

    getPublicCompany: (companyId) =>
      Effect.flatMap(
        Effect.tryPromise({
          catch: (cause) =>
            asInternshipError(cause, "could_not_read_the_company"),
          try: async () =>
            await db.company.findFirst({
              select: publicCompanySelect,
              where: { archivedAt: null, slug: companyId, status: "verified" },
            }),
        }),
        (record) =>
          record === null
            ? Effect.succeed(null)
            : Effect.map(
                decodeRowEffect(publicCompanyPayloadSchema, record, (cause) =>
                  asInternshipError(cause, "could_not_read_the_company")
                ),
                publicCompanyFromRecord
              )
      ),

    listBookmarkRecords: (input) =>
      dbResultCall("could_not_read_your_saved_bookmarks", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed([] satisfies BookmarkRecord[]);
        }

        const records = await db.studentBookmark.findMany({
          orderBy: { createdAt: "desc" },
          select: bookmarkRecordSelect(input.now),
          where: { studentId },
        });

        return Result.all(records.map(toBookmarkRecord));
      }),

    addBookmark: (input) =>
      dbResultCall("could_not_save_the_bookmark", async () => {
        const studentId = toBigIntId(input.studentId);

        if (studentId === null) {
          throw internshipValidationError("sign_in_to_save_bookmarks");
        }

        const postingRow = await db.posting.findFirst({
          select: { id: true },
          where: { archivedAt: null, slug: input.postingId },
        });

        if (postingRow === null) {
          throw internshipNotFoundError("posting_not_found");
        }

        const decodedPosting = decodeRowResult(idRowSchema, postingRow);

        if (Result.isFailure(decodedPosting)) {
          return Result.fail(decodedPosting.failure);
        }

        const posting = decodedPosting.success;

        await db.studentBookmark.upsert({
          create: { postingId: posting.id, studentId },
          update: {},
          where: {
            studentId_postingId: { postingId: posting.id, studentId },
          },
        });

        return Result.succeed(undefined);
      }),

    removeBookmark: (input) =>
      dbResultCall("could_not_remove_the_bookmark", async () => {
        const studentId = toBigIntId(input.studentId);

        if (studentId === null) {
          return Result.succeed(false);
        }

        const result = await db.studentBookmark.deleteMany({
          where: { posting: { slug: input.postingId }, studentId },
        });

        return Result.succeed(result.count > 0);
      }),

    listSavedSearches: (input) =>
      dbResultCall("could_not_read_your_saved_searches", async () => {
        const studentId = toBigIntId(input.studentId);

        if (studentId === null) {
          return Result.succeed([] satisfies SavedSearchRecord[]);
        }

        const records = await db.studentSavedSearch.findMany({
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            filters: true,
            id: true,
            name: true,
            updatedAt: true,
          },
          where: { studentId },
        });

        return Result.all(records.map(toSavedSearchRecord));
      }),

    createSavedSearch: (input) =>
      dbResultCall("could_not_save_the_search", async () => {
        const studentId = toBigIntId(input.studentId);

        if (studentId === null) {
          throw internshipValidationError("sign_in_to_save_searches");
        }

        const decodedFilters = decodeRowResult(jsonObjectSchema, input.filters);

        if (Result.isFailure(decodedFilters)) {
          return Result.fail(decodedFilters.failure);
        }

        const record = await db.studentSavedSearch.create({
          data: {
            filters: decodedFilters.success,
            name: input.name,
            studentId,
          },
          select: {
            createdAt: true,
            filters: true,
            id: true,
            name: true,
            updatedAt: true,
          },
        });

        return toSavedSearchRecord(record);
      }),

    updateSavedSearch: (input) =>
      dbResultCall("could_not_update_the_search", async () => {
        const studentId = toBigIntId(input.studentId);

        if (studentId === null) {
          throw internshipValidationError("sign_in_to_update_searches");
        }

        const rows = await db.studentSavedSearch.findMany({
          select: { id: true },
          where: { studentId },
        });

        const decodedRows = Result.all(
          rows.map((row) => decodeRowResult(idRowSchema, row))
        );

        if (Result.isFailure(decodedRows)) {
          return Result.fail(decodedRows.failure);
        }

        const match = decodedRows.success.find(
          (record) => savedSearchKeyOf(record.id) === input.key
        );

        if (match === undefined) {
          throw internshipNotFoundError("saved_search_not_found");
        }

        const decodedFilters = decodeRowResult(jsonObjectSchema, input.filters);

        if (Result.isFailure(decodedFilters)) {
          return Result.fail(decodedFilters.failure);
        }

        const record = await db.studentSavedSearch.update({
          data: {
            filters: decodedFilters.success,
            name: input.name,
          },
          select: {
            createdAt: true,
            filters: true,
            id: true,
            name: true,
            updatedAt: true,
          },
          where: { id: match.id },
        });

        return toSavedSearchRecord(record);
      }),

    deleteSavedSearch: (input) =>
      dbResultCall("could_not_delete_the_search", async () => {
        const studentId = toBigIntId(input.studentId);

        if (studentId === null) {
          return Result.succeed(false);
        }

        const rows = await db.studentSavedSearch.findMany({
          select: { id: true },
          where: { studentId },
        });

        const decodedRows = Result.all(
          rows.map((row) => decodeRowResult(idRowSchema, row))
        );

        if (Result.isFailure(decodedRows)) {
          return Result.fail(decodedRows.failure);
        }

        const match = decodedRows.success.find(
          (record) => savedSearchKeyOf(record.id) === input.key
        );

        if (match === undefined) {
          return Result.succeed(false);
        }

        await db.studentSavedSearch.delete({ where: { id: match.id } });

        return Result.succeed(true);
      }),

    publishPosting: (input: PostingTargetInput) =>
      dbResultCall("could_not_publish_the_posting", async () => {
        const decodedCurrent = await readPosting(
          db,
          input.postingId,
          input.companyId
        );

        if (Result.isFailure(decodedCurrent)) {
          return Result.fail(decodedCurrent.failure);
        }

        const current = decodedCurrent.success;
        const decodedFacts = factsOf(current);

        if (Result.isFailure(decodedFacts)) {
          return Result.fail(decodedFacts.failure);
        }

        if (isPostingTakedownActive(current.takedownStatus)) {
          throw internshipConflictError("posting_takedown_review_required");
        }

        if (!canPublishPosting(decodedFacts.success, new Date())) {
          throw internshipConflictError(
            "the_posting_is_not_a_draft_with_a_free_slot_and_a_future_deadline"
          );
        }

        await assertCompanyCanPublishPosting(db, current.companyId);

        const updated = await db.posting.update({
          data: {
            publishedAt: new Date(),
            reviewReason: null,
            status: "published",
            takedownStatus:
              current.takedownStatus === "approved"
                ? "cleared"
                : current.takedownStatus,
          },
          select: postingSelect,
          where: { id: current.id },
        });

        const auditEvents: AuditInput[] = [
          {
            action: "posting.publish",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: current.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(updated),
          (posting) => ({ auditEvents, posting }) satisfies PostingOutcome
        );
      }),

    reopenPosting: (input: PostingTargetInput) =>
      dbResultCall("could_not_reopen_the_posting", async () => {
        const decodedCurrent = await readPosting(
          db,
          input.postingId,
          input.companyId
        );

        if (Result.isFailure(decodedCurrent)) {
          return Result.fail(decodedCurrent.failure);
        }

        const current = decodedCurrent.success;
        const decodedFacts = factsOf(current);

        if (Result.isFailure(decodedFacts)) {
          return Result.fail(decodedFacts.failure);
        }

        if (isPostingTakedownActive(current.takedownStatus)) {
          throw internshipConflictError("posting_takedown_review_required");
        }

        if (!canReopenPosting(decodedFacts.success, new Date())) {
          throw internshipConflictError(
            "a_posting_reopens_before_its_deadline_while_the_term_is_active"
          );
        }

        await assertCompanyCanPublishPosting(db, current.companyId);

        const updated = await db.posting.update({
          data: { closedAt: null, reviewReason: null, status: "published" },
          select: postingSelect,
          where: { id: current.id },
        });

        const auditEvents: AuditInput[] = [
          {
            action: "posting.reopen",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: current.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(updated),
          (posting) => ({ auditEvents, posting }) satisfies PostingOutcome
        );
      }),

    updatePosting: (input: PostingWriteInput & { postingId: string }) =>
      dbResultCall("could_not_save_the_posting", async () => {
        const decodedCurrent = await readPosting(
          db,
          input.postingId,
          input.companyId
        );

        if (Result.isFailure(decodedCurrent)) {
          return Result.fail(decodedCurrent.failure);
        }

        const current = decodedCurrent.success;
        const decodedFacts = factsOf(current);

        if (Result.isFailure(decodedFacts)) {
          return Result.fail(decodedFacts.failure);
        }

        const facts = decodedFacts.success;

        assertPostingEditable(
          facts,
          input.input.slots,
          current._count.applications
        );

        const decodedProgramId = await resolveProgramId(db, input.programId);

        if (Result.isFailure(decodedProgramId)) {
          return Result.fail(decodedProgramId.failure);
        }

        const programId = decodedProgramId.success;

        await db.postingProgram.deleteMany({
          where: { postingId: current.id },
        });
        await db.postingProgram.create({
          data: { postingId: current.id, programId },
        });

        const updated = await db.posting.update({
          data: writeFields(input),
          select: postingSelect,
          where: { id: current.id },
        });

        const auditEvents: AuditInput[] = [
          {
            action: "posting.update",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { slots: input.input.slots },
            outcome: "done",
            targetId: current.slug,
            targetType: "posting",
          },
        ];

        return Result.map(
          toDetail(updated),
          (posting) => ({ auditEvents, posting }) satisfies PostingOutcome
        );
      }),
  }) satisfies InternshipsRepositoryContract;

const runOnRepository = <A, E>(
  use: (repository: InternshipsRepositoryContract) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createInternshipsRepositoryFor(db)));

export const createPrismaInternshipsRepository = () => {
  const repository: InternshipsRepositoryContract = {
    closePosting: (input) =>
      runOnRepository((repo) => repo.closePosting(input)),
    createPosting: (input) =>
      runOnRepository((repo) => repo.createPosting(input)),
    getPostingFacts: (id) =>
      runOnRepository((repo) => repo.getPostingFacts(id)),
    getPosting: (id) => runOnRepository((repo) => repo.getPosting(id)),
    listProgramOptions: runOnRepository((repo) => repo.listProgramOptions),
    listPostings: (query) =>
      runOnRepository((repo) => repo.listPostings(query)),
    readDiscoveryProfile: (input) =>
      runOnRepository((repo) => repo.readDiscoveryProfile(input)),
    listDiscoveryPostings: (input) =>
      runOnRepository((repo) => repo.listDiscoveryPostings(input)),
    listDiscoveryPrograms: runOnRepository(
      (repo) => repo.listDiscoveryPrograms
    ),
    listPublicCompanies: runOnRepository((repo) => repo.listPublicCompanies),
    getPublicCompany: (companyId) =>
      runOnRepository((repo) => repo.getPublicCompany(companyId)),
    listBookmarkRecords: (input) =>
      runOnRepository((repo) => repo.listBookmarkRecords(input)),
    addBookmark: (input) => runOnRepository((repo) => repo.addBookmark(input)),
    removeBookmark: (input) =>
      runOnRepository((repo) => repo.removeBookmark(input)),
    listSavedSearches: (input) =>
      runOnRepository((repo) => repo.listSavedSearches(input)),
    createSavedSearch: (input) =>
      runOnRepository((repo) => repo.createSavedSearch(input)),
    updateSavedSearch: (input) =>
      runOnRepository((repo) => repo.updateSavedSearch(input)),
    deleteSavedSearch: (input) =>
      runOnRepository((repo) => repo.deleteSavedSearch(input)),
    publishPosting: (input) =>
      runOnRepository((repo) => repo.publishPosting(input)),
    reopenPosting: (input) =>
      runOnRepository((repo) => repo.reopenPosting(input)),
    requestPostingRepublishReview: (input) =>
      runOnRepository((repo) => repo.requestPostingRepublishReview(input)),
    reviewPostingRepublish: (input) =>
      runOnRepository((repo) => repo.reviewPostingRepublish(input)),
    takeDownPosting: (input) =>
      runOnRepository((repo) => repo.takeDownPosting(input)),
    updatePosting: (input) =>
      runOnRepository((repo) => repo.updatePosting(input)),
  };

  return repository;
};

interface PostingTargetInput {
  actorId: string;
  actorRole: string;
  companyId: string;
  postingId: string;
}
