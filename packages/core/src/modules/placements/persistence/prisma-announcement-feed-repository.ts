import type { Database, DatabaseClient } from "@catalyst-v2/db";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import { Schema } from "effect";
import { and, or } from "@prisma/orm-postgres/orm-client";
import type {
  AnnouncementFeedRepository,
  StudentAnnouncementAcknowledgeResult,
  StudentAnnouncementDetail,
  StudentAnnouncementFeed,
} from "@core/modules/placements/application/ports/announcement-feed-repository";
import { availabilityOf } from "@core/modules/placements/domain/announcement-feed-view";
import type {
  AnnouncementAttachmentAccess,
  AnnouncementFeedRecord,
} from "@core/modules/placements/domain/announcement-feed-view";
import { assignedAdviserIdFor } from "@core/shared/announcement-adviser";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import { placementNotFoundError } from "@core/modules/placements/application/placement-errors";

import { asPlacementError } from "./persistence-errors";
import {
  announcementAttachmentRowSchema,
  announcementFeedRecordSchema,
  announcementReceiptRowSchema,
  announcementReceiptWithIdRowSchema,
  enrollmentMatchRowSchema,
} from "./placements-row-schemas";

const announcementQuery = (client: DatabaseClient) =>
  client.orm.public.Announcement
    .select(
      "edited",
      "important",
      "archiveReason",
      "archivedAt",
      "authorId",
      "body",
      "expiresAt",
      "id",
      "programId",
      "publishAt",
      "requiresAcknowledgment",
      "scopeType",
      "sectionId",
      "slug",
      "status",
      "termId",
      "title",
      "yearLevel"
    )
    .orderBy((announcement) => announcement.publishAt.desc())
    .include("announcementFiles", (link) =>
      link
        .orderBy((l) => l.createdAt.asc())
        .include("file", (file) =>
          file.select("originalFilename", "sizeBytes", "slug")
        )
    )
    .include("author", (user) => user.select("name", "role"))
    .include("program", (program) =>
      program.select("abbreviation", "name")
    )
    .include("section", (section) => section.select("generatedName"))
    .include("term", (term) => term.select("code", "name"));

type AnnouncementRecord = ResultType<ReturnType<typeof announcementQuery>>;

type AnnouncementFeedRow = Schema.Schema.Type<
  typeof announcementFeedRecordSchema
>;

const requireRelation = <T>(value: T | null): T => {
  if (value === null) {
    throw asPlacementError(
      placementNotFoundError("announcement"),
      "read_announcements"
    );
  }

  return value;
};

const toFeedRecordRow = (row: AnnouncementRecord) => ({
  ...row,
  announcementFiles: row.announcementFiles.map((link) => ({
    ...link,
    file: requireRelation(link.file),
  })),
  author: requireRelation(row.author),
});

const toAttachmentRow = (
  row: ResultType<ReturnType<typeof attachmentQuery>>
) => ({
  ...row,
  announcementFiles: row.announcementFiles.map((link) => ({
    ...link,
    file: requireRelation(link.file),
  })),
});

interface EnrollmentFacts {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
  yearLevel: number;
}

type PlacementDatabaseReason = Parameters<typeof asPlacementError>[1];

const decode = <A>(
  reason: PlacementDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asPlacementError(cause, reason));

const dbResultCall = <A>(
  reason: PlacementDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asPlacementError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const enrollmentsFor: (
  db: Database,
  studentId: bigint
) => Promise<Result.Result<EnrollmentFacts[], RowDecodeError>> = async (
  db: Database,
  studentId: bigint
) => {
  const rows = await db.orm.public.Enrollment
    .select("programId", "sectionId", "termId", "yearLevel")
    .where({ status: "enrolled", studentId })
    .all();

  return Result.all(
    rows.map((row) => decodeRowResult(enrollmentMatchRowSchema, row))
  );
};

const matchesEnrollment = (
  record: {
    programId: bigint | null;
    scopeType: string;
    sectionId: bigint | null;
    termId: bigint | null;
    yearLevel: number | null;
  },
  enrollment: EnrollmentFacts
) => {
  if (record.scopeType === "system_wide") {
    return true;
  }

  if (record.scopeType === "term") {
    return record.termId === enrollment.termId;
  }

  if (record.scopeType === "section") {
    return (
      record.sectionId !== null && record.sectionId === enrollment.sectionId
    );
  }

  if (record.scopeType === "year_level") {
    return (
      record.programId === enrollment.programId &&
      record.yearLevel === enrollment.yearLevel &&
      (record.termId === null || record.termId === enrollment.termId)
    );
  }

  return (
    record.programId === enrollment.programId &&
    (record.termId === null || record.termId === enrollment.termId)
  );
};

const visibleTo = (
  record: {
    programId: bigint | null;
    scopeType: string;
    sectionId: bigint | null;
    termId: bigint | null;
    yearLevel: number | null;
  },
  enrollments: readonly EnrollmentFacts[]
) => enrollments.some((enrollment) => matchesEnrollment(record, enrollment));

const isoOf = (value: Date | null | undefined) =>
  value === null || value === undefined ? null : value.toISOString();

interface ReceiptRecord {
  acknowledgedAt: Date | null;
  readAt: Date | null;
}

const feedRecordOf: (
  record: AnnouncementFeedRow,
  receiptInput?: ReceiptRecord | null
) => Result.Result<AnnouncementFeedRecord, RowDecodeError> = (
  record: AnnouncementFeedRow,
  receiptInput: ReceiptRecord | null = null
) => {
  const receiptResult: Result.Result<ReceiptRecord | null, RowDecodeError> =
    receiptInput === null
      ? Result.succeed<ReceiptRecord | null>(null)
      : decodeRowResult(announcementReceiptRowSchema, receiptInput);

  return receiptResult.pipe(
    Result.map(
      (receipt) =>
        ({
          acknowledgedAt: isoOf(receipt?.acknowledgedAt),
          archiveReason: record.archiveReason,
          archivedAt: isoOf(record.archivedAt),
          authorId: String(record.authorId),
          authorName: record.author.name,
          authorRole: record.author.role,
          body: record.body,
          expiresAt: isoOf(record.expiresAt),
          files: record.announcementFiles.map((link) => ({
            fileName: link.file.originalFilename,
            fileSlug: link.file.slug,
            sizeBytes: Number(link.file.sizeBytes),
          })),
          programAbbreviation: record.program?.abbreviation ?? null,
          programName: record.program?.name ?? null,
          publishAt: record.publishAt.toISOString(),
          readAt: isoOf(receipt?.readAt),
          requiresAcknowledgment: record.requiresAcknowledgment,
          scopeType: record.scopeType,
          sectionName: record.section?.generatedName ?? null,
          slug: record.slug,
          status: record.status,
          termCode: record.term?.code ?? null,
          termName: record.term?.name ?? null,
          title: [
            record.important ? "Important" : "",
            record.edited ? "Edited" : "",
            record.title,
          ]
            .filter(Boolean)
            .join(" · "),
          yearLevel: record.yearLevel,
        }) satisfies AnnouncementFeedRecord
    )
  );
};

const visibleStatuses = ["published", "archived"] as const;

const visibleAnnouncementQuery = (
  db: DatabaseClient,
  now: Date,
  studentId: bigint
) =>
  announcementQuery(db)
    .where((announcement) =>
      and(
        announcement.publishAt.lte(now),
        announcement.status.in([...visibleStatuses]),
        or(
          announcement.audienceResolved.eq(false),
          announcement.announcementReceipts.some((receipt) =>
            receipt.userId.eq(studentId)
          )
        )
      )
    );

const attachmentQuery = (client: DatabaseClient, fileSlug?: string) =>
  client.orm.public.Announcement
    .select(
      "programId",
      "scopeType",
      "sectionId",
      "termId",
      "yearLevel"
    )
    .include("announcementFiles", (link) =>
      link
        .where((l) =>
          fileSlug === undefined
            ? l.file.some((file) => file.slug.eq(""))
            : l.file.some((file) => file.slug.eq(fileSlug))
        )
        .include("file", (file) =>
          file.select(
            "originalFilename",
            "scanStatus",
            "sizeBytes",
            "slug",
            "storageKey"
          )
        )
    );

interface VisibleStudentRecord {
  enrollments: EnrollmentFacts[];
  record: AnnouncementFeedRow;
  studentId: bigint;
}

const visibleStudentRecord: (
  db: Database,
  input: { now: Date; slug: string; userId: string }
) => Promise<
  Result.Result<VisibleStudentRecord | null, RowDecodeError>
> = async (
  db: Database,
  input: { now: Date; slug: string; userId: string }
) => {
  const studentId = toBigIntId(input.userId);

  if (studentId === null) {
    return Result.succeed<VisibleStudentRecord | null>(null);
  }

  const enrollmentsResult = await enrollmentsFor(db, studentId);

  if (Result.isFailure(enrollmentsResult)) {
    return Result.fail(enrollmentsResult.failure);
  }

  const enrollments = enrollmentsResult.success;

  if (enrollments.length === 0) {
    return Result.succeed<VisibleStudentRecord | null>(null);
  }

  const recordRow = await visibleAnnouncementQuery(db, input.now, studentId)
    .where({ slug: input.slug })
    .first();

  if (recordRow === null) {
    return Result.succeed<VisibleStudentRecord | null>(null);
  }

  const recordResult = decodeRowResult(
    announcementFeedRecordSchema,
    toFeedRecordRow(recordRow)
  );

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (!visibleTo(record, enrollments)) {
    return Result.succeed<VisibleStudentRecord | null>(null);
  }

  return Result.succeed<VisibleStudentRecord>({
    enrollments,
    record,
    studentId,
  });
};

const receiptFor: (
  db: Database,
  announcementId: bigint,
  userId: bigint
) => Promise<Result.Result<ReceiptRecord | null, RowDecodeError>> = async (
  db: Database,
  announcementId: bigint,
  userId: bigint
) => {
  const receipt = await db.orm.public.AnnouncementReceipt
    .select("acknowledgedAt", "readAt")
    .where({ announcementId, userId })
    .first();

  return receipt === null
    ? Result.succeed<ReceiptRecord | null>(null)
    : decodeRowResult(announcementReceiptRowSchema, receipt);
};

const detailOf: (
  db: Database,
  found: VisibleStudentRecord
) => Promise<Result.Result<StudentAnnouncementDetail, RowDecodeError>> = async (
  db: Database,
  found: VisibleStudentRecord
) => {
  const assignedAdviserIdResult = await assignedAdviserIdFor(
    db,
    found.studentId,
    found.enrollments
  );

  const receiptResult = await receiptFor(db, found.record.id, found.studentId);

  return assignedAdviserIdResult.pipe(
    Result.flatMap((assignedAdviserId) =>
      receiptResult.pipe(
        Result.flatMap((receipt) =>
          Result.map(feedRecordOf(found.record, receipt), (record) => ({
            assignedAdviserId,
            record,
          }))
        )
      )
    )
  );
};

const openAttachmentAccess: (
  db: Database,
  input: {
    announcementSlug: string;
    fileSlug: string;
    now: Date;
    userId: string;
  }
) => Promise<
  Result.Result<AnnouncementAttachmentAccess, RowDecodeError>
> = async (
  db: Database,
  input: {
    announcementSlug: string;
    fileSlug: string;
    now: Date;
    userId: string;
  }
) => {
  const studentId = toBigIntId(input.userId);

  if (studentId === null) {
    return Result.succeed<AnnouncementAttachmentAccess>({ kind: "not_found" });
  }

  const enrollmentsResult = await enrollmentsFor(db, studentId);

  if (Result.isFailure(enrollmentsResult)) {
    return Result.fail(enrollmentsResult.failure);
  }

  const enrollments = enrollmentsResult.success;

  if (enrollments.length === 0) {
    return Result.succeed<AnnouncementAttachmentAccess>({ kind: "not_found" });
  }

  const recordRow = await db.orm.public.Announcement
    .select(
      "audienceResolved",
      "programId",
      "publishAt",
      "scopeType",
      "sectionId",
      "slug",
      "status",
      "termId",
      "yearLevel"
    )
    .include("announcementFiles", (link) =>
      link
        .where((l) =>
          l.file.some((file) => file.slug.eq(input.fileSlug))
        )
        .include("file", (file) =>
          file.select(
            "originalFilename",
            "scanStatus",
            "sizeBytes",
            "slug",
            "storageKey"
          )
        )
    )
    .where((announcement) =>
      and(
        announcement.slug.eq(input.announcementSlug),
        announcement.publishAt.lte(input.now),
        announcement.status.in([...visibleStatuses]),
        or(
          announcement.audienceResolved.eq(false),
          announcement.announcementReceipts.some((receipt) =>
            receipt.userId.eq(studentId)
          )
        )
      )
    )
    .first();

  if (recordRow === null) {
    return Result.succeed<AnnouncementAttachmentAccess>({ kind: "not_found" });
  }

  const recordResult = decodeRowResult(
    announcementAttachmentRowSchema,
    toAttachmentRow(recordRow)
  );

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  const record = recordResult.success;

  if (!visibleTo(record, enrollments)) {
    return Result.succeed<AnnouncementAttachmentAccess>({ kind: "not_found" });
  }

  const [link] = record.announcementFiles;

  if (link === undefined) {
    return Result.succeed<AnnouncementAttachmentAccess>({ kind: "not_found" });
  }

  if (link.file.scanStatus === "infected") {
    return Result.succeed<AnnouncementAttachmentAccess>({ kind: "infected" });
  }

  return Result.succeed<AnnouncementAttachmentAccess>({
    fileName: link.file.originalFilename,
    kind: "ready",
    sizeBytes: Number(link.file.sizeBytes),
    storageKey: link.file.storageKey,
  });
};

const listStudentAnnouncementFeedFor: (
  db: Database,
  input: { now: Date; userId: string }
) => Promise<Result.Result<StudentAnnouncementFeed, RowDecodeError>> = async (
  db: Database,
  input: { now: Date; userId: string }
) => {
  const studentId = toBigIntId(input.userId);

  if (studentId === null) {
    return Result.succeed<StudentAnnouncementFeed>({
      assignedAdviserId: null,
      records: [],
    });
  }

  const enrollmentsResult = await enrollmentsFor(db, studentId);

  if (Result.isFailure(enrollmentsResult)) {
    return Result.fail(enrollmentsResult.failure);
  }

  const enrollments = enrollmentsResult.success;

  if (enrollments.length === 0) {
    return Result.succeed<StudentAnnouncementFeed>({
      assignedAdviserId: null,
      records: [],
    });
  }

  const recordRows = await visibleAnnouncementQuery(db, input.now, studentId)
    .all();

  const decodedResult = Result.all(
    recordRows.map((row) =>
      decodeRowResult(announcementFeedRecordSchema, toFeedRecordRow(row))
    )
  );

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const visible = decodedResult.success.filter((record) =>
    visibleTo(record, enrollments)
  );

  const receipts =
    visible.length === 0
      ? []
      : await db.orm.public.AnnouncementReceipt
          .select("acknowledgedAt", "announcementId", "readAt")
          .where((receipt) =>
            and(
              receipt.announcementId.in(visible.map((record) => record.id)),
              receipt.userId.eq(studentId)
            )
          )
          .all();

  const receiptsResult = Result.all(
    receipts.map((receipt) =>
      decodeRowResult(announcementReceiptWithIdRowSchema, receipt)
    )
  );

  if (Result.isFailure(receiptsResult)) {
    return Result.fail(receiptsResult.failure);
  }

  const receiptsById = new Map(
    receiptsResult.success.map((receipt) => [
      String(receipt.announcementId),
      receipt,
    ])
  );

  const assignedAdviserIdResult = await assignedAdviserIdFor(
    db,
    studentId,
    enrollments
  );

  return assignedAdviserIdResult.pipe(
    Result.flatMap((assignedAdviserId) =>
      Result.map(
        Result.all(
          visible.map((record) =>
            feedRecordOf(record, receiptsById.get(String(record.id)) ?? null)
          )
        ),
        (records) => ({ assignedAdviserId, records })
      )
    )
  );
};

const buildPrismaAnnouncementFeedRepository = (db: Database) =>
  ({
    listStudentAnnouncementFeed: (input) =>
      dbResultCall(
        "read_announcements",
        async () => await listStudentAnnouncementFeedFor(db, input)
      ),
    acknowledgeStudentAnnouncement: (input) =>
      dbResultCall("acknowledge_announcement", async () => {
        const foundResult = await visibleStudentRecord(db, input);

        if (Result.isFailure(foundResult)) {
          return Result.fail(foundResult.failure);
        }

        const found = foundResult.success;

        if (found === null) {
          return Result.succeed<StudentAnnouncementAcknowledgeResult>({
            kind: "not_found",
          });
        }

        if (!found.record.requiresAcknowledgment) {
          return Result.succeed<StudentAnnouncementAcknowledgeResult>({
            kind: "not_required",
          });
        }

        const recordResult = feedRecordOf(found.record);

        if (Result.isFailure(recordResult)) {
          return Result.fail(recordResult.failure);
        }

        if (availabilityOf(recordResult.success, input.now) !== "active") {
          return Result.succeed<StudentAnnouncementAcknowledgeResult>({
            kind: "not_active",
          });
        }

        await db.execute(
          db.raw.sql`
            INSERT INTO "announcement_receipts" ("announcement_id", "user_id", "acknowledged_at", "created_at", "updated_at")
            VALUES (${found.record.id}, ${found.studentId}, ${input.now.toISOString()}::timestamptz, ${input.now.toISOString()}::timestamptz, ${input.now.toISOString()}::timestamptz)
            ON CONFLICT ("announcement_id", "user_id")
            DO UPDATE SET
              "acknowledged_at" = COALESCE("announcement_receipts"."acknowledged_at", EXCLUDED."acknowledged_at"),
              "updated_at" = CASE
                WHEN "announcement_receipts"."acknowledged_at" IS NULL THEN CURRENT_TIMESTAMP
                ELSE "announcement_receipts"."updated_at"
              END
          `.affectedCount().build()
        );

        const detailResult = await detailOf(db, found);

        return detailResult.pipe(
          Result.flatMap((detail) =>
            Result.succeed<StudentAnnouncementAcknowledgeResult>({
              ...detail,
              kind: "acknowledged",
            })
          )
        );
      }),
    markStudentAnnouncementRead: (input) =>
      dbResultCall("read_announcement", async () => {
        const foundResult = await visibleStudentRecord(db, input);

        if (Result.isFailure(foundResult)) {
          return Result.fail(foundResult.failure);
        }

        const found = foundResult.success;

        if (found === null) {
          return Result.succeed<StudentAnnouncementDetail | null>(null);
        }

        await db.execute(
          db.raw.sql`
            INSERT INTO "announcement_receipts" ("announcement_id", "user_id", "read_at", "created_at", "updated_at")
            VALUES (${found.record.id}, ${found.studentId}, ${input.now.toISOString()}::timestamptz, ${input.now.toISOString()}::timestamptz, ${input.now.toISOString()}::timestamptz)
            ON CONFLICT ("announcement_id", "user_id")
            DO UPDATE SET
              "read_at" = COALESCE("announcement_receipts"."read_at", EXCLUDED."read_at"),
              "updated_at" = CASE
                WHEN "announcement_receipts"."read_at" IS NULL THEN CURRENT_TIMESTAMP
                ELSE "announcement_receipts"."updated_at"
              END
          `.affectedCount().build()
        );

        return await detailOf(db, found);
      }),
    openStudentAnnouncementAttachment: (input) =>
      dbResultCall(
        "read_announcement_file",
        async () => await openAttachmentAccess(db, input)
      ),
    readStudentAnnouncementDetail: (input) =>
      dbResultCall("read_announcement", async () => {
        const foundResult = await visibleStudentRecord(db, input);

        if (Result.isFailure(foundResult)) {
          return Result.fail(foundResult.failure);
        }

        const found = foundResult.success;

        if (found === null) {
          return Result.succeed<StudentAnnouncementDetail | null>(null);
        }

        return await detailOf(db, found);
      }),
  }) satisfies Parameters<typeof AnnouncementFeedRepository.of>[0];

export const createPrismaAnnouncementFeedRepository = () =>
  repositoryOnActiveDatabase(buildPrismaAnnouncementFeedRepository);
