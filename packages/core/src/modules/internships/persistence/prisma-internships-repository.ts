import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type {
  PlacementStatus as DbPlacementStatus,
  PostingStatus as DbPostingStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  PostingWriteInput,
  PostingsQuery,
} from "@core/modules/internships/application/ports/internships-repository";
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
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { isNumericId, slugify, toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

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

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof AppError) {
    return cause;
  }

  return databaseError(fallback);
};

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

const toRow = (record: PostingRecord) => {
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

const toDetail = (record: PostingRecord) => {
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

const factsOf = (record: PostingRecord) => {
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
    throw validationError("Choose the program for the posting.");
  }

  return program.id;
};

const resolveCompany = async (client: TransactionClient, ref: string) => {
  const company = await client.company.findFirst({
    select: { id: true, slug: true },
    where: { archivedAt: null, ...companyWhere(ref) },
  });

  if (company === null) {
    throw validationError("Choose the company for the posting.");
  }

  return company;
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

  if (
    record === null ||
    (record.company.slug !== companyId &&
      String(record.companyId) !== companyId)
  ) {
    throw notFoundError("Posting not found.");
  }

  return record;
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
    throw validationError("The account is invalid.");
  }

  return id;
};

type PostingReader = Pick<Database, "enrollment" | "posting">;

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

  const enrollment = await client.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: { programId: true },
    where: { status: "enrolled", studentId },
  });

  if (enrollment === null) {
    return [];
  }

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

export const createPrismaInternshipsRepository = (db: Database) => ({
  closePosting: (input: PostingTargetInput & { reason: string }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not close the posting."),
      try: async () =>
        await db.$transaction(async (tx) => {
          const record = await readPosting(
            tx,
            input.postingId,
            input.companyId
          );

          if (!canClosePosting(factsOf(record))) {
            throw conflictError("Only a published posting closes.");
          }

          const updated = await tx.posting.update({
            data: {
              closedAt: new Date(),
              reviewReason: input.reason,
              status: "closed",
            },
            select: postingSelect,
            where: { id: record.id },
          });

          await appendAuditRow(tx, {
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
        }),
    }),

  createPosting: (input: PostingWriteInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not create the posting."),
      try: async () =>
        await db.$transaction(async (tx) => {
          const company = await resolveCompany(tx, input.companyId);
          const programId = await resolveProgramId(tx, input.programId);
          const createdById = actorBigIntId(input.actorId);

          const created = await tx.posting.create({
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

          await appendAuditRow(tx, {
            action: "posting.create",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { programId: input.programId, slots: input.input.slots },
            outcome: "done",
            targetId: created.slug,
            targetType: "posting",
          });

          return toDetail(created);
        }),
    }),

  getPosting: (id: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the posting."),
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
      catch: (cause) => asAppError(cause, "Could not read the posting."),
      try: async () => {
        const record = await db.posting.findFirst({
          select: postingSelect,
          where: { archivedAt: null, ...slugOrIdWhere(id) },
        });

        return record === null ? null : factsOf(record);
      },
    }),

  listProgramOptions: Effect.tryPromise({
    catch: (cause) => asAppError(cause, "Could not read the programs."),
    try: async () => {
      const records = await db.program.findMany({
        orderBy: { abbreviation: "asc" },
        select: { abbreviation: true, name: true, slug: true },
        where: { archivedAt: null },
      });

      return records.map((record) => ({
        code: record.abbreviation,
        id: record.slug,
        name: record.name,
      }));
    },
  }),

  listPostings: (query: PostingsQuery) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the postings."),
      try: async () => await listPostingsWith(db, query),
    }),

  publishPosting: (input: PostingTargetInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not publish the posting."),
      try: async () =>
        await db.$transaction(async (tx) => {
          const current = await readPosting(
            tx,
            input.postingId,
            input.companyId
          );

          if (!canPublishPosting(factsOf(current), new Date())) {
            throw conflictError(
              "The posting is not a draft with a free slot and a future deadline."
            );
          }

          const updated = await tx.posting.update({
            data: {
              publishedAt: new Date(),
              reviewReason: null,
              status: "published",
            },
            select: postingSelect,
            where: { id: current.id },
          });

          await appendAuditRow(tx, {
            action: "posting.publish",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: current.slug,
            targetType: "posting",
          });

          return toDetail(updated);
        }),
    }),

  reopenPosting: (input: PostingTargetInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not reopen the posting."),
      try: async () =>
        await db.$transaction(async (tx) => {
          const current = await readPosting(
            tx,
            input.postingId,
            input.companyId
          );

          if (!canReopenPosting(factsOf(current), new Date())) {
            throw conflictError(
              "A posting reopens before its deadline while the term is active."
            );
          }

          const updated = await tx.posting.update({
            data: { closedAt: null, reviewReason: null, status: "published" },
            select: postingSelect,
            where: { id: current.id },
          });

          await appendAuditRow(tx, {
            action: "posting.reopen",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: current.slug,
            targetType: "posting",
          });

          return toDetail(updated);
        }),
    }),

  updatePosting: (input: PostingWriteInput & { postingId: string }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not save the posting."),
      try: async () =>
        await db.$transaction(async (tx) => {
          const current = await readPosting(
            tx,
            input.postingId,
            input.companyId
          );

          const facts = factsOf(current);

          if (!canEditPosting(facts)) {
            throw conflictError(
              current._count.applications > 0
                ? "Close the posting and open a new one after the first application."
                : "A closed posting does not change."
            );
          }

          if (input.input.slots < facts.filledSlots) {
            throw conflictError(
              "The slots cannot fall below the filled slots."
            );
          }

          const programId = await resolveProgramId(tx, input.programId);

          await tx.postingProgram.deleteMany({
            where: { postingId: current.id },
          });
          await tx.postingProgram.create({
            data: { postingId: current.id, programId },
          });

          const updated = await tx.posting.update({
            data: writeFields(input),
            select: postingSelect,
            where: { id: current.id },
          });

          await appendAuditRow(tx, {
            action: "posting.update",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { slots: input.input.slots },
            outcome: "done",
            targetId: current.slug,
            targetType: "posting",
          });

          return toDetail(updated);
        }),
    }),
});

interface PostingTargetInput {
  actorId: string;
  actorRole: string;
  companyId: string;
  postingId: string;
}
