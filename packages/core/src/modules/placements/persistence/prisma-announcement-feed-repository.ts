import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type { AnnouncementFeedRepository } from "@core/modules/placements/application/ports/announcement-feed-repository";
import type {
  AnnouncementAttachmentAccess,
  AnnouncementFeedRecord,
} from "@core/modules/placements/domain/announcement-feed-view";
import { AppError, databaseError } from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof AppError) {
    return cause;
  }

  const detail = cause instanceof Error ? cause.message : "";

  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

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
  program: { select: { abbreviation: true, name: true } },
  programId: true,
  publishAt: true,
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

type EnrollmentFacts = {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
  yearLevel: number;
};

const enrollmentsFor = async (db: Database, studentId: bigint) =>
  await db.enrollment.findMany({
    select: {
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "enrolled", studentId },
  });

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

const feedRecordOf = (record: AnnouncementRecord): AnnouncementFeedRecord => ({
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
  scopeType: record.scopeType,
  sectionName: record.section?.generatedName ?? null,
  slug: record.slug,
  status: record.status,
  termCode: record.term?.code ?? null,
  termName: record.term?.name ?? null,
  title: record.title,
  yearLevel: record.yearLevel,
});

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
): Promise<string | null> => {
  const ongoingPlacement = await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: { adviserId: true },
    where: { status: { in: [...ongoingStatuses] }, studentId },
  });
  const currentPlacement =
    ongoingPlacement ??
    (await db.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: { adviserId: true },
      where: { status: { in: [...terminalStatuses] }, studentId },
    }));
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
  const assignments = await db.adviserAssignment.findMany({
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

export const createPrismaAnnouncementFeedRepository = (db: Database) =>
  ({
    listStudentAnnouncementFeed: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the announcements."),
        try: async () => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return { assignedAdviserId: null, records: [] };
          }

          const enrollments = await enrollmentsFor(db, studentId);

          if (enrollments.length === 0) {
            return { assignedAdviserId: null, records: [] };
          }

          const records = await db.announcement.findMany({
            orderBy: { publishAt: "desc" },
            select: announcementSelect,
            where: visibleAnnouncementWhere(input.now),
          });
          const assignedAdviserId = await assignedAdviserIdFor(
            db,
            studentId,
            enrollments
          );

          return {
            assignedAdviserId,
            records: records
              .filter((record) => visibleTo(record, enrollments))
              .map(feedRecordOf),
          };
        },
      }),
    openStudentAnnouncementAttachment: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the announcement file."),
        try: async (): Promise<AnnouncementAttachmentAccess> => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return { kind: "not_found" };
          }

          const enrollments = await enrollmentsFor(db, studentId);

          if (enrollments.length === 0) {
            return { kind: "not_found" };
          }

          const record = await db.announcement.findFirst({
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

          if (record === null || !visibleTo(record, enrollments)) {
            return { kind: "not_found" };
          }

          const [link] = record.announcementFiles;

          if (link === undefined) {
            return { kind: "not_found" };
          }

          if (link.file.scanStatus === "infected") {
            return { kind: "infected" };
          }

          return {
            fileName: link.file.originalFilename,
            kind: "ready",
            sizeBytes: Number(link.file.sizeBytes),
            storageKey: link.file.storageKey,
          };
        },
      }),
    readStudentAnnouncementDetail: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the announcement."),
        try: async () => {
          const studentId = toBigIntId(input.userId);

          if (studentId === null) {
            return null;
          }

          const enrollments = await enrollmentsFor(db, studentId);

          if (enrollments.length === 0) {
            return null;
          }

          const record = await db.announcement.findFirst({
            select: announcementSelect,
            where: {
              ...visibleAnnouncementWhere(input.now),
              slug: input.slug,
            },
          });

          if (record === null || !visibleTo(record, enrollments)) {
            return null;
          }

          return {
            assignedAdviserId: await assignedAdviserIdFor(
              db,
              studentId,
              enrollments
            ),
            record: feedRecordOf(record),
          };
        },
      }),
  }) satisfies Parameters<typeof AnnouncementFeedRepository.of>[0];
