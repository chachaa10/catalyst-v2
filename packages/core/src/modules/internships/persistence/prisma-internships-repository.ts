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
  PostingDeadlineJob,
  PostingDeadlineOutcome,
  PostingOutcome,
  PostingTakedownOutcome,
  PostingWriteInput,
  PublicationTarget,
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
import {
  branchCutoff,
  targetCutoff,
  postingDeadlineCutoff,
  postingIntakeLastDay,
  postingIntakeProblem,
  postingRestrictionForIntake,
} from "@core/modules/internships/domain/intake";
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
  canEditPosting,
  canPublishPosting,
  isPostingTakedownActive,
  isPostingTakedownCategory,
  isPostingTakedownStatus,
} from "@core/modules/internships/domain/posting-policy";
import {
  draftDate,
  normalizeRequirementKey,
  postingDateInManila,
  postingDateOf,
} from "@core/modules/internships/domain/publication";
import type { PostingApplicationRequirement } from "@core/modules/internships/domain/publication";
import type { PublicationDraft } from "@core/modules/internships/publication.contract";
import { isNumericId, slugify, toBigIntId } from "@core/shared/keys";
import {
  decodeRowEffect,
  decodeRowResult,
  liftRowResult,
} from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Option, Result, Schema } from "effect";

import {
  bookmarkPayloadSchema,
  companyRefRowSchema,
  discoveryApplicationRowSchema,
  discoveryBookmarkRowSchema,
  discoveryPostingPayloadSchema,
  discoveryStudentProfileRowSchema,
  enrollmentDiscoveryRowSchema,
  idRowSchema,
  jsonObjectSchema,
  postingApplicationRequirementsSchema,
  postingRecordSchema,
  programIdRowSchema,
  programOptionRowSchema,
  publicCompanyPayloadSchema,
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

const publicTermsSelect = {
  allowanceCategory: true,
  branches: {
    orderBy: { id: "asc" },
    select: {
      targetReachedAt: true,
      keptOpenAt: true,
      closedAt: true,
      closeReason: true,
      id: true,
      locationId: true,
      location: { select: { address: true } },
      target: true,
    },
  },
  department: true,
} as const satisfies Prisma.PostingSelect;

const postingSelect = {
  ...publicTermsSelect,
  allowReapply: true,
  applicationRequirements: true,
  archiveReason: true,
  archivedAt: true,
  branchBased: true,
  eligibleAllPrograms: true,
  publicationAt: true,
  publicationById: true,
  publicationFailure: true,
  recordVersion: true,
  responsibilities: true,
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
  },
  postingSkills: {
    orderBy: { createdAt: "asc" },
    select: { skill: { select: { name: true, slug: true } }, skillType: true },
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

const branchesOf = (record: Pick<PostingRecord, "branches" | "deadline">) =>
  record.branches.map((branch) => ({
    cutoff: branchCutoff(record.deadline, branch).toISOString(),
    reached: branch.targetReachedAt !== null,
    keptOpen: branch.keptOpenAt !== null,
    address: branch.location.address,
    closedAt: branch.closedAt?.toISOString() ?? null,
    closeReason: branch.closeReason,
    id: String(branch.id),
    locationId: String(branch.locationId),
    target: branch.target,
  }));

const applicationRequirementsOf = (record: {
  applicationRequirements: unknown;
}) => {
  const decoded = Schema.decodeUnknownOption(
    postingApplicationRequirementsSchema
  )(record.applicationRequirements);

  return (Option.getOrNull(decoded) ?? []).map(
    ({ instructions, key, label }) => ({ instructions, key, label })
  );
};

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
    scheduledAt: record.publicationAt?.toISOString() ?? null,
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
  const firstProgram = programOf(record);

  return {
    ...rowFromRecord(record),
    archiveReason: record.archiveReason,
    archivedAt: record.archivedAt?.toISOString() ?? null,
    closeReason: record.reviewReason,
    intakeCutoff: postingDeadlineCutoff(record.deadline).toISOString(),
    programId: firstProgram?.slug ?? "",
    publishedAt: record.publishedAt?.toISOString() ?? null,
    publication: record.branchBased
      ? {
          allowanceCategory: record.allowanceCategory,
          allowReapply: record.allowReapply,
          applicationRequirements: applicationRequirementsOf(record),
          branches: branchesOf(record),
          deadline:
            postingDateOf(record.deadline) === draftDate
              ? ""
              : postingDateOf(record.deadline),
          department: record.department,
          eligibleAllPrograms: record.eligibleAllPrograms,
          expectedStart: record.expectedStartDate
            ? postingDateOf(record.expectedStartDate)
            : "",
          failure: record.publicationFailure,
          programIds: record.postingPrograms.map(({ program }) => program.slug),
          responsibilities: record.responsibilities,
          skills: record.postingSkills.map(({ skill, skillType }) => ({
            ...skill,
            type: skillType,
          })),
          scheduledAt: record.publicationAt?.toISOString() ?? null,
        }
      : undefined,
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

const publicationFailureRecipients = async (
  db: TransactionClient,
  companyId: bigint
) => {
  const company = await db.company.findUnique({
    select: {
      employerUser: {
        select: {
          banned: true,
          email: true,
          id: true,
          role: true,
          status: true,
        },
      },
    },
    where: { id: companyId },
  });

  const recipient = company?.employerUser;

  return recipient?.role === "company_representative" &&
    recipient.status === "active" &&
    !recipient.banned
    ? [{ email: recipient.email, userId: String(recipient.id) }]
    : [];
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

  if (query.role !== "company_representative") {
    where.NOT = { status: "draft", publishedAt: null };
  }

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

const intakeCompanySelect = {
  archivedAt: true,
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
  status: true,
  suspendedAt: true,
  vacantAt: true,
} as const satisfies Prisma.CompanySelect;

const intakeSelect = {
  archivedAt: true,
  branches: publicTermsSelect.branches,
  deadline: true,
  reviewReason: true,
  status: true,
  takedownStatus: true,
} as const satisfies Prisma.PostingSelect;

const discoveryPostingSelect = {
  ...publicTermsSelect,
  ...intakeSelect,
  allowanceCentavos: true,
  allowReapply: true,
  availableSlots: true,
  company: {
    select: {
      ...intakeCompanySelect,
      address: true,
      description: true,
      industry: true,
      registeredName: true,
      slug: true,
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
} satisfies Prisma.PostingSelect;

type DiscoveryPostingPayload = Prisma.PostingGetPayload<{
  select: typeof discoveryPostingSelect;
}>;

const toDiscoveryPostingRecord = (
  recordInput: DiscoveryPostingPayload,
  now: Date
) =>
  Result.map(
    decodeRowResult(discoveryPostingPayloadSchema, recordInput),
    (record) => {
      const branches = branchesOf(record).map((branch) => ({
        address: branch.address,
        id: branch.id,
        locationId: branch.locationId,
        target: branch.target,
        accepting: postingIntakeProblem(record, now, branch.id) === null,
        cutoff: branch.cutoff,
      }));

      const accepting = branches.filter((branch) => branch.accepting);

      let cutoff = postingDeadlineCutoff(record.deadline).toISOString();

      for (const { cutoff: locationCutoff } of accepting) {
        if (locationCutoff < cutoff) {
          cutoff = locationCutoff;
        }
      }

      return {
        allowanceCategory: record.allowanceCategory,
        branches,
        accepting: postingIntakeProblem(record, now) === null,
        cutoff,
        postedDeadline: postingDateOf(record.deadline),
        department: record.department,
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
        deadline: cutoff.slice(0, 10),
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
        remainingSlots: accepting.length,
        requiredSkills: record.postingSkills
          .filter((row) => row.skillType === "required")
          .map((row) => row.skill),
        responsibilities: record.responsibilities,
        schedule: record.schedule,
        slug: record.slug,
        title: record.positionTitle,
        workArrangement: record.workArrangement,
      } satisfies DiscoveryPostingRecord;
    }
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

const bookmarkRecordSelect = {
  posting: {
    select: {
      ...intakeSelect,
      availableSlots: true,
      company: { select: { ...intakeCompanySelect, registeredName: true } },
      location: true,
      positionTitle: true,
      slug: true,
    },
  },
} satisfies Prisma.StudentBookmarkSelect;

type BookmarkPayload = Prisma.StudentBookmarkGetPayload<{
  select: typeof bookmarkRecordSelect;
}>;

const bookmarkAvailability = (
  posting: Parameters<typeof postingIntakeProblem>[0],
  now: Date
) => {
  const problem = postingIntakeProblem(posting, now);

  if (problem === null) {
    return "available";
  }

  if (
    posting.archivedAt !== null ||
    (posting.status !== "published" && posting.status !== "closed")
  ) {
    return "unavailable";
  }

  if (problem === "application_deadline_passed") {
    return "deadline_passed";
  }

  return problem === "posting_not_open" ? "closed" : "unavailable";
};

const toBookmarkRecord = (recordInput: BookmarkPayload, now: Date) =>
  Result.map(
    decodeRowResult(bookmarkPayloadSchema, recordInput),
    ({ posting }) => {
      const state = bookmarkAvailability(posting, now);

      return {
        capacity: posting.availableSlots,
        companyArchived: posting.company.archivedAt !== null,
        companyName: posting.company.registeredName,
        companyStatus: posting.company.status,
        deadline: postingIntakeLastDay(posting.deadline),
        location: posting.location,
        postingArchived: posting.archivedAt !== null,
        postingSlug: posting.slug,
        postingStatus: posting.status,
        remainingSlots: 0,
        state,
        title: posting.positionTitle,
      } satisfies BookmarkRecord;
    }
  );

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

const lockOwnedPosting = async (
  db: TransactionClient,
  input: { companyId: string; postingId: string }
) => {
  const current = await readPosting(db, input.postingId, input.companyId);

  if (Result.isFailure(current)) {
    return current;
  }

  await lockPostingById(db, current.success.id);

  return await readPosting(db, input.postingId, input.companyId);
};

const companyPublicationScope = async (
  db: TransactionClient,
  companyId: string
) => {
  const company = await db.company.findFirst({
    select: { id: true, institutionId: true, vacantAt: true },
    where: { archivedAt: null, ...companyWhere(companyId) },
  });

  if (!company) {
    throw internshipNotFoundError("posting_not_found");
  }

  return company;
};

const registeredBranches = async (
  db: TransactionClient,
  companyId: bigint,
  branches: PublicationDraft["branches"]
) => {
  const ids = branches.map((branch) => actorBigIntId(branch.locationId));

  const locations = await db.companyBranch.findMany({
    select: { address: true, id: true },
    where: { companyId, id: { in: ids } },
  });

  if (
    locations.length !== ids.length ||
    new Set(
      locations.map(({ address }) =>
        address.trim().replaceAll(/\s+/gu, " ").toLowerCase()
      )
    ).size !== ids.length
  ) {
    throw internshipValidationError("choose_distinct_registered_locations");
  }

  return locations.map((location) => ({
    address: location.address,
    companyId,
    locationId: location.id,
    target:
      branches.find((branch) => branch.locationId === String(location.id))
        ?.target ?? 0,
  }));
};

const activePrograms = async (
  db: TransactionClient,
  institutionId: bigint,
  programIds: readonly string[]
) => {
  const programs = await db.program.findMany({
    select: { id: true },
    where: { archivedAt: null, institutionId, slug: { in: [...programIds] } },
  });

  if (programs.length !== new Set(programIds).size) {
    throw internshipValidationError("choose_company_programs");
  }

  return programs.map(({ id }) => ({ programId: id }));
};

const activePostingSkills = async (
  db: DatabaseClient,
  selected: NonNullable<PublicationDraft["skills"]>
) => {
  const skills = await db.skill.findMany({
    select: { id: true, slug: true },
    where: { archivedAt: null, slug: { in: selected.map(({ slug }) => slug) } },
  });

  if (skills.length !== selected.length) {
    throw internshipValidationError("choose_distinct_posting_skills");
  }

  const ids = new Map(skills.map(({ id, slug }) => [slug, id]));

  return selected.flatMap(({ slug, type }) => {
    const skillId = ids.get(slug);

    return skillId === undefined ? [] : [{ skillId, skillType: type }];
  });
};

const publicationAudit = (
  input: Omit<PublicationTarget, "postingId">,
  action: string,
  targetId: string,
  metadata?: AuditInput["metadata"]
) =>
  ({
    action,
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: metadata ?? null,
    outcome: "done",
    targetId,
    targetType: "posting",
  }) satisfies AuditInput;

const publicationOutcome = (posting: PostingRecord, audit: AuditInput) =>
  Result.map(
    toDetail(posting),
    (detail) =>
      ({
        auditEvents: [audit],
        posting: detail,
      }) satisfies PostingOutcome
  );

const validatePublication = async (
  db: TransactionClient,
  posting: PostingRecord,
  at: Date
) => {
  if (!posting.branchBased) {
    return;
  }

  if (posting.positionTitle.length < 3) {
    throw internshipValidationError("the_title_needs_3_characters_or_more");
  }

  if (posting.description.length < 20) {
    throw internshipValidationError(
      "the_description_needs_20_characters_or_more"
    );
  }

  if (posting.responsibilities === null) {
    throw internshipValidationError("enter_posting_responsibilities");
  }

  if (!posting.allowanceCategory) {
    throw internshipValidationError("choose_an_allowance_category");
  }

  if (posting.branches.length === 0 || posting.workArrangement !== "onsite") {
    throw internshipValidationError("choose_distinct_registered_locations");
  }

  if (postingDateOf(posting.deadline) < postingDateInManila(at)) {
    throw internshipConflictError("deadline_passed");
  }

  if (!posting.eligibleAllPrograms && posting.postingPrograms.length === 0) {
    throw internshipValidationError("choose_company_programs");
  }

  const company = await companyPublicationScope(db, posting.company.slug);

  if (posting.eligibleAllPrograms) {
    const program = await db.program.findFirst({
      select: { id: true },
      where: { archivedAt: null, institutionId: company.institutionId },
    });

    if (!program) {
      throw internshipValidationError("choose_company_programs");
    }
  } else {
    await activePrograms(
      db,
      company.institutionId,
      posting.postingPrograms.map(({ program }) => program.slug)
    );
  }
};

const deadlineEvents = (deadline: Date) => {
  const cutoff = postingDeadlineCutoff(deadline);
  const day = 86_400_000;

  return [
    { kind: "grace", at: new Date(cutoff.getTime() - 7 * day) },
    { kind: "reminder", at: new Date(cutoff.getTime() - 2 * day) },
    { kind: "close", at: cutoff },
  ] as const;
};

const deadlineNoticeTitle = {
  grace: (title: string) => `Deadline grace started for ${title}`,
  reminder: (title: string) => `Two days remaining for ${title}`,
  close: (title: string) => `Intake closed for ${title}`,
};

const deadlineJobKey = (id: bigint, deadline: Date, kind: string) =>
  `posting-deadline:${id}:${postingDateOf(deadline)}:${kind}`;

type IntakePosting = Prisma.PostingGetPayload<{
  select: typeof intakeSelect;
}> & { id: bigint; slug: string };

const targetPrefix = (id: bigint) => `posting-target:${id}:`;

const scheduleTargets = async (
  db: TransactionClient,
  posting: IntakePosting,
  now: Date
) => {
  const jobs = posting.branches.flatMap((branch) => {
    const cutoff = targetCutoff(branch);

    if (
      posting.status !== "published" ||
      !branch.targetReachedAt ||
      !cutoff ||
      branch.closedAt ||
      cutoff >= postingDeadlineCutoff(posting.deadline)
    ) {
      return [];
    }

    return [
      { kind: "grace", at: branch.targetReachedAt },
      { kind: "reminder", at: new Date(cutoff.getTime() - 2 * 86_400_000) },
      { kind: "close", at: cutoff },
    ].flatMap(({ at, kind }) =>
      kind !== "close" && at < now && now >= cutoff
        ? []
        : [
            {
              idempotencyKey: targetPrefix(branch.id) + kind,
              jobType: "posting_deadline" as const,
              nextAttemptAt: at,
              subjectId: posting.id,
              subjectSlug: posting.slug,
              subjectType: "posting",
            },
          ]
    );
  });

  await db.job.deleteMany({
    where: {
      jobType: "posting_deadline",
      subjectId: posting.id,
      status: "pending",
      idempotencyKey: {
        startsWith: "posting-target:",
        notIn: jobs.map((job) => job.idempotencyKey),
      },
    },
  });

  if (jobs.length) {
    await db.job.createMany({ data: jobs, skipDuplicates: true });
  }
};

const reopeningBranches = (
  record: PostingRecord,
  input: Parameters<InternshipsRepositoryContract["reopenPosting"]>[0]
) => {
  const selected = record.branches.filter(
    (branch) =>
      (input.keepOpen
        ? input.branchId !== undefined &&
          record.status === "published" &&
          branch.targetReachedAt !== null &&
          !branch.keptOpenAt &&
          branch.closedAt === null &&
          input.now < branchCutoff(record.deadline, branch)
        : record.status === "closed" ||
          branch.closedAt !== null ||
          input.now >= branchCutoff(record.deadline, branch)) &&
      (input.branchId === undefined || String(branch.id) === input.branchId)
  );

  if (isPostingTakedownActive(record.takedownStatus)) {
    throw internshipConflictError("posting_takedown_review_required");
  }

  if (
    (record.status !== "closed" && record.status !== "published") ||
    (record.status !== "closed" && selected.length === 0) ||
    (input.branchId !== undefined && selected.length === 0) ||
    (input.keepOpen
      ? selected.length !== 1
      : postingDateOf(record.deadline) < postingDateInManila(input.now))
  ) {
    throw internshipConflictError(
      "a_posting_reopens_before_its_deadline_while_the_term_is_active"
    );
  }

  return selected;
};

const scheduleDeadlineJobs = async (
  db: TransactionClient,
  posting: IntakePosting,
  now: Date
) => {
  await db.job.deleteMany({
    where: {
      jobType: "posting_deadline",
      subjectId: posting.id,
      idempotencyKey: { startsWith: "posting-deadline:" },
      status: "pending",
    },
  });
  await scheduleTargets(db, posting, now);
  await db.job.createMany({
    data: deadlineEvents(posting.deadline)
      .filter(({ at, kind }) => at >= now || kind === "close")
      .map(({ at, kind }) => ({
        idempotencyKey: deadlineJobKey(posting.id, posting.deadline, kind),
        jobType: "posting_deadline",
        nextAttemptAt: at,
        subjectId: posting.id,
        subjectSlug: posting.slug,
        subjectType: "posting",
      })),
    skipDuplicates: true,
  });
};

const resumeIntake = async (
  db: TransactionClient,
  record: PostingRecord,
  selected: ReturnType<typeof reopeningBranches>,
  input: Parameters<InternshipsRepositoryContract["reopenPosting"]>[0]
) => {
  const reached = selected.filter((branch) => branch.targetReachedAt !== null);

  if (reached.length && !input.keepOpen && !input.overrideTarget) {
    throw internshipConflictError("reached_target_requires_override");
  }

  if (reached.length) {
    await db.postingBranch.updateMany({
      where: { id: { in: reached.map((branch) => branch.id) } },
      data: { keptOpenAt: input.now },
    });
  }

  if (input.keepOpen) {
    const updated = await db.posting.findUniqueOrThrow({
      select: postingSelect,
      where: { id: record.id },
    });

    await scheduleTargets(db, updated, input.now);

    return updated;
  }

  await db.postingBranch.updateMany({
    data: { closedAt: null, closeReason: null },
    where: { id: { in: selected.map((branch) => branch.id) } },
  });

  const updated = await db.posting.update({
    data: { closedAt: null, reviewReason: null, status: "published" },
    select: postingSelect,
    where: { id: record.id },
  });

  await scheduleDeadlineJobs(db, updated, input.now);

  return updated;
};

const closeAtDeadline = async (
  db: TransactionClient,
  posting: { id: bigint; branches: readonly { id: bigint }[] },
  cutoff: Date
) => {
  if (posting.branches.length === 0) {
    await db.posting.update({
      data: { closedAt: cutoff, status: "closed" },
      where: { id: posting.id },
    });

    return;
  }

  await db.postingBranch.updateMany({
    data: { closedAt: cutoff },
    where: { postingId: posting.id, closedAt: null },
  });
};

const processTargetJob = async (
  db: TransactionClient,
  posting: IntakePosting & {
    companyId: bigint;
    positionTitle: string;
    company: Parameters<typeof postingIntakeProblem>[0]["company"];
  },
  branch: IntakePosting["branches"][number],
  key: string,
  input: { now: Date }
) => {
  const cutoff = targetCutoff(branch);

  if (
    !cutoff ||
    branch.closedAt ||
    posting.status !== "published" ||
    posting.archivedAt ||
    cutoff >= postingDeadlineCutoff(posting.deadline)
  ) {
    return null;
  }

  const closing = key.endsWith(":close");
  const reminder = key.endsWith(":reminder");

  if (closing) {
    if (input.now < cutoff) {
      return null;
    }

    await db.postingBranch.update({
      where: { id: branch.id },
      data: { closedAt: cutoff },
    });
  } else if (
    input.now >= cutoff ||
    (!reminder && input.now.getTime() >= cutoff.getTime() - 2 * 86_400_000)
  ) {
    return null;
  }

  const notice = reminder ? "Two days remaining" : "Target reached";
  const label = closing ? "Intake closed" : notice;

  return {
    recipients:
      postingRestrictionForIntake(posting, input.now) === null
        ? await activeDeadlineRecipients(db, posting.companyId)
        : [],
    postingId: posting.slug,
    title: `${label} for ${posting.positionTitle} at ${branch.location.address}`,
    message: closing
      ? "Existing applications, interviews and offers continue."
      : `Applications remain open through ${cutoff.toISOString().slice(0, 10)} Philippine time.`,
    auditEvents: closing
      ? [
          {
            action: "posting.target_close",
            actorId: null,
            actorRole: "system",
            metadata: {
              branchIds: [String(branch.id)],
              cutoff: cutoff.toISOString(),
            },
            outcome: "done",
            targetId: posting.slug,
            targetType: "posting",
          },
        ]
      : [],
  } satisfies PostingDeadlineOutcome;
};

const processDeadlineJobRecord = async (
  db: TransactionClient,
  input: PostingDeadlineJob & { now: Date }
) => {
  const reference = await db.posting.findUnique({
    select: { companyId: true },
    where: { id: input.postingId },
  });

  if (reference === null) {
    return null;
  }

  await db.$queryRaw`SELECT id FROM companies WHERE id = ${reference.companyId} FOR SHARE`;
  await lockPostingById(db, input.postingId);

  const job = await db.job.findFirst({
    select: { idempotencyKey: true },
    where: {
      id: input.id,
      jobType: "posting_deadline",
      status: "pending",
      nextAttemptAt: { lte: input.now },
    },
  });

  if (job === null) {
    return null;
  }

  const posting = await db.posting.findUniqueOrThrow({
    select: {
      ...intakeSelect,
      company: { select: intakeCompanySelect },
      companyId: true,
      id: true,
      positionTitle: true,
      slug: true,
    },
    where: { id: input.postingId },
  });

  await db.job.update({
    data: { completedAt: input.now, status: "completed" },
    where: { id: input.id },
  });

  const key = job.idempotencyKey ?? "";

  const location = posting.branches.find((row) =>
    key.startsWith(targetPrefix(row.id))
  );

  if (location) {
    return await processTargetJob(db, posting, location, key, input);
  }

  const event = deadlineEvents(posting.deadline).find(
    ({ kind }) =>
      deadlineJobKey(posting.id, posting.deadline, kind) === job.idempotencyKey
  );

  const available = postingIntakeProblem(posting, input.now);

  if (
    event === undefined ||
    posting.archivedAt !== null ||
    posting.status !== "published" ||
    (posting.branches.length > 0 &&
      posting.branches.every((branch) => branch.closedAt !== null))
  ) {
    return null;
  }

  const cutoff = postingDeadlineCutoff(posting.deadline);

  if (event.kind !== "close" && (available !== null || input.now >= cutoff)) {
    return null;
  }

  if (
    event.kind === "grace" &&
    input.now >= deadlineEvents(posting.deadline)[1].at
  ) {
    return null;
  }

  const closing = event.kind === "close";

  if (closing) {
    await closeAtDeadline(db, posting, cutoff);
  }

  const recipients =
    postingRestrictionForIntake(posting, input.now) === null
      ? await activeDeadlineRecipients(db, posting.companyId)
      : [];

  const auditEvents: AuditInput[] = closing
    ? [
        {
          action: "posting.deadline_close",
          actorId: null,
          actorRole: "system",
          metadata: {
            cutoff: cutoff.toISOString(),
            branchIds: posting.branches
              .filter((branch) => branch.closedAt === null)
              .map((branch) => String(branch.id)),
          },
          outcome: "done",
          targetId: posting.slug,
          targetType: "posting",
        },
      ]
    : [];

  const deadline = postingIntakeLastDay(posting.deadline);

  return {
    auditEvents,
    recipients,
    postingId: posting.slug,
    message: closing
      ? "The application deadline passed. Existing applications, interviews and offers continue."
      : `Applications remain open through ${deadline} Philippine time.`,
    title: deadlineNoticeTitle[event.kind](posting.positionTitle),
  } satisfies PostingDeadlineOutcome;
};

const activeDeadlineRecipients = async (
  db: TransactionClient,
  companyId: bigint
) => {
  const rows = await db.companyRepresentative.findMany({
    select: { user: { select: { id: true, email: true } } },
    where: {
      companyId,
      status: "active",
      isAuthorizedRepresentative: true,
      user: { status: "active", role: "company_representative" },
    },
  });

  return rows.flatMap(({ user }) =>
    user === null ? [] : [{ email: user.email, userId: String(user.id) }]
  );
};

const savePublishedCorrection = async (
  db: TransactionClient,
  input: PublicationTarget & {
    deadline: string;
    description: string;
    now: Date;
  },
  current: PostingRecord
) => {
  const { description, deadline } = input;
  const oldDeadline = postingDateOf(current.deadline);

  if (description.length < 20) {
    throw internshipValidationError(
      "the_description_needs_20_characters_or_more"
    );
  }

  if (
    deadline < oldDeadline ||
    (current.expectedStartDate &&
      deadline >= postingDateOf(current.expectedStartDate))
  ) {
    throw internshipConflictError("published_posting_terms_are_locked");
  }

  const extending = deadline !== oldDeadline;

  if (
    extending &&
    current.status === "published" &&
    input.now >= postingDeadlineCutoff(current.deadline)
  ) {
    await closeAtDeadline(db, current, postingDeadlineCutoff(current.deadline));
  }

  const updated = await db.posting.update({
    data: { deadline: toDate(deadline), description },
    select: postingSelect,
    where: { id: current.id },
  });

  const changes: Record<string, { from: string; to: string }> = {};

  if (description !== current.description) {
    changes["description"] = { from: current.description, to: description };
  }

  if (extending) {
    if (updated.status === "published") {
      await scheduleDeadlineJobs(db, updated, input.now);
    }

    changes["deadline"] = { from: oldDeadline, to: deadline };
  }

  return publicationOutcome(
    updated,
    publicationAudit(input, "posting.correct", current.slug, changes)
  );
};

const scheduleAuditAction = (at: Date | null, failed: boolean) => {
  if (failed) {
    return "posting.schedule_failed";
  }

  return at ? "posting.schedule" : "posting.cancel_schedule";
};

const assertPrivateEditableDraft = (posting: PostingRecord) => {
  if (posting.publicationAt) {
    throw internshipConflictError("cancel_scheduled_publication_first");
  }

  if (
    posting.publishedAt ||
    posting.status === "published" ||
    posting.status === "closed"
  ) {
    throw internshipConflictError("published_posting_terms_are_locked");
  }

  if (posting.status !== "draft" || posting.takedownStatus !== null) {
    throw internshipConflictError("not_a_draft");
  }
};

const assertLegacyPostingWrite = (
  current: PostingRecord,
  next: PostingWriteInput["input"]
) => {
  if (current.branchBased) {
    throw internshipConflictError("published_posting_terms_are_locked");
  }

  if (
    current.publishedAt &&
    (next.slots !== current.availableSlots ||
      next.location.trim() !== current.location ||
      next.workMode !== current.workArrangement ||
      !isPostingTakedownActive(current.takedownStatus))
  ) {
    throw internshipConflictError("published_posting_terms_are_locked");
  }
};

const resolveApplicationRequirements = async (
  db: DatabaseClient,
  keys: readonly string[]
) => {
  const uniqueKeys = [...new Set(keys.map(normalizeRequirementKey))].filter(
    (key) => key.length > 0
  );

  if (uniqueKeys.length === 0) {
    return [] satisfies PostingApplicationRequirement[];
  }

  const rows = await db.requirement.findMany({
    orderBy: { name: "asc" },
    select: { instructions: true, name: true, slug: true },
    where: {
      isCurrent: true,
      stage: "pre_deployment",
      status: "active",
    },
  });

  const byKey = new Map(
    rows.map((row) => [normalizeRequirementKey(row.slug), row] as const)
  );

  const selected: PostingApplicationRequirement[] = [];

  for (const key of uniqueKeys) {
    const row = byKey.get(key);

    if (row === undefined) {
      throw internshipValidationError(
        "choose_approved_application_requirements"
      );
    }

    selected.push({
      instructions: row.instructions,
      key: row.slug,
      label: row.name,
    });
  }

  return selected;
};

const draftWriteFields = (
  draft: PublicationDraft,
  branches: readonly { address: string; target: number }[],
  applicationRequirements: readonly PostingApplicationRequirement[]
) => ({
  allowanceCategory: draft.allowanceCategory,
  allowanceCentavos: null,
  allowReapply: draft.allowReapply,
  applicationRequirements: applicationRequirements.map(
    ({ instructions, key, label }) => ({ instructions, key, label })
  ),
  availableSlots: branches.reduce((sum, branch) => sum + branch.target, 0),
  branchBased: true,
  deadline: toDate(draft.deadline || draftDate),
  department: trimmedOrNull(draft.department),
  description: draft.description,
  eligibleAllPrograms: draft.eligibleAllPrograms,
  expectedStartDate:
    draft.expectedStart === "" ? null : toDate(draft.expectedStart),
  location: branches
    .map(({ address }) => address)
    .join(", ")
    .slice(0, 200),
  positionTitle: draft.title,
  qualifications: trimmedOrNull(draft.qualifications),
  responsibilities: trimmedOrNull(draft.responsibilities),
  workArrangement: "onsite" as const,
});

const saveDraftRecord = async (
  db: DatabaseClient,
  input: Parameters<InternshipsRepositoryContract["savePublicationDraft"]>[0]
) => {
  const company = await companyPublicationScope(db, input.companyId);
  assertPostingNotVacant(company.vacantAt);
  const { draft } = input;

  const postingTarget =
    input.postingId === undefined
      ? null
      : { ...input, postingId: input.postingId };

  const existing = postingTarget
    ? await lockOwnedPosting(db, postingTarget)
    : null;

  if (existing && Result.isFailure(existing)) {
    return Result.fail(existing.failure);
  }

  const current = existing?.success;

  if (current) {
    assertPrivateEditableDraft(current);
  }

  const branches = await registeredBranches(db, company.id, draft.branches);

  const programs = draft.eligibleAllPrograms
    ? []
    : await activePrograms(db, company.institutionId, draft.programIds);

  const skills = await activePostingSkills(db, draft.skills ?? []);

  const applicationRequirements = await resolveApplicationRequirements(
    db,
    draft.applicationRequirements ?? []
  );

  const data = draftWriteFields(draft, branches, applicationRequirements);

  const branchRows = branches.map(({ locationId, target }) => ({
    locationId,
    target,
  }));

  const posting = current
    ? await db.posting.update({
        data: {
          ...data,
          branches: {
            deleteMany: {},
            createMany: {
              data: branchRows,
            },
          },
          postingPrograms: {
            deleteMany: {},
            createMany: { data: programs },
          },
          postingSkills: { deleteMany: {}, createMany: { data: skills } },
        },
        select: postingSelect,
        where: { id: current.id },
      })
    : await db.posting.create({
        data: {
          ...data,
          branches: {
            createMany: {
              data: branchRows,
            },
          },
          companyId: company.id,
          createdById: actorBigIntId(input.actorId),
          postingPrograms: { createMany: { data: programs } },
          postingSkills: { createMany: { data: skills } },
          slug: postingSlug(draft.title || "draft"),
        },
        select: postingSelect,
      });

  return publicationOutcome(
    posting,
    publicationAudit(
      input,
      current ? "posting.update" : "posting.create",
      posting.slug
    )
  );
};

const saveScheduleRecord = async (
  db: DatabaseClient,
  input: Parameters<InternshipsRepositoryContract["setPublicationSchedule"]>[0]
) => {
  const existing = await lockOwnedPosting(db, input);

  if (Result.isFailure(existing)) {
    return Result.fail(existing.failure);
  }

  const current = existing.success;

  if (
    !current.branchBased ||
    current.status !== "draft" ||
    current.publishedAt
  ) {
    throw internshipConflictError("not_a_draft");
  }

  if (input.at) {
    if (current.publicationFailure !== null) {
      throw internshipConflictError("publish_failed_schedule_manually");
    }

    if (
      input.at.getTime() <= input.now.getTime() ||
      postingDateInManila(input.at) > postingDateOf(current.deadline)
    ) {
      throw internshipValidationError("enter_a_future_publication_time");
    }

    await validatePublication(db, current, input.at);
  }

  if (input.at === null && current.publicationAt === null) {
    return Result.map(toDetail(current), (posting) => ({
      auditEvents: [],
      posting,
      representativeRecipients: [],
    }));
  }

  const posting = await db.posting.update({
    data: {
      publicationAt: input.at,
      publicationById: input.at ? actorBigIntId(input.actorId) : null,
      publicationFailure: input.failure ?? null,
      recordVersion: { increment: 1 },
    },
    select: postingSelect,
    where: { id: current.id },
  });

  const failed = input.failure !== undefined;

  const representativeRecipients = failed
    ? await publicationFailureRecipients(db, current.companyId)
    : [];

  const action = scheduleAuditAction(input.at, failed);

  return Result.map(toDetail(posting), (detail) => ({
    auditEvents: [
      publicationAudit(input, action, posting.slug, {
        publicationAt: input.at?.toISOString() ?? null,
        failure: input.failure ?? null,
      }),
    ],
    posting: detail,
    representativeRecipients,
  }));
};

const publishPostingRecord = async (
  db: DatabaseClient,
  input: PostingTargetInput & { now: Date }
) => {
  const decodedCurrent = await lockOwnedPosting(db, input);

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

  if (current.branchBased) {
    if (current.status !== "draft" && current.takedownStatus !== "approved") {
      throw internshipConflictError("not_a_draft");
    }

    await validatePublication(db, current, input.now);
  } else if (!canPublishPosting(decodedFacts.success, input.now)) {
    throw internshipConflictError(
      "the_posting_is_not_a_draft_with_a_free_slot_and_a_future_deadline"
    );
  }

  await assertCompanyCanPublishPosting(db, current.companyId);

  const updated = await db.posting.update({
    data: {
      publicationAt: null,
      publicationById: null,
      publicationFailure: null,
      publishedAt: current.publishedAt ?? input.now,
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

  await scheduleDeadlineJobs(db, updated, input.now);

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
};

const publicationMethods = (db: DatabaseClient) =>
  ({
    listPublicationOptions: (companyId) =>
      dbResultCall("could_not_read_the_programs", async () => {
        const company = await companyPublicationScope(db, companyId);

        const [locations, programs, skills, requirements] = await Promise.all([
          db.companyBranch.findMany({
            orderBy: { address: "asc" },
            select: { address: true, id: true },
            where: { companyId: company.id },
          }),
          db.program.findMany({
            orderBy: { abbreviation: "asc" },
            select: { abbreviation: true, name: true, slug: true },
            where: { archivedAt: null, institutionId: company.institutionId },
          }),
          db.skill.findMany({
            orderBy: { name: "asc" },
            select: { name: true, slug: true },
            where: { archivedAt: null },
          }),
          db.requirement.findMany({
            orderBy: { name: "asc" },
            select: { instructions: true, name: true, slug: true },
            where: {
              isCurrent: true,
              stage: "pre_deployment",
              status: "active",
            },
          }),
        ]);

        return Result.succeed({
          applicationRequirements: requirements.map(
            ({ instructions, name, slug }) => ({
              instructions,
              key: slug,
              label: name,
            })
          ),
          locations: locations.map(({ address, id }) => ({
            address,
            id: String(id),
          })),
          programs: programs.map(({ abbreviation, name, slug }) => ({
            code: abbreviation,
            id: slug,
            name,
          })),
          skills,
        });
      }),

    savePublicationDraft: (input) =>
      dbResultCall(
        "could_not_save_the_posting",
        async () => await saveDraftRecord(db, input)
      ),

    correctPublishedPosting: (input) =>
      dbResultCall("could_not_save_the_posting", async () => {
        const existing = await lockOwnedPosting(db, input);

        if (Result.isFailure(existing)) {
          return Result.fail(existing.failure);
        }

        const current = existing.success;
        assertPostingNotVacant(current.company.vacantAt);

        if (
          current.takedownStatus === "pending_review" ||
          current.takedownStatus === "approved"
        ) {
          throw internshipConflictError("posting_correction_under_review");
        }

        if (
          !current.publishedAt &&
          current.status !== "published" &&
          current.status !== "closed"
        ) {
          throw internshipConflictError("published_posting_terms_are_locked");
        }

        return await savePublishedCorrection(db, input, current);
      }),

    duplicatePosting: (input) =>
      dbResultCall("could_not_create_the_posting", async () => {
        const existing = await lockOwnedPosting(db, input);

        if (Result.isFailure(existing)) {
          return Result.fail(existing.failure);
        }

        const current = existing.success;
        assertPostingNotVacant(current.company.vacantAt);

        const programs = await db.postingProgram.findMany({
          select: { programId: true },
          where: { postingId: current.id },
        });

        const skills = await db.postingSkill.findMany({
          select: { skillId: true, skillType: true },
          where: { postingId: current.id },
        });

        const posting = await db.posting.create({
          data: {
            allowanceCategory: current.allowanceCategory,
            allowReapply: current.allowReapply,
            applicationRequirements: current.applicationRequirements ?? [],
            availableSlots: current.branches.reduce(
              (sum, branch) => sum + branch.target,
              0
            ),
            branchBased: true,
            branches: {
              createMany: {
                data: current.branches.map(({ locationId, target }) => ({
                  locationId,
                  target,
                })),
              },
            },
            companyId: current.companyId,
            createdById: actorBigIntId(input.actorId),
            deadline: toDate(draftDate),
            department: current.department,
            description: current.description,
            eligibleAllPrograms: current.eligibleAllPrograms,
            location: current.branches
              .map(({ location }) => location.address)
              .join(", ")
              .slice(0, 200),
            positionTitle: current.positionTitle,
            postingPrograms: { createMany: { data: programs } },
            postingSkills: { createMany: { data: skills } },
            qualifications: current.qualifications,
            responsibilities: current.responsibilities,
            slug: postingSlug(current.positionTitle || "draft"),
            status: "draft",
            workArrangement: "onsite",
          },
          select: postingSelect,
        });

        return publicationOutcome(
          posting,
          publicationAudit(input, "posting.duplicate", posting.slug, {
            source: current.slug,
          })
        );
      }),

    deletePostingDraft: (input) =>
      dbResultCall("could_not_save_the_posting", async () => {
        const existing = await lockOwnedPosting(db, input);

        if (Result.isFailure(existing)) {
          return Result.fail(existing.failure);
        }

        const current = existing.success;
        assertPostingNotVacant(current.company.vacantAt);

        if (current.publicationAt) {
          throw internshipConflictError("cancel_scheduled_publication_first");
        }

        const dependencies = await db.posting.findUnique({
          select: {
            _count: {
              select: {
                applications: true,
                placements: true,
                studentBookmarks: true,
              },
            },
          },
          where: { id: current.id },
        });

        if (
          current.status !== "draft" ||
          current.publishedAt ||
          current.takedownStatus ||
          !dependencies ||
          Object.values(dependencies._count).some((count) => count > 0)
        ) {
          throw internshipConflictError(
            "only_independent_drafts_can_be_deleted"
          );
        }

        await db.postingBranch.deleteMany({ where: { postingId: current.id } });
        await db.posting.delete({ where: { id: current.id } });

        return publicationOutcome(
          current,
          publicationAudit(input, "posting.delete", current.slug)
        );
      }),

    lockPublication: (input) =>
      dbResultCall("could_not_read_the_posting", async () =>
        Result.flatMap(await lockOwnedPosting(db, input), (row) =>
          Result.map(toDetail(row), (posting) => ({
            posting,
            recordVersion: row.recordVersion,
            scheduledById:
              row.publicationById === null ? null : String(row.publicationById),
          }))
        )
      ),

    listDuePublications: (now) =>
      dbResultCall("could_not_read_the_postings", async () => {
        const rows = await db.posting.findMany({
          orderBy: [{ publicationAt: "asc" }, { id: "asc" }],
          select: {
            company: { select: { slug: true } },
            publicationAt: true,
            publicationById: true,
            recordVersion: true,
            slug: true,
          },
          take: 100,
          where: {
            archivedAt: null,
            publicationAt: { lte: now },
            status: "draft",
          },
        });

        return Result.succeed(
          rows.flatMap((row) =>
            row.publicationAt !== null && row.publicationById !== null
              ? [
                  {
                    at: row.publicationAt,
                    companyId: row.company.slug,
                    postingId: row.slug,
                    recordVersion: row.recordVersion,
                    userId: String(row.publicationById),
                  },
                ]
              : []
          )
        );
      }),

    setPublicationSchedule: (input) =>
      dbResultCall(
        "could_not_publish_the_posting",
        async () => await saveScheduleRecord(db, input)
      ),
  }) satisfies Pick<
    InternshipsRepositoryContract,
    | "listPublicationOptions"
    | "savePublicationDraft"
    | "duplicatePosting"
    | "deletePostingDraft"
    | "correctPublishedPosting"
    | "lockPublication"
    | "listDuePublications"
    | "setPublicationSchedule"
  >;

const createInternshipsRepositoryFor = (db: DatabaseClient) =>
  ({
    ...publicationMethods(db),
    recordTarget: (input) =>
      dbResultCall("could_not_save_the_posting", async () => {
        const changed = await db.postingBranch.updateMany({
          where: {
            id: input.branchId,
            postingId: input.postingId,
            targetReachedAt: null,
            target: { lte: input.count },
          },
          data: { targetReachedAt: input.confirmedAt },
        });

        if (changed.count) {
          const posting = await db.posting.findUniqueOrThrow({
            where: { id: input.postingId },
            select: { ...intakeSelect, id: true, slug: true },
          });

          await scheduleTargets(db, posting, input.confirmedAt);
        }

        return Result.succeed(undefined);
      }),
    listDueDeadlineJobs: (now) =>
      dbResultCall("could_not_read_the_internship_postings", async () => {
        const rows = await db.job.findMany({
          select: { id: true, subjectId: true },
          where: {
            jobType: "posting_deadline",
            status: "pending",
            nextAttemptAt: { lte: now },
          },
          orderBy: [{ nextAttemptAt: "asc" }, { id: "asc" }],
          take: 100,
        });

        return Result.succeed(
          rows.map(({ id, subjectId }) => ({ id, postingId: subjectId }))
        );
      }),
    processDeadlineJob: (input) =>
      dbResultCall("could_not_close_the_posting", async () =>
        Result.succeed(await processDeadlineJobRecord(db, input))
      ),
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

    closePosting: (input) =>
      dbResultCall("could_not_close_the_posting", async () => {
        const decoded = await lockOwnedPosting(db, input);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const record = decoded.success;

        const selected = record.branches.filter(
          (branch) =>
            input.branchId === undefined || String(branch.id) === input.branchId
        );

        if (
          record.status !== "published" ||
          isPostingTakedownActive(record.takedownStatus) ||
          (input.branchId !== undefined &&
            !selected.some((branch) => branch.closedAt === null))
        ) {
          throw internshipConflictError("only_a_published_posting_closes");
        }

        await db.postingBranch.updateMany({
          data: { closedAt: input.now, closeReason: input.reason },
          where: {
            id: { in: selected.map((branch) => branch.id) },
            closedAt: null,
          },
        });

        const updated =
          input.branchId === undefined
            ? await db.posting.update({
                data: {
                  closedAt: input.now,
                  reviewReason: input.reason,
                  status: "closed",
                },
                select: postingSelect,
                where: { id: record.id },
              })
            : await db.posting.findUniqueOrThrow({
                select: postingSelect,
                where: { id: record.id },
              });

        await scheduleTargets(db, updated, input.now);

        return publicationOutcome(updated, {
          ...publicationAudit(input, "posting.close", record.slug, {
            companyId: record.company.slug,
            branchIds: selected
              .filter((branch) => branch.closedAt === null)
              .map((branch) => String(branch.id)),
          }),
          reason: input.reason,
        });
      }),

    archivePosting: (input) =>
      dbResultCall("could_not_archive_the_posting", async () => {
        const decoded = await lockOwnedPosting(db, input);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const record = decoded.success;

        if (record.status !== "closed") {
          throw internshipConflictError("posting_not_closed");
        }

        const unresolved = await db.application.count({
          where: {
            postingId: record.id,
            status: {
              notIn: ["rejected", "withdrawn", "offer_accepted", "closed"],
            },
          },
        });

        if (unresolved > 0) {
          throw internshipConflictError("posting_has_unresolved_applications");
        }

        const updated = await db.posting.update({
          data: {
            archiveReason: input.reason,
            archivedAt: input.now,
            archivedById: actorBigIntId(input.actorId),
            recordVersion: { increment: 1 },
            status: "archived",
          },
          select: postingSelect,
          where: { id: record.id },
        });

        return publicationOutcome(updated, {
          ...publicationAudit(input, "posting.archive", record.slug, {
            companyId: record.company.slug,
            unresolvedApplications: unresolved,
          }),
          reason: input.reason,
        });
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
          select: discoveryPostingSelect,
          where: {
            archivedAt: null,
            company: { archivedAt: null, status: "verified", vacantAt: null },
            status: "published",
          },
        });

        return Result.all(
          records.map((record) => toDiscoveryPostingRecord(record, input.now))
        );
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
          select: bookmarkRecordSelect,
          where: { studentId },
        });

        return Result.all(
          records.map((record) => toBookmarkRecord(record, input.now))
        );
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

    publishPosting: (input: PostingTargetInput & { now: Date }) =>
      dbResultCall(
        "could_not_publish_the_posting",
        async () => await publishPostingRecord(db, input)
      ),

    reopenPosting: (input) =>
      dbResultCall("could_not_reopen_the_posting", async () => {
        const decoded = await lockOwnedPosting(db, input);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const record = decoded.success;

        const selected = reopeningBranches(record, input);

        const updated = await resumeIntake(db, record, selected, input);

        return publicationOutcome(
          updated,
          publicationAudit(
            input,
            input.keepOpen ? "posting.keep_open" : "posting.reopen",
            record.slug,
            {
              overrideTarget: input.overrideTarget,
              branchIds: selected.map((branch) => String(branch.id)),
            }
          )
        );
      }),

    updatePosting: (input: PostingWriteInput & { postingId: string }) =>
      dbResultCall("could_not_save_the_posting", async () => {
        const decodedCurrent = await lockOwnedPosting(db, input);

        if (Result.isFailure(decodedCurrent)) {
          return Result.fail(decodedCurrent.failure);
        }

        const current = decodedCurrent.success;

        assertLegacyPostingWrite(current, input.input);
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
    recordTarget: (input) =>
      runOnRepository((repo) => repo.recordTarget(input)),
    listDueDeadlineJobs: (now) =>
      runOnRepository((repo) => repo.listDueDeadlineJobs(now)),
    processDeadlineJob: (input) =>
      runOnRepository((repo) => repo.processDeadlineJob(input)),
    listPublicationOptions: (companyId) =>
      runOnRepository((repo) => repo.listPublicationOptions(companyId)),
    savePublicationDraft: (input) =>
      runOnRepository((repo) => repo.savePublicationDraft(input)),
    correctPublishedPosting: (input) =>
      runOnRepository((repo) => repo.correctPublishedPosting(input)),
    duplicatePosting: (input) =>
      runOnRepository((repo) => repo.duplicatePosting(input)),
    deletePostingDraft: (input) =>
      runOnRepository((repo) => repo.deletePostingDraft(input)),
    lockPublication: (input) =>
      runOnRepository((repo) => repo.lockPublication(input)),
    listDuePublications: (now) =>
      runOnRepository((repo) => repo.listDuePublications(now)),
    setPublicationSchedule: (input) =>
      runOnRepository((repo) => repo.setPublicationSchedule(input)),
    archivePosting: (input) =>
      runOnRepository((repo) => repo.archivePosting(input)),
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
