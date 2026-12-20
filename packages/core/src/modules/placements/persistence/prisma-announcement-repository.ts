import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import {
  placementConflictError,
  placementDatabaseError,
  placementNotFoundError,
} from "@core/modules/placements/application/placement-errors";
import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import type { AnnouncementRepository } from "@core/modules/placements/application/ports/announcement-repository";
import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import { slugify, toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { DateTime, Effect } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  announcementAssignmentRowSchema,
  announcementRecordSchema,
  announcementSectionSchema,
  assignmentSectionLookupSchema,
  enrollmentMatchRowSchema,
  ownedAnnouncementRowSchema,
  slugRowSchema,
  studentEnrollmentEmailRowSchema,
} from "./placements-row-schemas";

type TransactionClient = DatabaseClient;

type Client = Pick<
  Database,
  "adviserAssignment" | "announcement" | "enrollment" | "section" | "user"
>;

const failWith = (failure: PlacementError) => failure;

const conflictError = placementConflictError;
const notFoundError = placementNotFoundError;
const databaseError = placementDatabaseError;

const rowSelect = {
  author: { select: { name: true } },
  authorId: true,
  archivedAt: true,
  body: true,
  expiresAt: true,
  programId: true,
  publishAt: true,
  requiresAcknowledgment: true,
  scopeType: true,
  section: { select: { generatedName: true } },
  sectionId: true,
  slug: true,
  status: true,
  termId: true,
  title: true,
  yearLevel: true,
} as const;

type AnnouncementRecord = Prisma.AnnouncementGetPayload<{
  select: typeof rowSelect;
}>;

const statusToDomain = (status: string) => {
  if (status === "published") {
    return "posted";
  }

  if (status === "archived") {
    return "removed";
  }

  return "expired";
};

const sectionCourseIdsFor = async (
  client: Client,
  records: AnnouncementRecord[]
) => {
  const sectionIds = [
    ...new Set(
      records.flatMap((record) =>
        record.sectionId === null ? [] : [record.sectionId]
      )
    ),
  ];

  if (sectionIds.length === 0) {
    return new Map<bigint, string>();
  }

  const assignments = await client.adviserAssignment.findMany({
    orderBy: { createdAt: "asc" },
    select: { adviserId: true, sectionId: true, slug: true },
    where: { sectionId: { in: sectionIds }, status: "active" },
  });

  const decoded = assignments.map((row) =>
    decodeRow(announcementAssignmentRowSchema, row)
  );

  const bySection = new Map<bigint, string>();

  for (const assignment of decoded) {
    if (assignment.sectionId !== null && !bySection.has(assignment.sectionId)) {
      bySection.set(assignment.sectionId, assignment.slug);
    }
  }

  for (const assignment of decoded) {
    if (assignment.sectionId === null) {
      continue;
    }

    const authored = records.some(
      (record) =>
        record.sectionId === assignment.sectionId &&
        record.authorId === assignment.adviserId
    );

    if (authored) {
      bySection.set(assignment.sectionId, assignment.slug);
    }
  }

  return bySection;
};

const toRow: (
  record: AnnouncementRecord,
  sectionCourseId: string
) => AnnouncementRow = (recordInput, sectionCourseId) => {
  const record = decodeRow(announcementRecordSchema, recordInput);

  return {
    adviserName: record.author.name,
    body: record.body,
    endsAt: record.expiresAt?.toISOString() ?? null,
    id: record.slug,
    postedAt: record.publishAt.toISOString(),
    removedAt: record.archivedAt?.toISOString() ?? null,
    requiresAcknowledgment: record.requiresAcknowledgment,
    sectionCourseCode: record.section?.generatedName ?? "",
    sectionCourseId,
    status: statusToDomain(record.status),
    title: record.title,
  };
};

const toRows = async (client: Client, records: AnnouncementRecord[]) => {
  const sectionCourseIds = await sectionCourseIdsFor(client, records);

  return records.map((record) =>
    toRow(
      record,
      record.sectionId === null
        ? ""
        : (sectionCourseIds.get(record.sectionId) ?? "")
    )
  );
};

const sectionSelect = {
  generatedName: true,
  id: true,
  programId: true,
  slug: true,
  termId: true,
  yearLevel: true,
} as const;

const resolveAdviserSection = async (
  client: TransactionClient,
  sectionCourseId: string,
  actorId: bigint
) => {
  const assignment = await client.adviserAssignment.findFirst({
    select: {
      adviserId: true,
      section: { select: sectionSelect },
      sectionId: true,
    },
    where: { slug: sectionCourseId, status: "active" },
  });

  if (assignment !== null && assignment.sectionId !== null) {
    const decoded = decodeRow(assignmentSectionLookupSchema, assignment);

    if (decoded.adviserId !== actorId || decoded.section === null) {
      throw failWith(notFoundError("section_course"));
    }

    return decoded.section;
  }

  const sectionRow = await client.section.findFirst({
    select: sectionSelect,
    where: { slug: sectionCourseId },
  });

  if (sectionRow === null) {
    throw failWith(notFoundError("section_course"));
  }

  const section = decodeRow(announcementSectionSchema, sectionRow);

  const owned = await client.adviserAssignment.findFirst({
    select: { id: true },
    where: { adviserId: actorId, sectionId: section.id, status: "active" },
  });

  if (owned === null) {
    throw failWith(notFoundError("section_course"));
  }

  return section;
};

const matchesEnrollment = (
  record: AnnouncementRecord,
  enrollment: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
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

interface OwnedAnnouncement {
  authorId: bigint;
  slug: string;
  status: string;
}

const ownedAnnouncementFor = async (
  tx: TransactionClient,
  announcementId: string,
  actorId: bigint | null
) => {
  if (actorId === null) {
    throw failWith(notFoundError("notice"));
  }

  const current = await tx.announcement.findFirst({
    select: { authorId: true, slug: true, status: true },
    where: { slug: announcementId },
  });

  if (current === null) {
    throw failWith(notFoundError("notice"));
  }

  const decoded = decodeRow(ownedAnnouncementRowSchema, current);

  if (decoded.authorId !== actorId) {
    throw failWith(notFoundError("notice"));
  }

  return decoded;
};

const requirePublished = (current: OwnedAnnouncement) => {
  if (current.status !== "published") {
    throw failWith(conflictError("notice_closed"));
  }
};

const rowOf = async (client: Client, record: AnnouncementRecord) => {
  const [row] = await toRows(client, [record]);

  if (row === undefined) {
    throw failWith(databaseError("read_notice"));
  }

  return row;
};

const buildPrismaAnnouncementRepository = (db: Database) =>
  ({
    adviserSectionCourseIds: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_section_courses"),
        try: async () => {
          const adviserId = toBigIntId(input.adviserId);

          if (adviserId === null) {
            return [];
          }

          const rows = await db.adviserAssignment.findMany({
            orderBy: { createdAt: "asc" },
            select: { slug: true },
            where: {
              adviserId,
              sectionId: { not: null },
              status: "active",
            },
          });

          return rows.map((row) => decodeRow(slugRowSchema, row).slug);
        },
      }),

    listAdviserAnnouncements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_notices"),
        try: async () => {
          const adviserId = toBigIntId(input.adviserId);

          if (adviserId === null) {
            return [];
          }

          const records = await db.announcement.findMany({
            orderBy: [{ publishAt: "desc" }, { archivedAt: "desc" }],
            select: rowSelect,
            where: { authorId: adviserId },
          });

          return await toRows(db, records);
        },
      }),

    listSectionAnnouncements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_notices"),
        try: async () => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return [];
          }

          const enrollmentRows = await db.enrollment.findMany({
            select: {
              programId: true,
              sectionId: true,
              termId: true,
              yearLevel: true,
            },
            where: { status: "enrolled", studentId },
          });

          const enrollments = enrollmentRows.map((row) =>
            decodeRow(enrollmentMatchRowSchema, row)
          );

          if (enrollments.length === 0) {
            return [];
          }

          const records = await db.announcement.findMany({
            orderBy: { publishAt: "desc" },
            select: rowSelect,
            where: {
              archivedAt: null,
              OR: [{ expiresAt: null }, { expiresAt: { gt: input.now } }],
              publishAt: { lte: input.now },
              status: "published",
            },
          });

          const visible = records.filter((record) =>
            enrollments.some((enrollment) =>
              matchesEnrollment(record, enrollment)
            )
          );

          return await toRows(db, visible);
        },
      }),

    postAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "post_notice"),
        try: async () => {
          const actorId = toBigIntId(input.actorId);

          if (actorId === null) {
            throw failWith(notFoundError("section_course"));
          }

          const section = await resolveAdviserSection(
            db,
            input.sectionCourseId,
            actorId
          );

          const createdRow = await db.announcement.create({
            data: {
              authorId: actorId,
              body: input.body,
              expiresAt: input.endsAt,
              programId: section.programId,
              requiresAcknowledgment: input.requiresAcknowledgment,
              scopeType: "section",
              sectionId: section.id,
              slug: `${slugify(input.title, 32)}-${randomUUID().slice(0, 8)}`,
              status: "published",
              termId: section.termId,
              title: input.title,
              yearLevel: section.yearLevel,
            },
            select: rowSelect,
          });

          const created = decodeRow(announcementRecordSchema, createdRow);

          await appendAuditRow(db, {
            action: "announcement.post",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              endsAt: created.expiresAt?.toISOString() ?? null,
              sectionCourseId: input.sectionCourseId,
            },
            outcome: "done",
            targetId: created.slug,
            targetType: "announcement",
          });

          const students = await db.enrollment.findMany({
            select: {
              student: { select: { email: true, id: true } },
            },
            where: { sectionId: section.id, status: "enrolled" },
          });

          await Promise.all(
            students.map(async (enrollmentRow) => {
              const enrollment = decodeRow(
                studentEnrollmentEmailRowSchema,
                enrollmentRow
              );

              const event = studentNoticeEvent({
                recipient: {
                  email: enrollment.student.email,
                  userId: String(enrollment.student.id),
                },
                relatedId: created.slug,
                relatedType: "announcement",
                template: studentNoticeTemplates.studentAnnouncement,
                variables: {
                  sectionCode: section.generatedName,
                  title: created.title,
                },
              });

              await appendNoticeOutbox(db, { payload: event.payload });
            })
          );

          return await rowOf(db, created);
        },
      }),

    readAdviserAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "read_notice"),
        try: async () => {
          const adviserId = toBigIntId(input.adviserId);

          if (adviserId === null) {
            return null;
          }

          const record = await db.announcement.findFirst({
            select: rowSelect,
            where: { authorId: adviserId, slug: input.announcementId },
          });

          if (record === null) {
            return null;
          }

          const [row] = await toRows(db, [record]);

          return row ?? null;
        },
      }),

    updateAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asPlacementError(cause, "save_notice"),
        try: async () => {
          const actorId = toBigIntId(input.actorId);

          const current = await ownedAnnouncementFor(
            db,
            input.announcementId,
            actorId
          );

          requirePublished(current);

          const data: Prisma.AnnouncementUpdateInput = {
            body: input.body,
            expiresAt: input.endsAt,
            title: input.title,
          };

          if (input.requiresAcknowledgment !== undefined) {
            data.requiresAcknowledgment = input.requiresAcknowledgment;
          }

          const updatedRow = await db.announcement.update({
            data,
            select: rowSelect,
            where: { slug: current.slug },
          });

          const updated = decodeRow(announcementRecordSchema, updatedRow);

          await appendAuditRow(db, {
            action: "announcement.update",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              changed: [...input.changed],
              previousTitle: input.previousTitle,
            },
            outcome: "done",
            targetId: updated.slug,
            targetType: "announcement",
          });

          return await rowOf(db, updated);
        },
      }),

    removeAnnouncement: (input) =>
      Effect.gen(function* removeAnnouncement() {
        const now = yield* DateTime.nowAsDate;

        return yield* Effect.tryPromise({
          catch: (cause) => asPlacementError(cause, "remove_notice"),
          try: async () => {
            const actorId = toBigIntId(input.actorId);

            const current = await ownedAnnouncementFor(
              db,
              input.announcementId,
              actorId
            );

            requirePublished(current);

            const removedRow = await db.announcement.update({
              data: {
                archiveReason: input.reason,
                archivedAt: now,
                archivedById: actorId,
                status: "archived",
              },
              select: rowSelect,
              where: { slug: current.slug },
            });

            const removed = decodeRow(announcementRecordSchema, removedRow);

            const row = await rowOf(db, removed);

            await appendAuditRow(db, {
              action: "announcement.remove",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { sectionCourseId: row.sectionCourseId },
              outcome: "done",
              reason: input.reason,
              targetId: removed.slug,
              targetType: "announcement",
            });

            return row;
          },
        });
      }),
  }) satisfies Parameters<typeof AnnouncementRepository.of>[0];

export const createPrismaAnnouncementRepository = () =>
  repositoryOnActiveDatabase(buildPrismaAnnouncementRepository);
