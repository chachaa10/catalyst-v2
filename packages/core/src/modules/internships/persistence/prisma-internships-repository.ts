import { createHash, randomUUID } from "node:crypto";

import type {
  PlacementStatus as DbPlacementStatus,
  PostingStatus as DbPostingStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  internshipConflictError,
  internshipDatabaseError,
  internshipNotFoundError,
  internshipValidationError,
  isInternshipError,
} from "@core/modules/internships/application/internship-errors";
import type { InternshipDatabaseReason } from "@core/modules/internships/application/internship-errors";
import type {
  InternshipsRepositoryContract,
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
} from "@core/modules/internships/domain/posting-policy";
import {
  canClosePosting,
  canEditPosting,
  canPublishPosting,
  canReopenPosting,
} from "@core/modules/internships/domain/posting-policy";
import { isNumericId, slugify, toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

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
  workArrangement: true,
} as const satisfies Prisma.PostingSelect;

type PostingRecord = Prisma.PostingGetPayload<{ select: typeof postingSelect }>;

type TransactionClient = DatabaseClient;

const asInternshipError = (cause: unknown, reason: InternshipDatabaseReason) =>
  isInternshipError(cause) ? cause : internshipDatabaseError(reason, cause);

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

const startDateOf = (record: PostingRecord) =>
  record.expectedStartDate ?? record.deadline;

const contactNameOf = (record: PostingRecord) =>
  record.company.companyRepresentatives[0]?.fullName ?? "";

const programOf = (record: PostingRecord) => record.postingPrograms[0]?.program;

const toRow = (recordInput: PostingRecord) => {
  const record = decodeRow(postingRecordSchema, recordInput);
  const program = programOf(record);
  const startsAt = startDateOf(record);

  const row: PostingRow = {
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
    title: record.positionTitle,
    workMode: record.workArrangement,
  };

  return row;
};

const toDetail = (recordInput: PostingRecord) => {
  const record = decodeRow(postingRecordSchema, recordInput);
  const program = programOf(record);

  const detail: PostingDetail = {
    ...toRow(record),
    closeReason: record.reviewReason,
    programId: program?.slug ?? "",
    publishedAt: record.publishedAt?.toISOString() ?? null,
    termId: "",
  };

  return detail;
};

const factsOf = (recordInput: PostingRecord) => {
  const record = decodeRow(postingRecordSchema, recordInput);

  const facts: PostingFacts = {
    applicationCount: record._count.applications,
    applicationDeadline: record.deadline,
    companyId: record.company.slug,
    filledSlots: record._count.placements,
    slots: record.availableSlots,
    status: postingStatusToDomain(record.status),
    termState: "active",
  };

  return facts;
};

const resolveProgramId = async (client: TransactionClient, ref: string) => {
  const program = await client.program.findFirst({
    select: { id: true },
    where: { archivedAt: null, ...programWhere(ref) },
  });

  if (program === null) {
    throw internshipValidationError("choose_the_program_for_the_posting");
  }

  return decodeRow(idRowSchema, program).id;
};

const resolveCompany = async (client: TransactionClient, ref: string) => {
  const company = await client.company.findFirst({
    select: { id: true, slug: true },
    where: { archivedAt: null, ...companyWhere(ref) },
  });

  if (company === null) {
    throw internshipValidationError("choose_the_company_for_the_posting");
  }

  return decodeRow(companyRefRowSchema, company);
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

  const decoded = decodeRow(postingRecordSchema, record);

  if (
    decoded.company.slug !== companyId &&
    String(decoded.companyId) !== companyId
  ) {
    throw internshipNotFoundError("posting_not_found");
  }

  return decoded;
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
    return [];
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

  return records.map(toRow);
};

const findStudentPostings = async (
  client: PostingReader,
  query: PostingsQuery,
  where: Prisma.PostingWhereInput
) => {
  const studentId = toBigIntId(query.userId);

  if (studentId === null) {
    return [];
  }

  const enrollmentRow = await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: { programId: true },
    where: { status: "enrolled", studentId },
  });

  if (enrollmentRow === null) {
    return [];
  }

  const enrollment = decodeRow(programIdRowSchema, enrollmentRow);

  const studentWhere: Prisma.PostingWhereInput = {
    ...where,
    company: { archivedAt: null, status: { not: "suspended" } },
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

  return records.map(toRow);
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

  return records.map(toRow);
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

  let rows: PostingRow[];

  if (query.role === "employer") {
    rows = await findEmployerPostings(client, query.companyId, where);
  } else if (query.role === "student") {
    rows = await findStudentPostings(client, query, where);
  } else {
    rows = await findAllPostings(client, where);
  }

  return rows;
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

const toDiscoveryPostingRecord = (recordInput: DiscoveryPostingPayload) => {
  const record = decodeRow(discoveryPostingPayloadSchema, recordInput);

  return {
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
  } satisfies DiscoveryPostingRecord;
};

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

const toPublicCompany = (recordInput: PublicCompanyPayload) => {
  const record = decodeRow(publicCompanyPayloadSchema, recordInput);

  return {
    address: record.address,
    description: record.description,
    industry: record.industry,
    name: record.registeredName,
    slug: record.slug,
    verified: true,
    website: record.website,
  } satisfies CompanyPublicInfo;
};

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
    return emptyDiscoveryProfile;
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

  const activeEnrollment =
    activeEnrollmentRow === null
      ? null
      : decodeRow(enrollmentDiscoveryRowSchema, activeEnrollmentRow);

  const latestEnrollmentRow =
    activeEnrollmentRow ??
    (await db.enrollment.findFirst({
      orderBy: { enrolledAt: "desc" },
      select: enrollmentDiscoverySelect,
      where: { studentId },
    }));

  const latestEnrollment =
    latestEnrollmentRow === null
      ? null
      : decodeRow(enrollmentDiscoveryRowSchema, latestEnrollmentRow);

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

  const skillRows = skillRowInputs.map((row) =>
    decodeRow(studentSkillRowSchema, row)
  );

  const profile =
    profileRow === null
      ? null
      : decodeRow(discoveryStudentProfileRowSchema, profileRow);

  const placement =
    placementRow === null ? null : decodeRow(idRowSchema, placementRow);

  const applicationRows = applicationRowInputs.map((row) =>
    decodeRow(discoveryApplicationRowSchema, row)
  );

  const bookmarkRows = bookmarkRowInputs.map((row) =>
    decodeRow(discoveryBookmarkRowSchema, row)
  );

  const skills = skillRows
    .map((row) => row.skill)
    .toSorted((left, right) => left.name.localeCompare(right.name));

  return {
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
  };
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

const toBookmarkRecord = (recordInput: BookmarkPayload) => {
  const record = decodeRow(bookmarkPayloadSchema, recordInput);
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
};

const savedSearchKeyOf = (id: bigint) =>
  createHash("sha256").update(`saved-search:${id}`).digest("hex").slice(0, 24);

const toSavedSearchRecord = (recordInput: {
  createdAt: Date;
  filters: unknown;
  id: bigint;
  name: string | null;
  updatedAt: Date;
}) => {
  const record = decodeRow(savedSearchRowSchema, recordInput);

  return {
    createdAt: record.createdAt.toISOString(),
    filters: record.filters,
    key: savedSearchKeyOf(record.id),
    name: record.name ?? "Untitled search",
    updatedAt: record.updatedAt.toISOString(),
  } satisfies SavedSearchRecord;
};

const createInternshipsRepositoryFor = (db: DatabaseClient) =>
  ({
    closePosting: (input: PostingTargetInput & { reason: string }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_close_the_posting"),
        try: async () =>
          await (async () => {
            const record = await readPosting(
              db,
              input.postingId,
              input.companyId
            );

            if (!canClosePosting(factsOf(record))) {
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

            await appendAuditRow(db, {
              action: "posting.close",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { companyId: record.company.slug },
              outcome: "done",
              reason: input.reason,
              targetId: record.slug,
              targetType: "posting",
            });

            return toDetail(updated);
          })(),
      }),

    createPosting: (input: PostingWriteInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_create_the_posting"),
        try: async () =>
          await (async () => {
            const company = await resolveCompany(db, input.companyId);
            const programId = await resolveProgramId(db, input.programId);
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

            await appendAuditRow(db, {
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
            });

            return toDetail(created);
          })(),
      }),

    getPosting: (id: string) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_the_posting"),
        try: async () => {
          const record = await db.posting.findFirst({
            select: postingSelect,
            where: { archivedAt: null, ...slugOrIdWhere(id) },
          });

          return record === null ? null : toDetail(record);
        },
      }),

    getPostingFacts: (id: string) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_the_posting"),
        try: async () => {
          const record = await db.posting.findFirst({
            select: postingSelect,
            where: { archivedAt: null, ...slugOrIdWhere(id) },
          });

          return record === null ? null : factsOf(record);
        },
      }),

    listProgramOptions: Effect.tryPromise({
      catch: (cause) => asInternshipError(cause, "could_not_read_the_programs"),
      try: async () => {
        const rows = await db.program.findMany({
          orderBy: { abbreviation: "asc" },
          select: { abbreviation: true, name: true, slug: true },
          where: { archivedAt: null },
        });

        const records = rows.map((row) =>
          decodeRow(programOptionRowSchema, row)
        );

        return records.map((record) => ({
          code: record.abbreviation,
          id: record.slug,
          name: record.name,
        }));
      },
    }),

    listPostings: (query: PostingsQuery) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_the_postings"),
        try: async () => await listPostingsWith(db, query),
      }),

    readDiscoveryProfile: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_your_profile_details"),
        try: async () => await readDiscoveryProfileFromDb(db, input),
      }),

    listDiscoveryPostings: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_the_internship_postings"),
        try: async () => {
          const records = await db.posting.findMany({
            orderBy: [{ deadline: "asc" }, { slug: "asc" }],
            select: discoveryPostingSelect(input.now),
            where: {
              archivedAt: null,
              availableSlots: { gt: 0 },
              company: { archivedAt: null, status: "verified" },
              status: "published",
            },
          });

          return records.map(toDiscoveryPostingRecord);
        },
      }),

    listDiscoveryPrograms: Effect.tryPromise({
      catch: (cause) => asInternshipError(cause, "could_not_read_the_programs"),
      try: async () => {
        const rows = await db.program.findMany({
          orderBy: { abbreviation: "asc" },
          select: { abbreviation: true, name: true, slug: true },
          where: { archivedAt: null, status: "active" },
        });

        const records = rows.map((row) =>
          decodeRow(programOptionRowSchema, row)
        );

        return records.map((record) => ({
          label: `${record.abbreviation} — ${record.name}`,
          slug: record.slug,
        }));
      },
    }),

    listPublicCompanies: Effect.tryPromise({
      catch: (cause) =>
        asInternshipError(cause, "could_not_read_the_companies"),
      try: async () => {
        const records = await db.company.findMany({
          orderBy: { registeredName: "asc" },
          select: publicCompanySelect,
          where: { archivedAt: null, status: "verified" },
        });

        return records.map(toPublicCompany);
      },
    }),

    getPublicCompany: (companyId) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_the_company"),
        try: async () => {
          const record = await db.company.findFirst({
            select: publicCompanySelect,
            where: { archivedAt: null, slug: companyId, status: "verified" },
          });

          return record === null ? null : toPublicCompany(record);
        },
      }),

    listBookmarkRecords: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_your_saved_bookmarks"),
        try: async () => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return [];
          }

          const records = await db.studentBookmark.findMany({
            orderBy: { createdAt: "desc" },
            select: bookmarkRecordSelect(input.now),
            where: { studentId },
          });

          return records.map(toBookmarkRecord);
        },
      }),

    addBookmark: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_save_the_bookmark"),
        try: async () => {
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

          const posting = decodeRow(idRowSchema, postingRow);

          await db.studentBookmark.upsert({
            create: { postingId: posting.id, studentId },
            update: {},
            where: {
              studentId_postingId: { postingId: posting.id, studentId },
            },
          });
        },
      }),

    removeBookmark: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_remove_the_bookmark"),
        try: async () => {
          const studentId = toBigIntId(input.studentId);

          if (studentId === null) {
            return false;
          }

          const result = await db.studentBookmark.deleteMany({
            where: { posting: { slug: input.postingId }, studentId },
          });

          return result.count > 0;
        },
      }),

    listSavedSearches: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_read_your_saved_searches"),
        try: async () => {
          const studentId = toBigIntId(input.studentId);

          if (studentId === null) {
            return [];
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

          return records.map(toSavedSearchRecord);
        },
      }),

    createSavedSearch: (input) =>
      Effect.tryPromise({
        catch: (cause) => asInternshipError(cause, "could_not_save_the_search"),
        try: async () => {
          const studentId = toBigIntId(input.studentId);

          if (studentId === null) {
            throw internshipValidationError("sign_in_to_save_searches");
          }

          const record = await db.studentSavedSearch.create({
            data: {
              filters: decodeRow(jsonObjectSchema, input.filters),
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
        },
      }),

    updateSavedSearch: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_update_the_search"),
        try: async () => {
          const studentId = toBigIntId(input.studentId);

          if (studentId === null) {
            throw internshipValidationError("sign_in_to_update_searches");
          }

          const rows = await db.studentSavedSearch.findMany({
            select: { id: true },
            where: { studentId },
          });

          const records = rows.map((row) => decodeRow(idRowSchema, row));

          const match = records.find(
            (record) => savedSearchKeyOf(record.id) === input.key
          );

          if (match === undefined) {
            throw internshipNotFoundError("saved_search_not_found");
          }

          const record = await db.studentSavedSearch.update({
            data: {
              filters: decodeRow(jsonObjectSchema, input.filters),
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
        },
      }),

    deleteSavedSearch: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_delete_the_search"),
        try: async () => {
          const studentId = toBigIntId(input.studentId);

          if (studentId === null) {
            return false;
          }

          const rows = await db.studentSavedSearch.findMany({
            select: { id: true },
            where: { studentId },
          });

          const records = rows.map((row) => decodeRow(idRowSchema, row));

          const match = records.find(
            (record) => savedSearchKeyOf(record.id) === input.key
          );

          if (match === undefined) {
            return false;
          }

          await db.studentSavedSearch.delete({ where: { id: match.id } });

          return true;
        },
      }),

    publishPosting: (input: PostingTargetInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_publish_the_posting"),
        try: async () =>
          await (async () => {
            const current = await readPosting(
              db,
              input.postingId,
              input.companyId
            );

            if (!canPublishPosting(factsOf(current), new Date())) {
              throw internshipConflictError(
                "the_posting_is_not_a_draft_with_a_free_slot_and_a_future_deadline"
              );
            }

            const updated = await db.posting.update({
              data: {
                publishedAt: new Date(),
                reviewReason: null,
                status: "published",
              },
              select: postingSelect,
              where: { id: current.id },
            });

            await appendAuditRow(db, {
              action: "posting.publish",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              targetId: current.slug,
              targetType: "posting",
            });

            return toDetail(updated);
          })(),
      }),

    reopenPosting: (input: PostingTargetInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_reopen_the_posting"),
        try: async () =>
          await (async () => {
            const current = await readPosting(
              db,
              input.postingId,
              input.companyId
            );

            if (!canReopenPosting(factsOf(current), new Date())) {
              throw internshipConflictError(
                "a_posting_reopens_before_its_deadline_while_the_term_is_active"
              );
            }

            const updated = await db.posting.update({
              data: { closedAt: null, reviewReason: null, status: "published" },
              select: postingSelect,
              where: { id: current.id },
            });

            await appendAuditRow(db, {
              action: "posting.reopen",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              targetId: current.slug,
              targetType: "posting",
            });

            return toDetail(updated);
          })(),
      }),

    updatePosting: (input: PostingWriteInput & { postingId: string }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asInternshipError(cause, "could_not_save_the_posting"),
        try: async () =>
          await (async () => {
            const current = await readPosting(
              db,
              input.postingId,
              input.companyId
            );

            const facts = factsOf(current);

            if (!canEditPosting(facts)) {
              throw internshipConflictError(
                current._count.applications > 0
                  ? "close_the_posting_and_open_a_new_one_after_the_first_application"
                  : "a_closed_posting_does_not_change"
              );
            }

            if (input.input.slots < facts.filledSlots) {
              throw internshipConflictError(
                "the_slots_cannot_fall_below_the_filled_slots"
              );
            }

            const programId = await resolveProgramId(db, input.programId);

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

            await appendAuditRow(db, {
              action: "posting.update",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { slots: input.input.slots },
              outcome: "done",
              targetId: current.slug,
              targetType: "posting",
            });

            return toDetail(updated);
          })(),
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
