import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type { AnnouncementFeedRepository } from "@core/modules/placements/application/ports/announcement-feed-repository";
import { availabilityOf } from "@core/modules/placements/domain/announcement-feed-view";
import type {
  AnnouncementAttachmentAccess,
  AnnouncementFeedRecord,
} from "@core/modules/placements/domain/announcement-feed-view";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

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

const enrollmentsFor = async (db: Database, studentId: bigint) => {
  const rows = await db.enrollment.findMany({
    select: {
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

  return rows.map((row) => decodeRow(enrollmentMatchRowSchema, row));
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

const feedRecordOf = (
  recordInput: AnnouncementRecord,
  receiptInput: ReceiptRecord | null = null
) => {
  const record = decodeRow(announcementFeedRecordSchema, recordInput);

  const receipt =
    receiptInput === null
      ? null
      : decodeRow(announcementReceiptRowSchema, receiptInput);

  return {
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
    title: record.title,
    yearLevel: record.yearLevel,
  } satisfies AnnouncementFeedRecord;
};

const visibleStatuses = ["published", "archived"] as const;

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const terminalStatuses = ["completed", "cancelled", "terminated"] as const;

const assignedAdviserIdFor = async (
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

  const currentPlacement =
    currentPlacementRow === null
      ? null
      : decodeRow(placementAdviserIdRowSchema, currentPlacementRow);

  const placementAdviserId = currentPlacement?.adviserId ?? null;

  if (placementAdviserId !== null) {
    return String(placementAdviserId);
  }

  if (enrollments.length === 0) {
    return null;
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

  const assignments = assignmentRows.map((row) =>
    decodeRow(assignmentScopeRowSchema, row)
  );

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
};

const visibleAnnouncementWhere = (now: Date) => ({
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

const visibleStudentRecord = async (
  db: Database,
  input: { now: Date; slug: string; userId: string }
) => {
  const studentId = toBigIntId(input.userId);

  if (studentId === null) {
    return null;
  }

  const enrollments = await enrollmentsFor(db, studentId);

  if (enrollments.length === 0) {
    return null;
  }

  const recordRow = await db.announcement.findFirst({
    select: announcementSelect,
    where: {
      ...visibleAnnouncementWhere(input.now),
      slug: input.slug,
    },
  });

  if (recordRow === null) {
    return null;
  }

  const record = decodeRow(announcementFeedRecordSchema, recordRow);

  if (!visibleTo(record, enrollments)) {
    return null;
  }

  return { enrollments, record, studentId };
};

const receiptFor = async (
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
    ? null
    : decodeRow(announcementReceiptRowSchema, receipt);
};

const detailOf = async (
  db: Database,
  found: {
    enrollments: EnrollmentFacts[];
    record: AnnouncementRecord;
    studentId: bigint;
  }
) => ({
  assignedAdviserId: await assignedAdviserIdFor(
    db,
    found.studentId,
    found.enrollments
  ),
  record: feedRecordOf(
    found.record,
    await receiptFor(db, found.record.id, found.studentId)
  ),
});

const openAttachmentAccess = async (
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
    return { kind: "not_found" } satisfies AnnouncementAttachmentAccess;
  }

  const enrollments = await enrollmentsFor(db, studentId);

  if (enrollments.length === 0) {
    return { kind: "not_found" } satisfies AnnouncementAttachmentAccess;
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
      ...visibleAnnouncementWhere(input.now),
      slug: input.announcementSlug,
    },
  });

  if (recordRow === null) {
    return { kind: "not_found" } satisfies AnnouncementAttachmentAccess;
  }

  const record = decodeRow(announcementAttachmentRowSchema, recordRow);

  if (!visibleTo(record, enrollments)) {
    return { kind: "not_found" } satisfies AnnouncementAttachmentAccess;
  }

  const [link] = record.announcementFiles;

  if (link === undefined) {
    return { kind: "not_found" } satisfies AnnouncementAttachmentAccess;
  }

  if (link.file.scanStatus === "infected") {
    return { kind: "infected" } satisfies AnnouncementAttachmentAccess;
  }

  return {
    fileName: link.file.originalFilename,
    kind: "ready",
    sizeBytes: Number(link.file.sizeBytes),
    storageKey: link.file.storageKey,
  } satisfies AnnouncementAttachmentAccess;
};

const buildPrismaAnnouncementFeedRepository = (db: Database) =>
  ({
    listStudentAnnouncementFeed: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_announcements"),
        try: async () => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return { assignedAdviserId: null, records: [] };
          }

          const enrollments = await enrollmentsFor(db, studentId);

          if (enrollments.length === 0) {
            return { assignedAdviserId: null, records: [] };
          }

          const recordRows = await db.announcement.findMany({
            orderBy: { publishAt: "desc" },
            select: announcementSelect,
            where: visibleAnnouncementWhere(input.now),
          });

          const records = recordRows.map((row) =>
            decodeRow(announcementFeedRecordSchema, row)
          );

          const visible = records.filter((record) =>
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

          const receiptsById = new Map(
            receipts
              .map((receipt) =>
                decodeRow(announcementReceiptWithIdRowSchema, receipt)
              )
              .map((receipt) => [String(receipt.announcementId), receipt])
          );

          const assignedAdviserId = await assignedAdviserIdFor(
            db,
            studentId,
            enrollments
          );

          return {
            assignedAdviserId,
            records: visible.map((record) =>
              feedRecordOf(record, receiptsById.get(String(record.id)) ?? null)
            ),
          };
        },
      }),
    acknowledgeStudentAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "acknowledge_announcement"),
        try: async () => {
          const found = await visibleStudentRecord(db, input);

          if (found === null) {
            return { kind: "not_found" as const };
          }

          if (!found.record.requiresAcknowledgment) {
            return { kind: "not_required" as const };
          }

          if (
            availabilityOf(feedRecordOf(found.record), input.now) !== "active"
          ) {
            return { kind: "not_active" as const };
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

          return {
            ...(await detailOf(db, found)),
            kind: "acknowledged" as const,
          };
        },
      }),
    markStudentAnnouncementRead: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_announcement"),
        try: async () => {
          const found = await visibleStudentRecord(db, input);

          if (found === null) {
            return null;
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
        },
      }),
    openStudentAnnouncementAttachment: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_announcement_file"),
        try: async () => await openAttachmentAccess(db, input),
      }),
    readStudentAnnouncementDetail: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_announcement"),
        try: async () => {
          const found = await visibleStudentRecord(db, input);

          if (found === null) {
            return null;
          }

          return await detailOf(db, found);
        },
      }),
  }) satisfies Parameters<typeof AnnouncementFeedRepository.of>[0];

export const createPrismaAnnouncementFeedRepository = () =>
  repositoryOnActiveDatabase(buildPrismaAnnouncementFeedRepository);
