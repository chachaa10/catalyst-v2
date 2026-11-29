import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { freeKey, slugify } from "../../../shared/keys";
import { appendAuditRow } from "../../audit/audit.public";
import type {
  InternshipsRepositoryShape,
  PostingWriteInput,
  PostingsQuery,
} from "../application/ports/internships-repository";
import type { PostingDetail, PostingRow } from "../domain/posting";
import type {
  PostingFacts,
  PostingStatus,
  WorkMode,
} from "../domain/posting-policy";
import {
  canClosePosting,
  canEditPosting,
  canPublishPosting,
  canReopenPosting,
} from "../domain/posting-policy";

const postingSelect = {
  _count: { select: { applications: true } },
  applicationDeadline: true,
  closeReason: true,
  company: { select: { name: true } },
  companyId: true,
  conditions: true,
  description: true,
  endsAt: true,
  filledSlots: true,
  id: true,
  location: true,
  program: { select: { code: true, ojtStartYear: true } },
  programId: true,
  publishedAt: true,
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
  company: { name: string };
  companyId: string;
  conditions: string | null;
  description: string;
  endsAt: Date;
  filledSlots: number;
  id: string;
  location: string;
  program: { code: string; ojtStartYear: number };
  programId: string;
  publishedAt: Date | null;
  slots: number;
  startsAt: Date;
  status: string;
  term: { code: string; state: string };
  termId: string;
  title: string;
  workMode: string;
}

const toRow = (record: PostingRecord): PostingRow => ({
  applicationCount: record._count.applications,
  applicationDeadline: record.applicationDeadline.toISOString(),
  companyId: record.companyId,
  companyName: record.company.name,
  filledSlots: record.filledSlots,
  id: record.id,
  location: record.location,
  ojtStartYear: record.program.ojtStartYear,
  programCode: record.program.code,
  slots: record.slots,
  status: record.status as PostingStatus,
  title: record.title,
  workMode: record.workMode as WorkMode,
});

const toDetail = (record: PostingRecord): PostingDetail => ({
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
  termState: record.term.state as PostingDetail["termState"],
});

const factsOf = (record: PostingRecord): PostingFacts => ({
  applicationCount: record._count.applications,
  applicationDeadline: record.applicationDeadline,
  companyId: record.companyId,
  filledSlots: record.filledSlots,
  slots: record.slots,
  status: record.status as PostingStatus,
  termState: record.term.state as PostingFacts["termState"],
});

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

/** A thrown AppError keeps its code. Any other cause is a database failure. */
const asAppError = (cause: unknown, fallback: string): AppError =>
  cause instanceof AppError ? cause : databaseError(fallback);

/**
 * The readable key of a new posting. The title gives the words, and a number
 * separates two postings that share a title.
 */
const nextPostingSlug = async (
  client: TransactionClient,
  title: string
): Promise<string> => {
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
): Promise<PostingRecord> => {
  const record = await client.posting.findUnique({
    select: postingSelect,
    where: { id: postingId },
  });
  if (!record || record.companyId !== companyId) {
    throw notFoundError("Posting not found.");
  }
  return record;
};

const toDate = (date: string) => new Date(date);

/** The active term of the program institution. One term is active at a time. */
const activeTermOf = async (
  client: TransactionClient,
  programId: string
): Promise<{ id: string; state: string }> => {
  const program = await client.program.findUnique({
    select: { institutionId: true },
    where: { id: programId },
  });
  if (!program) {
    throw validationError("Choose the program for the posting.");
  }
  const term = await client.term.findFirst({
    orderBy: { startsAt: "desc" },
    select: { id: true, state: true },
    where: { archivedAt: null, institutionId: program.institutionId },
  });
  if (!term) {
    throw validationError("The school holds no term for this posting.");
  }
  return term;
};

const writeFields = (input: PostingWriteInput) => ({
  applicationDeadline: toDate(input.input.applicationDeadline),
  conditions: input.input.conditions?.trim() || null,
  description: input.input.description.trim(),
  endsAt: toDate(input.input.endsAt),
  location: input.input.location.trim(),
  programId: input.programId,
  slots: input.input.slots,
  startsAt: toDate(input.input.startsAt),
  title: input.input.title.trim(),
  workMode: input.input.workMode,
});

export const createPrismaInternshipsRepository = (
  db: Database
): InternshipsRepositoryShape => ({
  closePosting: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not close the posting."),
      try: () =>
        db.$transaction(async (tx) => {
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

  createPosting: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not create the posting."),
      try: () =>
        db.$transaction(async (tx) => {
          const term = await activeTermOf(tx, input.programId);
          if (term.state === "closed") {
            throw conflictError("The term takes no new posting.");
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

  getPosting: (id) =>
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

  getPostingFacts: (id) =>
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

  listProgramOptions: () =>
    Effect.tryPromise({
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
        const { search } = query;
        const where = {
          ...(search.length > 0
            ? { title: { contains: search, mode: "insensitive" as const } }
            : {}),
          ...(query.status ? { status: query.status } : {}),
        };
        if (query.role === "employer") {
          if (!query.companyId) {
            return [];
          }
          const records = await db.posting.findMany({
            orderBy: { applicationDeadline: "asc" },
            select: postingSelect,
            where: { ...where, companyId: query.companyId },
          });
          return records.map(toRow);
        }
        if (query.role === "student") {
          const profile = await db.studentProfile.findUnique({
            select: { programId: true },
            where: { userId: query.userId },
          });
          if (!profile) {
            return [];
          }
          const records = await db.posting.findMany({
            orderBy: { applicationDeadline: "asc" },
            select: postingSelect,
            where: {
              ...where,
              company: { status: { not: "suspended" } },
              programId: profile.programId,
              status: query.status ?? "published",
              term: { state: "active" },
            },
          });
          return records.map(toRow);
        }
        const records = await db.posting.findMany({
          orderBy: { applicationDeadline: "asc" },
          select: postingSelect,
          where,
        });
        return records.map(toRow);
      },
    }),

  publishPosting: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not publish the posting."),
      try: () =>
        db.$transaction(async (tx) => {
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

  reopenPosting: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not reopen the posting."),
      try: () =>
        db.$transaction(async (tx) => {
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

  updatePosting: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not save the posting."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await readPosting(
            tx,
            input.postingId,
            input.companyId
          );
          if (!canEditPosting(factsOf(current))) {
            throw conflictError(
              current._count.applications > 0
                ? "Close the posting and open a new one after the first application."
                : "A closed posting does not change."
            );
          }
          if (input.input.slots < current.filledSlots) {
            throw conflictError(
              "The slots cannot fall below the filled slots."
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
