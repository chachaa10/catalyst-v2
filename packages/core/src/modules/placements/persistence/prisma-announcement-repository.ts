import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  appendNoticeOutbox,
  studentNoticeEvent,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import type { AnnouncementRepository } from "@core/modules/placements/application/ports/announcement-repository";
import type { AnnouncementStatus } from "@core/modules/placements/domain/announcement";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "@core/shared/errors";
import { Effect } from "effect";

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const failWith = (failure: AppError) =>
  new Error(failure.message, { cause: failure });

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof Error && cause.cause instanceof AppError) {
    return cause.cause;
  }

  if (cause instanceof AppError) {
    return cause;
  }

  const detail = cause instanceof Error ? cause.message : "";

  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const rowSelect = {
  adviserId: true,
  body: true,
  endsAt: true,
  id: true,
  postedAt: true,
  removedAt: true,
  sectionCourse: { select: { section: { select: { code: true } } } },
  sectionCourseId: true,
  status: true,
  title: true,
} as const;

interface RowRecord {
  adviserId: string;
  body: string;
  endsAt: Date | null;
  id: string;
  postedAt: Date;
  removedAt: Date | null;
  sectionCourse: { section: { code: string } };
  sectionCourseId: string;
  status: AnnouncementStatus;
  title: string;
}

const toRows = async (client: TransactionClient, records: RowRecord[]) => {
  const adviserIds = [...new Set(records.map((record) => record.adviserId))];

  const accounts =
    adviserIds.length === 0
      ? []
      : await client.user.findMany({
          select: { id: true, name: true },
          where: { id: { in: adviserIds } },
        });

  const names = new Map(accounts.map((account) => [account.id, account.name]));

  return records.map((record) => ({
    adviserName: names.get(record.adviserId) ?? "",
    body: record.body,
    endsAt: record.endsAt?.toISOString() ?? null,
    id: record.id,
    postedAt: record.postedAt.toISOString(),
    removedAt: record.removedAt?.toISOString() ?? null,
    sectionCourseCode: record.sectionCourse.section.code,
    sectionCourseId: record.sectionCourseId,
    status: record.status,
    title: record.title,
  }));
};

const toRow = async (client: TransactionClient, record: RowRecord) => {
  const [row] = await toRows(client, [record]);

  if (row === undefined) {
    throw failWith(databaseError("Could not read the notice."));
  }

  return row;
};

export const createPrismaAnnouncementRepository = (db: Database) =>
  ({
    adviserSectionCourseIds: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the section courses."),
        try: async () => {
          const rows = await db.sectionCourse.findMany({
            select: { id: true },
            where: { adviserId: input.adviserId },
          });

          return rows.map((row) => row.id);
        },
      }),

    listAdviserAnnouncements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the notices."),
        try: async () => {
          const records = await db.announcement.findMany({
            orderBy: [{ postedAt: "desc" }, { removedAt: "desc" }],
            select: rowSelect,
            where: { adviserId: input.adviserId },
          });

          return await toRows(db, records);
        },
      }),

    listSectionAnnouncements: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the notices."),
        try: async () => {
          const records = await db.announcement.findMany({
            orderBy: { postedAt: "desc" },
            select: rowSelect,
            where: {
              sectionCourse: {
                enrollments: {
                  some: { profile: { userId: input.userId }, status: "active" },
                },
              },
              status: "posted",
              OR: [{ endsAt: null }, { endsAt: { gt: input.now } }],
            },
          });

          return await toRows(db, records);
        },
      }),

    postAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not post the notice."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const sectionCourse = await tx.sectionCourse.findUnique({
              select: { adviserId: true, section: { select: { code: true } } },
              where: { id: input.sectionCourseId },
            });

            if (!sectionCourse || sectionCourse.adviserId !== input.actorId) {
              throw failWith(notFoundError("Section course not found."));
            }

            const created = await tx.announcement.create({
              data: {
                adviserId: input.actorId,
                body: input.body,
                endsAt: input.endsAt,
                sectionCourseId: input.sectionCourseId,
                title: input.title,
              },
              select: rowSelect,
            });

            await appendAuditRow(tx, {
              action: "announcement.post",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                endsAt: created.endsAt?.toISOString() ?? null,
                sectionCourseId: created.sectionCourseId,
              },
              outcome: "done",
              targetId: created.id,
              targetType: "announcement",
            });

            const students = await tx.courseEnrollment.findMany({
              select: { profile: { select: { email: true, userId: true } } },
              where: {
                sectionCourseId: created.sectionCourseId,
                status: "active",
              },
            });

            await Promise.all(
              students.map(async (enrollment) => {
                const { userId } = enrollment.profile;

                if (userId === null) {
                  return;
                }

                const account =
                  enrollment.profile.email === null ||
                  enrollment.profile.email === ""
                    ? await tx.user.findUnique({
                        select: { email: true },
                        where: { id: userId },
                      })
                    : null;

                const event = studentNoticeEvent({
                  recipient: {
                    email: enrollment.profile.email ?? account?.email ?? "",
                    userId,
                  },
                  relatedId: created.id,
                  relatedType: "announcement",
                  template: studentNoticeTemplates.studentAnnouncement,
                  variables: {
                    sectionCode: created.sectionCourse.section.code,
                    title: created.title,
                  },
                });

                await appendNoticeOutbox(tx, { payload: event.payload });
              })
            );

            return await toRow(tx, created);
          }),
      }),

    readAdviserAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the notice."),
        try: async () => {
          const record = await db.announcement.findFirst({
            select: rowSelect,
            where: { adviserId: input.adviserId, id: input.announcementId },
          });

          if (!record) {
            return null;
          }

          const [row] = await toRows(db, [record]);

          return row ?? null;
        },
      }),

    updateAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not save the notice."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.announcement.findUnique({
              select: { adviserId: true, id: true, status: true },
              where: { id: input.announcementId },
            });

            if (!current || current.adviserId !== input.actorId) {
              throw failWith(notFoundError("Notice not found."));
            }

            if (current.status !== "posted") {
              throw failWith(conflictError("The notice is already closed."));
            }

            const updated = await tx.announcement.update({
              data: {
                body: input.body,
                endsAt: input.endsAt,
                title: input.title,
              },
              select: rowSelect,
              where: { id: current.id },
            });

            await appendAuditRow(tx, {
              action: "announcement.update",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                changed: [...input.changed],
                previousTitle: input.previousTitle,
              },
              outcome: "done",
              targetId: updated.id,
              targetType: "announcement",
            });

            return await toRow(tx, updated);
          }),
      }),

    removeAnnouncement: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not remove the notice."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.announcement.findUnique({
              select: { adviserId: true, id: true, status: true },
              where: { id: input.announcementId },
            });

            if (!current || current.adviserId !== input.actorId) {
              throw failWith(notFoundError("Notice not found."));
            }

            if (current.status !== "posted") {
              throw failWith(conflictError("The notice is already closed."));
            }

            const removed = await tx.announcement.update({
              data: { removedAt: new Date(), status: "removed" },
              select: rowSelect,
              where: { id: current.id },
            });

            await appendAuditRow(tx, {
              action: "announcement.remove",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { sectionCourseId: removed.sectionCourseId },
              outcome: "done",
              reason: input.reason,
              targetId: removed.id,
              targetType: "announcement",
            });

            return await toRow(tx, removed);
          }),
      }),
  }) satisfies Parameters<typeof AnnouncementRepository.of>[0];
