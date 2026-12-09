import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  PostingWriteInput,
  PostingsQuery,
} from "@core/modules/internships/application/ports/internships-repository";
import type { PostingRow } from "@core/modules/internships/domain/posting";
import type { PostingFacts } from "@core/modules/internships/domain/posting-policy";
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
import { freeKey, slugify } from "@core/shared/keys";
import { Effect } from "effect";

const postingSelect = {
  _count: { select: { applications: true } },
  applicationDeadline: true,
  closeReason: true,
  company: {
    select: {
      address: true,
      contactName: true,
      description: true,
      industry: true,
      moas: {
        orderBy: { startsAt: "desc" },
        select: { endsAt: true, status: true },
        take: 1,
      },
      name: true,
      website: true,
    },
  },
  companyId: true,
  conditions: true,
  description: true,
  endsAt: true,
  filledSlots: true,
  id: true,
  location: true,
  program: {
    select: {
      code: true,
      name: true,
      ojtStartYear: true,
      ojtTargetMinutes: true,
    },
  },
  programId: true,
  publishedAt: true,
  skills: {
    orderBy: { addedAt: "asc" },
    select: { skill: { select: { name: true } } },
  },
  slots: true,
  startsAt: true,
  status: true,
  term: { select: { code: true, state: true } },
  termId: true,
  title: true,
  workMode: true,
} as const;

interface PostingRecord {
  _count: { applications: number };
  applicationDeadline: Date;
  closeReason: string | null;
  company: {
    address: string;
    contactName: string;
    description: string | null;
    industry: string;
    moas: { endsAt: Date; status: string }[];
    name: string;
    website: string | null;
  };
  companyId: string;
  conditions: string | null;
  description: string;
  endsAt: Date;
  filledSlots: number;
  id: string;
  location: string;
  program: {
    code: string;
    name: string;
    ojtStartYear: number;
    ojtTargetMinutes: number | null;
  };
  skills: { skill: { name: string } }[];
  programId: string;
  publishedAt: Date | null;
  slots: number;
  startsAt: Date;
  status: PostingRow["status"];
  term: { code: string; state: PostingFacts["termState"] };
  termId: string;
  title: string;
  workMode: PostingRow["workMode"];
}

const trimmedOrNull = (value: string | null | undefined) => {
  if (value === null || value === undefined) {
    return null;
  }

  const text = value.trim();

  return text.length > 0 ? text : null;
};

const toRow = (record: PostingRecord) => ({
  applicationCount: record._count.applications,
  applicationDeadline: record.applicationDeadline.toISOString(),
  companyAddress: record.company.address,
  companyContactName: record.company.contactName,
  companyDescription: record.company.description,
  companyId: record.companyId,
  companyIndustry: record.company.industry,
  companyName: record.company.name,
  companyWebsite: record.company.website,
  conditions: record.conditions,
  description: record.description,
  endsAt: record.endsAt.toISOString(),
  filledSlots: record.filledSlots,
  id: record.id,
  location: record.location,
  moaEndsAt: record.company.moas[0]?.endsAt.toISOString() ?? null,
  moaStatus: record.company.moas[0]?.status ?? null,
  ojtStartYear: record.program.ojtStartYear,
  ojtTargetMinutes: record.program.ojtTargetMinutes,
  programCode: record.program.code,
  programName: record.program.name,
  skills: record.skills.map((row) => row.skill.name),
  startsAt: record.startsAt.toISOString(),
  termCode: record.term.code,
  termState: record.term.state,
  slots: record.slots,
  status: record.status,
  title: record.title,
  workMode: record.workMode,
});

const toDetail = (record: PostingRecord) => ({
  ...toRow(record),
  closeReason: record.closeReason,
  conditions: record.conditions,
  description: record.description,
  endsAt: record.endsAt.toISOString(),
  location: record.location,
  programId: record.programId,
  publishedAt: record.publishedAt?.toISOString() ?? null,
  startsAt: record.startsAt.toISOString(),
  termCode: record.term.code,
  termId: record.termId,
  termState: record.term.state,
});

const factsOf = (record: PostingRecord) => ({
  applicationCount: record._count.applications,
  applicationDeadline: record.applicationDeadline,
  companyId: record.companyId,
  filledSlots: record.filledSlots,
  slots: record.slots,
  status: record.status,
  termState: record.term.state,
});

interface PostingFilter {
  OR?: (
    | { title: { contains: string; mode: "insensitive" } }
    | { location: { contains: string; mode: "insensitive" } }
    | { company: { name: { contains: string; mode: "insensitive" } } }
  )[];
  status?: PostingFacts["status"];
}

type PostingReader = Pick<Database, "posting" | "studentProfile">;

const findEmployerPostings = async (
  client: PostingReader,
  companyId: string | null | undefined,
  filter: PostingFilter
) => {
  if (companyId === undefined || companyId === null || companyId.length === 0) {
    return [];
  }

  const records = await client.posting.findMany({
    orderBy: { applicationDeadline: "asc" },
    select: postingSelect,
    where: { ...filter, companyId },
  });

  return records.map(toRow);
};

const findStudentPostings = async (
  client: PostingReader,
  query: PostingsQuery,
  filter: PostingFilter
) => {
  const profile = await client.studentProfile.findUnique({
    select: { programId: true },
    where: { userId: query.userId },
  });

  if (!profile) {
    return [];
  }

  const where: Prisma.PostingWhereInput = {
    ...filter,
    company: { status: { not: "suspended" } },
    status: query.status ?? "published",
    term: { state: "active" },
  };

  if (query.scope !== "all") {
    where.programId = profile.programId;
  }

  const records = await client.posting.findMany({
    orderBy: { applicationDeadline: "asc" },
    select: postingSelect,
    where,
  });

  return records.map(toRow);
};

const findAllPostings = async (
  client: PostingReader,
  filter: PostingFilter
) => {
  const records = await client.posting.findMany({
    orderBy: { applicationDeadline: "asc" },
    select: postingSelect,
    where: filter,
  });

  return records.map(toRow);
};

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

class RepositoryFailureError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.appError = appError;
    this.name = "RepositoryFailureError";
  }
}

interface PostingTargetInput {
  actorId: string;
  actorRole: string;
  companyId: string;
  postingId: string;
}

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof AppError) {
    return cause;
  }

  if (cause instanceof RepositoryFailureError) {
    return cause.appError;
  }

  return databaseError(fallback);
};

const nextPostingSlug = async (client: TransactionClient, title: string) => {
  const base = slugify(title);

  const rows = await client.posting.findMany({
    select: { slug: true },
    where: { slug: { startsWith: base } },
  });

  return freeKey(
    base,
    rows.map((row) => row.slug)
  );
};

const readPosting = async (
  client: TransactionClient,
  postingId: string,
  companyId: string
) => {
  const record = await client.posting.findUnique({
    select: postingSelect,
    where: { id: postingId },
  });

  if (!record || record.companyId !== companyId) {
    throw new RepositoryFailureError(notFoundError("Posting not found."));
  }

  return record;
};

const toDate = (date: string) => new Date(date);

const activeTermOf = async (client: TransactionClient, programId: string) => {
  const program = await client.program.findUnique({
    select: { institutionId: true },
    where: { id: programId },
  });

  if (!program) {
    throw new RepositoryFailureError(
      validationError("Choose the program for the posting.")
    );
  }

  const term = await client.term.findFirst({
    orderBy: { startsAt: "desc" },
    select: { id: true, state: true },
    where: { archivedAt: null, institutionId: program.institutionId },
  });

  if (!term) {
    throw new RepositoryFailureError(
      validationError("The school holds no term for this posting.")
    );
  }

  return term;
};

const writeFields = (input: PostingWriteInput) => ({
  applicationDeadline: toDate(input.input.applicationDeadline),
  conditions: trimmedOrNull(input.input.conditions),
  description: input.input.description.trim(),
  endsAt: toDate(input.input.endsAt),
  location: input.input.location.trim(),
  programId: input.programId,
  slots: input.input.slots,
  startsAt: toDate(input.input.startsAt),
  title: input.input.title.trim(),
  workMode: input.input.workMode,
});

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
            throw new RepositoryFailureError(
              conflictError("Only a published posting closes.")
            );
          }

          const updated = await tx.posting.update({
            data: {
              closeReason: input.reason,
              closedAt: new Date(),
              status: "closed",
            },
            select: postingSelect,
            where: { id: input.postingId },
          });

          await appendAuditRow(tx, {
            action: "posting.close",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { companyId: record.companyId },
            outcome: "done",
            reason: input.reason,
            targetId: record.id,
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
          const term = await activeTermOf(tx, input.programId);

          if (term.state === "closed") {
            throw new RepositoryFailureError(
              conflictError("The term takes no new posting.")
            );
          }

          const created = await tx.posting.create({
            data: {
              ...writeFields(input),
              companyId: input.companyId,
              createdById: input.actorId,
              slug: await nextPostingSlug(tx, input.input.title),
              status: "draft",
              termId: term.id,
            },
            select: postingSelect,
          });

          await appendAuditRow(tx, {
            action: "posting.create",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { programId: input.programId, slots: input.input.slots },
            outcome: "done",
            targetId: created.id,
            targetType: "posting",
          });

          return toDetail(created);
        }),
    }),

  getPosting: (id: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the posting."),
      try: async () => {
        const record = await db.posting.findUnique({
          select: postingSelect,
          where: { id },
        });

        return record ? toDetail(record) : null;
      },
    }),

  getPostingFacts: (id: string) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the posting."),
      try: async () => {
        const record = await db.posting.findUnique({
          select: postingSelect,
          where: { id },
        });

        return record ? factsOf(record) : null;
      },
    }),

  listProgramOptions: Effect.tryPromise({
    catch: (cause) => asAppError(cause, "Could not read the programs."),
    try: async () => {
      const records = await db.program.findMany({
        orderBy: { code: "asc" },
        select: { code: true, id: true, name: true },
      });

      return records;
    },
  }),

  listPostings: (query: PostingsQuery) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the postings."),
      try: async () => {
        const filter: PostingFilter = {};

        if (query.status !== undefined) {
          filter.status = query.status;
        }

        if (query.search.length > 0) {
          const contains = {
            contains: query.search,
            mode: "insensitive",
          } as const;

          filter.OR = [
            { title: contains },
            { location: contains },
            { company: { name: contains } },
          ];
        }

        if (query.role === "employer") {
          return await findEmployerPostings(db, query.companyId, filter);
        }

        if (query.role === "student") {
          return await findStudentPostings(db, query, filter);
        }

        return await findAllPostings(db, filter);
      },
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
            throw new RepositoryFailureError(
              conflictError(
                "The posting is not a draft with a free slot and a future deadline."
              )
            );
          }

          const updated = await tx.posting.update({
            data: { publishedAt: new Date(), status: "published" },
            select: postingSelect,
            where: { id: input.postingId },
          });

          await appendAuditRow(tx, {
            action: "posting.publish",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: current.id,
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
            throw new RepositoryFailureError(
              conflictError(
                "A posting reopens before its deadline while the term is active."
              )
            );
          }

          const updated = await tx.posting.update({
            data: { closeReason: null, closedAt: null, status: "published" },
            select: postingSelect,
            where: { id: input.postingId },
          });

          await appendAuditRow(tx, {
            action: "posting.reopen",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            targetId: current.id,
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

          if (!canEditPosting(factsOf(current))) {
            throw new RepositoryFailureError(
              conflictError(
                current._count.applications > 0
                  ? "Close the posting and open a new one after the first application."
                  : "A closed posting does not change."
              )
            );
          }

          if (input.input.slots < current.filledSlots) {
            throw new RepositoryFailureError(
              conflictError("The slots cannot fall below the filled slots.")
            );
          }

          const updated = await tx.posting.update({
            data: writeFields(input),
            select: postingSelect,
            where: { id: input.postingId },
          });

          await appendAuditRow(tx, {
            action: "posting.update",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { slots: input.input.slots },
            outcome: "done",
            targetId: current.id,
            targetType: "posting",
          });

          return toDetail(updated);
        }),
    }),
});
