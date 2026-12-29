import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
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
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  announcementAttachmentRowSchema,
  announcementFeedRecordSchema,
  announcementReceiptRowSchema,
  announcementReceiptWithIdRowSchema,
  assignmentScopeRowSchema,
  enrollmentMatchRowSchema,
  placementAdviserIdRowSchema,
} from "./placements-row-schemas";

const announcementSelect = {
  edited: true,
  important: true,
  announcementFiles: {
    orderBy: { createdAt: "asc" as const },
    select: {
      file: {
        select: {
          originalFilename: true,
          sizeBytes: true,
          slug: true,
        },
      },
    },
  },
  archiveReason: true,
  archivedAt: true,
  authorId: true,
  author: { select: { name: true, role: true } },
  body: true,
  expiresAt: true,
  id: true,
  program: { select: { abbreviation: true, name: true } },
  programId: true,
  publishAt: true,
  requiresAcknowledgment: true,
  scopeType: true,
  section: { select: { generatedName: true } },
  sectionId: true,
  slug: true,
  status: true,
  term: { select: { code: true, name: true } },
  termId: true,
  title: true,
  yearLevel: true,
} as const;

type AnnouncementRecord = Prisma.AnnouncementGetPayload<{
  select: typeof announcementSelect;
}>;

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
  const rows = await db.enrollment.findMany({
    select: {
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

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
  recordInput: AnnouncementRecord,
  receiptInput?: ReceiptRecord | null
) => Result.Result<AnnouncementFeedRecord, RowDecodeError> = (
  recordInput: AnnouncementRecord,
  receiptInput: ReceiptRecord | null = null
) =>
  Result.flatMap(
    decodeRowResult(announcementFeedRecordSchema, recordInput),
    (record) => {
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
    }
  );

const visibleStatuses = ["published", "archived"] as const;

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const terminalStatuses = ["completed", "cancelled", "terminated"] as const;

const assignedAdviserIdFor: (
  db: Database,
  studentId: bigint,
  enrollments: readonly EnrollmentFacts[]
) => Promise<Result.Result<string | null, RowDecodeError>> = async (
  db: Database,
  studentId: bigint,
  enrollments: readonly EnrollmentFacts[]
) => {
  const ongoingPlacementRow = await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: { adviserId: true },
    where: { status: { in: [...ongoingStatuses] }, studentId },
  });

  const currentPlacementRow =
    ongoingPlacementRow ??
    (await db.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: { adviserId: true },
      where: { status: { in: [...terminalStatuses] }, studentId },
    }));

  const currentPlacementResult =
    currentPlacementRow === null
      ? Result.succeed<{ adviserId: bigint | null } | null>(null)
      : decodeRowResult(placementAdviserIdRowSchema, currentPlacementRow);

  if (Result.isFailure(currentPlacementResult)) {
    return Result.fail(currentPlacementResult.failure);
  }

  const currentPlacement = currentPlacementResult.success;
  const placementAdviserId = currentPlacement?.adviserId ?? null;

  if (placementAdviserId !== null) {
    return Result.succeed<string | null>(String(placementAdviserId));
  }

  if (enrollments.length === 0) {
    return Result.succeed<string | null>(null);
  }

  const termIds = [
    ...new Set(enrollments.map((enrollment) => enrollment.termId)),
  ];

  const assignmentRows = await db.adviserAssignment.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      adviserId: true,
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "active", termId: { in: termIds } },
  });

  return Result.map(
    Result.all(
      assignmentRows.map((row) =>
        decodeRowResult(assignmentScopeRowSchema, row)
      )
    ),
    (assignments) => {
      const matching = assignments.find((assignment) =>
        enrollments.some((enrollment) => {
          if (assignment.termId !== enrollment.termId) {
            return false;
          }

          if (assignment.sectionId !== null) {
            return assignment.sectionId === enrollment.sectionId;
          }

          return (
            (assignment.programId === null ||
              assignment.programId === enrollment.programId) &&
            (assignment.yearLevel === null ||
              assignment.yearLevel === enrollment.yearLevel)
          );
        })
      );

      return matching === undefined ? null : String(matching.adviserId);
    }
  );
};

const visibleAnnouncementWhere = (now: Date, studentId: bigint) => ({
  OR: [
    { audienceResolved: false },
    { announcementReceipts: { some: { userId: studentId } } },
  ],
  publishAt: { lte: now },
  status: { in: [...visibleStatuses] },
});

const attachmentSelect = {
  announcementFiles: {
    select: {
      file: {
        select: {
          originalFilename: true,
          scanStatus: true,
          sizeBytes: true,
          slug: true,
          storageKey: true,
        },
      },
    },
    where: { file: { slug: "" } },
  },
  programId: true,
  scopeType: true,
  sectionId: true,
  termId: true,
  yearLevel: true,
} as const;

interface VisibleStudentRecord {
  enrollments: EnrollmentFacts[];
  record: AnnouncementRecord;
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

  const recordRow = await db.announcement.findFirst({
    select: announcementSelect,
    where: {
      ...visibleAnnouncementWhere(input.now, studentId),
      slug: input.slug,
    },
  });

  if (recordRow === null) {
    return Result.succeed<VisibleStudentRecord | null>(null);
  }

  const recordResult = decodeRowResult(announcementFeedRecordSchema, recordRow);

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
  const receipt = await db.announcementReceipt.findUnique({
    select: { acknowledgedAt: true, readAt: true },
    where: {
      announcementId_userId: { announcementId, userId },
    },
  });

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

  const recordRow = await db.announcement.findFirst({
    select: {
      ...attachmentSelect,
      announcementFiles: {
        select: {
          file: {
            select: {
              originalFilename: true,
              scanStatus: true,
              sizeBytes: true,
              slug: true,
              storageKey: true,
            },
          },
        },
        where: { file: { slug: input.fileSlug } },
      },
    },
    where: {
      ...visibleAnnouncementWhere(input.now, studentId),
      slug: input.announcementSlug,
    },
  });

  if (recordRow === null) {
    return Result.succeed<AnnouncementAttachmentAccess>({ kind: "not_found" });
  }

  const recordResult = decodeRowResult(
    announcementAttachmentRowSchema,
    recordRow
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

  const recordRows = await db.announcement.findMany({
    orderBy: { publishAt: "desc" },
    select: announcementSelect,
    where: visibleAnnouncementWhere(input.now, studentId),
  });

  const decodedResult = Result.all(
    recordRows.map((row) => decodeRowResult(announcementFeedRecordSchema, row))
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
      : await db.announcementReceipt.findMany({
          select: {
            acknowledgedAt: true,
            announcementId: true,
            readAt: true,
          },
          where: {
            announcementId: {
              in: visible.map((record) => record.id),
            },
            userId: studentId,
          },
        });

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

        await db.$executeRaw`
          INSERT INTO "announcement_receipts" ("announcement_id", "user_id", "acknowledged_at", "created_at", "updated_at")
          VALUES (${found.record.id}, ${found.studentId}, ${input.now}, ${input.now}, ${input.now})
          ON CONFLICT ("announcement_id", "user_id")
          DO UPDATE SET
            "acknowledged_at" = COALESCE("announcement_receipts"."acknowledged_at", EXCLUDED."acknowledged_at"),
            "updated_at" = CASE
              WHEN "announcement_receipts"."acknowledged_at" IS NULL THEN CURRENT_TIMESTAMP
              ELSE "announcement_receipts"."updated_at"
            END
        `;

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

        await db.$executeRaw`
          INSERT INTO "announcement_receipts" ("announcement_id", "user_id", "read_at", "created_at", "updated_at")
          VALUES (${found.record.id}, ${found.studentId}, ${input.now}, ${input.now}, ${input.now})
          ON CONFLICT ("announcement_id", "user_id")
          DO UPDATE SET
            "read_at" = COALESCE("announcement_receipts"."read_at", EXCLUDED."read_at"),
            "updated_at" = CASE
              WHEN "announcement_receipts"."read_at" IS NULL THEN CURRENT_TIMESTAMP
              ELSE "announcement_receipts"."updated_at"
            END
        `;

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
