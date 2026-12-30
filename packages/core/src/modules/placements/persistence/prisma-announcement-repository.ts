import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { studentNoticeTemplates } from "@core/modules/notifications/notifications.public";
import {
  placementConflictError,
  placementDatabaseError,
  placementNotFoundError,
} from "@core/modules/placements/application/placement-errors";
import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import {
  createPlacementRecordedEvents,
  toPlacementWriteOutcome,
} from "@core/modules/placements/application/placement-writes";
import type {
  AnnouncementRepository,
  BroadcastInput,
} from "@core/modules/placements/application/ports/announcement-repository";
import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import { slugify, toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { DateTime, Effect, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  adviserAnnouncementWhere,
  adviserCoversAnnouncement,
} from "./placements-adviser-scope";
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

const sectionCourseIdsFor: (
  client: Client,
  records: AnnouncementRecord[]
) => Promise<Result.Result<Map<bigint, string>, RowDecodeError>> = async (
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
    return Result.succeed(new Map<bigint, string>());
  }

  const assignments = await client.adviserAssignment.findMany({
    orderBy: { createdAt: "asc" },
    select: { adviserId: true, sectionId: true, slug: true },
    where: { revokedAt: null, sectionId: { in: sectionIds }, status: "active" },
  });

  const decodedResult = Result.all(
    assignments.map((row) =>
      decodeRowResult(announcementAssignmentRowSchema, row)
    )
  );

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const decoded = decodedResult.success;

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

  return Result.succeed(bySection);
};

const toRow = (recordInput: AnnouncementRecord, sectionCourseId: string) =>
  Result.map(
    decodeRowResult(announcementRecordSchema, recordInput),
    (record) =>
      ({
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
      }) satisfies AnnouncementRow
  );

const toRows = async (client: Client, records: AnnouncementRecord[]) => {
  const sectionCourseIdsResult = await sectionCourseIdsFor(client, records);

  return sectionCourseIdsResult.pipe(
    Result.flatMap((sectionCourseIds) =>
      Result.all(
        records.map((record) =>
          toRow(
            record,
            record.sectionId === null
              ? ""
              : (sectionCourseIds.get(record.sectionId) ?? "")
          )
        )
      )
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
    where: { revokedAt: null, slug: sectionCourseId, status: "active" },
  });

  if (assignment !== null && assignment.sectionId !== null) {
    const decodedResult = decodeRowResult(
      assignmentSectionLookupSchema,
      assignment
    );

    if (Result.isFailure(decodedResult)) {
      return Result.fail(decodedResult.failure);
    }

    const decoded = decodedResult.success;

    if (decoded.adviserId !== actorId || decoded.section === null) {
      throw failWith(notFoundError("section_course"));
    }

    return Result.succeed(decoded.section);
  }

  const sectionRow = await client.section.findFirst({
    select: sectionSelect,
    where: { slug: sectionCourseId },
  });

  if (sectionRow === null) {
    throw failWith(notFoundError("section_course"));
  }

  const sectionResult = decodeRowResult(announcementSectionSchema, sectionRow);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  const owned = await client.adviserAssignment.findFirst({
    select: { id: true },
    where: {
      adviserId: actorId,
      revokedAt: null,
      sectionId: section.id,
      status: "active",
    },
  });

  if (owned === null) {
    throw failWith(notFoundError("section_course"));
  }

  return Result.succeed(section);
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
  programId: bigint | null;
  sectionId: bigint | null;
  slug: string;
  status: string;
  termId: bigint | null;
}

const ownedAnnouncementFor: (
  tx: TransactionClient,
  announcementId: string,
  actorId: bigint | null
) => Promise<Result.Result<OwnedAnnouncement, RowDecodeError>> = async (
  tx: TransactionClient,
  announcementId: string,
  actorId: bigint | null
) => {
  if (actorId === null) {
    throw failWith(notFoundError("notice"));
  }

  const current = await tx.announcement.findFirst({
    select: {
      authorId: true,
      programId: true,
      sectionId: true,
      slug: true,
      status: true,
      termId: true,
    },
    where: { slug: announcementId },
  });

  if (current === null) {
    throw failWith(notFoundError("notice"));
  }

  const decodedResult = decodeRowResult(ownedAnnouncementRowSchema, current);

  if (Result.isFailure(decodedResult)) {
    return Result.fail(decodedResult.failure);
  }

  const decoded = decodedResult.success;

  if (decoded.authorId !== actorId) {
    throw failWith(notFoundError("notice"));
  }

  const coveredResult = await adviserCoversAnnouncement(tx, {
    adviserId: actorId,
    programId: decoded.programId,
    sectionId: decoded.sectionId,
    termId: decoded.termId,
  });

  if (Result.isFailure(coveredResult)) {
    return Result.fail(coveredResult.failure);
  }

  if (!coveredResult.success) {
    throw failWith(notFoundError("notice"));
  }

  return Result.succeed(decoded);
};

const requirePublished = (current: OwnedAnnouncement) => {
  if (current.status !== "published") {
    throw failWith(conflictError("notice_closed"));
  }
};

const rowOf = async (client: Client, record: AnnouncementRecord) => {
  const rowsResult = await toRows(client, [record]);

  return rowsResult.pipe(
    Result.flatMap((rows) => {
      const [row] = rows;

      if (row === undefined) {
        throw failWith(databaseError("read_notice"));
      }

      return Result.succeed(row);
    })
  );
};

const resolveBroadcast = async (
  db: Database,
  input: { role: string; audience: string },
  authorId: bigint
) => {
  const assignment =
    input.role === "admin"
      ? null
      : await db.adviserAssignment.findFirst({
          where: {
            slug: input.audience,
            adviserId: authorId,
            status: "active",
            revokedAt: null,
            sectionId: null,
            yearLevel: null,
          },
          select: {
            termId: true,
            programId: true,
            program: { select: { abbreviation: true } },
          },
        });

  if (
    input.role === "admin"
      ? input.audience !== "school"
      : assignment === null || assignment.programId === null
  ) {
    return null;
  }

  const termId = assignment?.termId ?? null;
  const programId = assignment?.programId ?? null;
  const label = assignment?.program?.abbreviation ?? "School";

  return { termId, programId, label };
};

const broadcastRecipients = async (
  db: Database,
  institutionId: bigint,
  authorId: bigint,
  termId: bigint | null,
  programId: bigint | null
) =>
  await db.user.findMany({
    where: {
      institutionId,
      status: "active",
      archivedAt: null,
      id: { not: authorId },
      OR: [
        {
          role: "student",
          enrollments: {
            some:
              termId === null || programId === null
                ? { status: "enrolled" }
                : { status: "enrolled", termId, programId },
          },
        },
        ...(programId === null
          ? [{ role: "adviser" as const }, { role: "auditor" as const }]
          : []),
      ],
    },
    select: { id: true, email: true, announcementEmail: true },
  });

const writeBroadcast = (db: Database, input: BroadcastInput) =>
  dbResultCall("post_notice", async () => {
    const authorId = toBigIntId(input.actorId);

    if (authorId === null) {
      return Result.succeed(null);
    }

    const author = await db.user.findFirst({
      where: {
        id: authorId,
        role: input.role,
        status: "active",
        archivedAt: null,
      },
      select: { institutionId: true },
    });

    if (author === null || author.institutionId === null) {
      return Result.succeed(null);
    }

    const scope = await resolveBroadcast(db, input, authorId);

    if (scope === null) {
      return Result.succeed(null);
    }

    return await storeBroadcast(
      db,
      input,
      scope,
      authorId,
      author.institutionId
    );
  });

const storeBroadcast = async (
  db: Database,
  input: BroadcastInput,
  scope: { termId: bigint | null; programId: bigint | null; label: string },
  authorId: bigint,
  institutionId: bigint
) => {
  const { termId, programId, label } = scope;
  const content = { title: input.title, body: input.body };

  if (input.slug !== undefined) {
    const changed = await db.announcement.updateMany({
      where: {
        slug: input.slug,
        authorId,
        termId,
        programId,
        status: "published",
        audienceResolved: true,
        important: input.important,
      },
      data: { ...content, edited: true },
    });

    return Result.succeed(
      changed.count === 1 ? { slug: input.slug, label, recipients: [] } : null
    );
  }

  if (input.publishAt !== undefined) {
    const draft = await db.announcement.create({
      data: {
        ...content,
        authorId,
        slug: randomUUID(),
        termId,
        programId,
        scopeType: programId === null ? "system_wide" : "program",
        important: input.important,
        publishAt: input.publishAt,
        scheduledAudience: input.audience,
        status: "draft",
      },
      select: { slug: true },
    });

    return Result.succeed({ slug: draft.slug, label, recipients: [] });
  }

  const recipients = await broadcastRecipients(
    db,
    institutionId,
    authorId,
    termId,
    programId
  );

  const slug: string = input.scheduledSlug ?? randomUUID();

  const post =
    input.scheduledSlug === undefined
      ? await db.announcement.create({
          data: {
            ...content,
            authorId,
            slug,
            termId,
            programId,
            scopeType: programId === null ? "system_wide" : "program",
            important: input.important,
            status: "published",
            audienceResolved: true,
          },
          select: { id: true },
        })
      : await db.announcement.update({
          where: { slug, authorId, programId, termId, status: "draft" },
          data: { status: "published", audienceResolved: true },
          select: { id: true },
        });

  await db.announcementReceipt.createMany({
    data: recipients.map((r) => ({
      userId: r.id,
      announcementId: post.id,
    })),
  });

  return Result.succeed({ slug, label, recipients });
};

const buildPrismaAnnouncementRepository = (db: Database) =>
  ({
    dueBroadcasts: (now) =>
      dbResultCall("read_notices", async () =>
        Result.succeed(
          await db.announcement.findMany({
            where: {
              status: "draft",
              scheduledAudience: { not: null },
              publishAt: { lte: now },
              archivedAt: null,
            },
            orderBy: [{ publishAt: "asc" }, { id: "asc" }],
            take: 25,
            select: {
              slug: true,
              title: true,
              body: true,
              important: true,
              authorId: true,
              scheduledAudience: true,
              publishAt: true,
            },
          })
        )
      ),
    claimBroadcast: (row) =>
      dbResultCall("post_notice", async () => {
        const claimed = await db.announcement.updateMany({
          where: { ...row, status: "draft", archivedAt: null },
          data: { scheduledAudience: null },
        });

        return Result.succeed(claimed.count === 1);
      }),
    staffBroadcasts: (input) =>
      dbResultCall("read_notices", async () => {
        const userId = toBigIntId(input.actorId);

        if (userId === null) {
          return Result.succeed([]);
        }

        return Result.succeed(
          await db.announcement.findMany({
            where: {
              status: "published",
              audienceResolved: true,
              scopeType: "system_wide",
              announcementReceipts: {
                some: {
                  userId,
                  user: {
                    status: "active",
                    role: { in: ["adviser", "auditor"] },
                  },
                },
              },
            },
            select: {
              slug: true,
              title: true,
              body: true,
              edited: true,
              important: true,
            },
            orderBy: { publishAt: "desc" },
          })
        );
      }),
    setBroadcastEmail: (input) =>
      dbResultCall("save_notice", async () => {
        const id = toBigIntId(input.actorId);

        if (id === null) {
          return Result.succeed(false);
        }

        const result = await db.user.updateMany({
          where: {
            id,
            status: "active",
            role: { in: ["student", "adviser", "auditor", "admin"] },
          },
          data: { announcementEmail: input.enabled },
        });

        return Result.succeed(result.count === 1);
      }),
    broadcastOptions: (input) =>
      dbResultCall("read_notices", async () => {
        const authorId = toBigIntId(input.actorId);

        if (authorId === null) {
          return Result.succeed({ audiences: [], posts: [] });
        }

        const assignments =
          input.role === "admin"
            ? []
            : await db.adviserAssignment.findMany({
                where: {
                  adviserId: authorId,
                  status: "active",
                  revokedAt: null,
                  programId: { not: null },
                  sectionId: null,
                  yearLevel: null,
                },
                select: {
                  slug: true,
                  termId: true,
                  programId: true,
                  program: { select: { abbreviation: true } },
                  term: { select: { name: true } },
                },
              });

        const audiences =
          input.role === "admin"
            ? [{ id: "school", label: "School" }]
            : assignments.map((a) => ({
                id: a.slug,
                label: [a.program?.abbreviation, a.term.name].join(" · "),
              }));

        const rows = await db.announcement.findMany({
          where: { authorId, status: "published", audienceResolved: true },
          orderBy: { publishAt: "desc" },
          select: {
            slug: true,
            title: true,
            body: true,
            important: true,
            edited: true,
            termId: true,
            programId: true,
          },
        });

        const posts = rows.flatMap(({ termId, programId, ...row }) => {
          const audience =
            input.role === "admin" && termId === null
              ? "school"
              : assignments.find(
                  (a) => a.termId === termId && a.programId === programId
                )?.slug;

          return audience === undefined ? [] : [{ ...row, audience }];
        });

        return Result.succeed({ audiences, posts });
      }),
    publishBroadcast: (input) => writeBroadcast(db, input),
    adviserSectionCourseIds: (input) =>
      dbResultCall("read_section_courses", async () => {
        const adviserId = toBigIntId(input.adviserId);

        if (adviserId === null) {
          return Result.succeed<string[]>([]);
        }

        const rows = await db.adviserAssignment.findMany({
          orderBy: { createdAt: "asc" },
          select: { slug: true },
          where: {
            adviserId,
            revokedAt: null,
            sectionId: { not: null },
            status: "active",
          },
        });

        return Result.map(
          Result.all(rows.map((row) => decodeRowResult(slugRowSchema, row))),
          (decoded) => decoded.map((row) => row.slug)
        );
      }),

    listAdviserAnnouncements: (input) =>
      dbResultCall("read_notices", async () => {
        const adviserId = toBigIntId(input.adviserId);

        if (adviserId === null) {
          return Result.succeed<AnnouncementRow[]>([]);
        }

        const whereResult = await adviserAnnouncementWhere(db, adviserId);

        if (Result.isFailure(whereResult)) {
          return Result.fail(whereResult.failure);
        }

        const records = await db.announcement.findMany({
          orderBy: [{ publishAt: "desc" }, { archivedAt: "desc" }],
          select: rowSelect,
          where: whereResult.success,
        });

        return await toRows(db, records);
      }),

    listSectionAnnouncements: (input) =>
      dbResultCall("read_notices", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed<AnnouncementRow[]>([]);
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

        const enrollmentsResult = Result.all(
          enrollmentRows.map((row) =>
            decodeRowResult(enrollmentMatchRowSchema, row)
          )
        );

        if (Result.isFailure(enrollmentsResult)) {
          return Result.fail(enrollmentsResult.failure);
        }

        const enrollments = enrollmentsResult.success;

        if (enrollments.length === 0) {
          return Result.succeed<AnnouncementRow[]>([]);
        }

        const records = await db.announcement.findMany({
          orderBy: { publishAt: "desc" },
          select: rowSelect,
          where: {
            archivedAt: null,
            AND: [
              {
                OR: [
                  { audienceResolved: false },
                  { announcementReceipts: { some: { userId: studentId } } },
                ],
              },
            ],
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
      }),

    postAnnouncement: (input) =>
      dbResultCall("post_notice", async () => {
        const actorId = toBigIntId(input.actorId);

        if (actorId === null) {
          throw failWith(notFoundError("section_course"));
        }

        const sectionResult = await resolveAdviserSection(
          db,
          input.sectionCourseId,
          actorId
        );

        if (Result.isFailure(sectionResult)) {
          return Result.fail(sectionResult.failure);
        }

        const section = sectionResult.success;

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

        const createdResult = decodeRowResult(
          announcementRecordSchema,
          createdRow
        );

        if (Result.isFailure(createdResult)) {
          return Result.fail(createdResult.failure);
        }

        const created = createdResult.success;

        const events = createPlacementRecordedEvents();

        events.audits.push({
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

        const studentsResult = Result.all(
          students.map((row) =>
            decodeRowResult(studentEnrollmentEmailRowSchema, row)
          )
        );

        if (Result.isFailure(studentsResult)) {
          return Result.fail(studentsResult.failure);
        }

        for (const enrollment of studentsResult.success) {
          events.notices.push({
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
        }

        return Result.map(await rowOf(db, created), (row) =>
          toPlacementWriteOutcome(row, events)
        );
      }),

    readAdviserAnnouncement: (input) =>
      dbResultCall("read_notice", async () => {
        const adviserId = toBigIntId(input.adviserId);

        if (adviserId === null) {
          return Result.succeed<AnnouncementRow | null>(null);
        }

        const whereResult = await adviserAnnouncementWhere(db, adviserId);

        if (Result.isFailure(whereResult)) {
          return Result.fail(whereResult.failure);
        }

        const record = await db.announcement.findFirst({
          select: rowSelect,
          where: { AND: [whereResult.success, { slug: input.announcementId }] },
        });

        if (record === null) {
          return Result.succeed<AnnouncementRow | null>(null);
        }

        const rowsResult = await toRows(db, [record]);

        return rowsResult.pipe(Result.map((rows) => rows[0] ?? null));
      }),

    updateAnnouncement: (input) =>
      dbResultCall("save_notice", async () => {
        const actorId = toBigIntId(input.actorId);

        const currentResult = await ownedAnnouncementFor(
          db,
          input.announcementId,
          actorId
        );

        if (Result.isFailure(currentResult)) {
          return Result.fail(currentResult.failure);
        }

        const current = currentResult.success;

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

        const updatedResult = decodeRowResult(
          announcementRecordSchema,
          updatedRow
        );

        if (Result.isFailure(updatedResult)) {
          return Result.fail(updatedResult.failure);
        }

        const updated = updatedResult.success;

        const events = createPlacementRecordedEvents();

        events.audits.push({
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

        return Result.map(await rowOf(db, updated), (row) =>
          toPlacementWriteOutcome(row, events)
        );
      }),

    removeAnnouncement: (input) =>
      Effect.gen(function* removeAnnouncement() {
        const now = yield* DateTime.nowAsDate;

        return yield* dbResultCall("remove_notice", async () => {
          const actorId = toBigIntId(input.actorId);

          const currentResult = await ownedAnnouncementFor(
            db,
            input.announcementId,
            actorId
          );

          if (Result.isFailure(currentResult)) {
            return Result.fail(currentResult.failure);
          }

          const current = currentResult.success;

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

          const removedResult = decodeRowResult(
            announcementRecordSchema,
            removedRow
          );

          if (Result.isFailure(removedResult)) {
            return Result.fail(removedResult.failure);
          }

          const removed = removedResult.success;

          const rowResult = await rowOf(db, removed);

          if (Result.isFailure(rowResult)) {
            return Result.fail(rowResult.failure);
          }

          const row = rowResult.success;

          const events = createPlacementRecordedEvents();

          events.audits.push({
            action: "announcement.remove",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { sectionCourseId: row.sectionCourseId },
            outcome: "done",
            reason: input.reason,
            targetId: removed.slug,
            targetType: "announcement",
          });

          return Result.succeed(toPlacementWriteOutcome(row, events));
        });
      }),
  }) satisfies Parameters<typeof AnnouncementRepository.of>[0];

export const createPrismaAnnouncementRepository = () =>
  repositoryOnActiveDatabase(buildPrismaAnnouncementRepository);
