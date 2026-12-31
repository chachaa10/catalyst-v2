import { randomUUID } from "node:crypto";

import type { Database, DatabaseClient, ModelAccessor } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";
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
import type { Schema } from "effect";
import { DateTime, Effect, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import { adviserCoversAnnouncement } from "./placements-adviser-scope";
import {
  announcementAssignmentRowSchema,
  announcementRecordSchema,
  announcementSectionSchema,
  assignmentSectionLookupSchema,
  enrollmentMatchRowSchema,
  ownedAnnouncementRowSchema,
  placementAdviserScopeAssignmentSchema,
  slugRowSchema,
  studentEnrollmentEmailRowSchema,
} from "./placements-row-schemas";

type TransactionClient = DatabaseClient;

type Client = DatabaseClient;

const requireRelation = <T>(value: T | null) => {
  if (value === null) {
    throw failWith(notFoundError("notice"));
  }

  return value;
};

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

const rowQuery = (client: DatabaseClient) =>
  client.orm.public.Announcement.select(
    "authorId",
    "archivedAt",
    "body",
    "expiresAt",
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
    .orderBy([
      (a) => a.publishAt.desc(),
      (a) => a.archivedAt.desc({ nulls: "last" }),
    ])
    .include("author", (user) => user.select("name"))
    .include("section", (section) => section.select("generatedName"));

const adviserAnnouncementScope = async (client: Client, adviserId: bigint) => {
  const assignments = await client.orm.public.AdviserAssignment.select(
    "programId",
    "sectionId",
    "termId"
  )
    .where({ adviserId, revokedAt: null, status: "active" })
    .orderBy((row) => row.createdAt.asc())
    .include("section", (section) => section.select("programId", "termId"))
    .all();

  const decoded = Result.all(
    assignments.map((row) =>
      decodeRowResult(placementAdviserScopeAssignmentSchema, row)
    )
  );

  return resultMap(decoded, (rows) => {
    const scopes = rows.flatMap((row) => {
      const programId = row.programId ?? row.section?.programId ?? null;

      return programId === null
        ? []
        : [{ programId, sectionId: row.sectionId, termId: row.termId }];
    });

    if (scopes.length === 0) {
      return null;
    }

    return (x: ModelAccessor<Contract, "Announcement", "public">) =>
      and(
        x.authorId.eq(adviserId),
        or(
          ...scopes.map((scope) =>
            scope.sectionId === null
              ? and(x.programId.eq(scope.programId), x.termId.eq(scope.termId))
              : and(
                  x.programId.eq(scope.programId),
                  x.sectionId.eq(scope.sectionId),
                  x.termId.eq(scope.termId)
                )
          )
        )
      );
  });
};

const resultMap = Result.map;

type DecodedAnnouncement = Schema.Schema.Type<typeof announcementRecordSchema>;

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
  records: readonly { authorId: bigint; sectionId: bigint | null }[]
) => Promise<Result.Result<Map<bigint, string>, RowDecodeError>> = async (
  client: Client,
  records: readonly { authorId: bigint; sectionId: bigint | null }[]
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

  const assignments = await client.orm.public.AdviserAssignment.select(
    "adviserId",
    "sectionId",
    "slug"
  )
    .orderBy((row) => row.createdAt.asc())
    .where((row) =>
      and(
        row.revokedAt.eq(null),
        row.sectionId.in(sectionIds),
        row.status.eq("active")
      )
    )
    .all();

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

const toRow = (record: DecodedAnnouncement, sectionCourseId: string) =>
  Result.succeed({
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
  } satisfies AnnouncementRow);

const toRows = async (client: Client, records: DecodedAnnouncement[]) => {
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

const sectionQuery = (client: DatabaseClient) =>
  client.orm.public.Section.select(
    "generatedName",
    "id",
    "programId",
    "slug",
    "termId",
    "yearLevel"
  );

const resolveAdviserSection = async (
  client: TransactionClient,
  sectionCourseId: string,
  actorId: bigint
) => {
  const assignment = await client.orm.public.AdviserAssignment.select(
    "adviserId",
    "sectionId"
  )
    .where({ revokedAt: null, slug: sectionCourseId, status: "active" })
    .include("section", (section) =>
      section.select(
        "generatedName",
        "id",
        "programId",
        "slug",
        "termId",
        "yearLevel"
      )
    )
    .first();

  if (assignment !== null && assignment.sectionId !== null) {
    const decodedResult = decodeRowResult(assignmentSectionLookupSchema, {
      ...assignment,
      section: requireRelation(assignment.section),
    });

    if (Result.isFailure(decodedResult)) {
      return Result.fail(decodedResult.failure);
    }

    const decoded = decodedResult.success;

    if (decoded.adviserId !== actorId || decoded.section === null) {
      throw failWith(notFoundError("section_course"));
    }

    return Result.succeed(decoded.section);
  }

  const sectionRow = await sectionQuery(client)
    .where({ slug: sectionCourseId })
    .first();

  if (sectionRow === null) {
    throw failWith(notFoundError("section_course"));
  }

  const sectionResult = decodeRowResult(announcementSectionSchema, sectionRow);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  const owned = await client.orm.public.AdviserAssignment.select("id")
    .where({
      adviserId: actorId,
      revokedAt: null,
      sectionId: section.id,
      status: "active",
    })
    .first();

  if (owned === null) {
    throw failWith(notFoundError("section_course"));
  }

  return Result.succeed(section);
};

const matchesEnrollment = (
  record: DecodedAnnouncement,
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

  const current = await tx.orm.public.Announcement.select(
    "authorId",
    "programId",
    "sectionId",
    "slug",
    "status",
    "termId"
  )
    .where({ slug: announcementId })
    .first();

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

const rowOf = async (client: Client, record: DecodedAnnouncement) => {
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
      : await db.orm.public.AdviserAssignment.select("termId", "programId")
          .where((row) =>
            and(
              row.slug.eq(input.audience),
              row.adviserId.eq(authorId),
              row.status.eq("active"),
              row.revokedAt.eq(null),
              row.sectionId.eq(null),
              row.yearLevel.eq(null)
            )
          )
          .include("program", (program) => program.select("abbreviation"))
          .first();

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
  await db.orm.public.User.select("id", "email", "announcementEmail")
    .where((user) =>
      and(
        user.institutionId.eq(institutionId),
        user.status.eq("active"),
        user.archivedAt.eq(null),
        user.id.neq(authorId),
        or(
          and(
            user.role.eq("student"),
            user.enrollments.some((enrollment) =>
              termId === null || programId === null
                ? enrollment.status.eq("enrolled")
                : and(
                    enrollment.status.eq("enrolled"),
                    enrollment.termId.eq(termId),
                    enrollment.programId.eq(programId)
                  )
            )
          ),
          ...(programId === null
            ? [user.role.eq("adviser"), user.role.eq("auditor")]
            : [])
        )
      )
    )
    .all();

const writeBroadcast = (db: Database, input: BroadcastInput) =>
  dbResultCall("post_notice", async () => {
    const authorId = toBigIntId(input.actorId);

    if (authorId === null) {
      return Result.succeed(null);
    }

    const author = await db.orm.public.User.select("institutionId")
      .where({
        id: authorId,
        role: input.role,
        status: "active",
        archivedAt: null,
      })
      .first();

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
    const changed = await db.orm.public.Announcement.where({
      slug: input.slug,
      authorId,
      termId,
      programId,
      status: "published",
      audienceResolved: true,
      important: input.important,
    }).updateAndCount({ ...content, edited: true });

    return Result.succeed(
      changed === 1 ? { slug: input.slug, label, recipients: [] } : null
    );
  }

  if (input.publishAt !== undefined) {
    const draft = await db.orm.public.Announcement.select("slug").create({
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
      ? await db.orm.public.Announcement.select("id").create({
          ...content,
          authorId,
          slug,
          termId,
          programId,
          scopeType: programId === null ? "system_wide" : "program",
          important: input.important,
          status: "published",
          audienceResolved: true,
        })
      : await db.orm.public.Announcement.select("id")
          .where({ slug, authorId, programId, termId, status: "draft" })
          .updateFirst({ status: "published", audienceResolved: true });

  if (post === null) {
    return Result.succeed(null);
  }

  await db.orm.public.AnnouncementReceipt.createAndCount(
    recipients.map((r) => ({
      userId: r.id,
      announcementId: post.id,
    }))
  );

  return Result.succeed({ slug, label, recipients });
};

const buildPrismaAnnouncementRepository = (db: Database) => {
  const repository = {
    dueBroadcasts: (now) =>
      dbResultCall("read_notices", async () =>
        Result.succeed(
          await db.orm.public.Announcement.select(
            "slug",
            "title",
            "body",
            "important",
            "authorId",
            "scheduledAudience",
            "publishAt"
          )
            .orderBy([(a) => a.publishAt.asc(), (a) => a.id.asc()])
            .limit(25)
            .where((a) =>
              and(
                a.status.eq("draft"),
                a.scheduledAudience.isNotNull(),
                a.publishAt.lte(now),
                a.archivedAt.eq(null)
              )
            )
            .all()
        )
      ),
    claimBroadcast: (row) =>
      dbResultCall("post_notice", async () => {
        const claimed = await db.orm.public.Announcement.where({
          ...row,
          status: "draft",
          archivedAt: null,
        }).updateAndCount({ scheduledAudience: null });

        return Result.succeed(claimed === 1);
      }),
    staffBroadcasts: (input) =>
      dbResultCall("read_notices", async () => {
        const userId = toBigIntId(input.actorId);

        if (userId === null) {
          return Result.succeed([]);
        }

        return Result.succeed(
          await db.orm.public.Announcement.select(
            "slug",
            "title",
            "body",
            "edited",
            "important"
          )
            .orderBy((a) => a.publishAt.desc())
            .where((a) =>
              and(
                a.status.eq("published"),
                a.audienceResolved.eq(true),
                a.scopeType.eq("system_wide"),
                a.announcementReceipts.some((receipt) =>
                  and(
                    receipt.userId.eq(userId),
                    receipt.user.some((user) =>
                      and(
                        user.status.eq("active"),
                        user.role.in(["adviser", "auditor"])
                      )
                    )
                  )
                )
              )
            )
            .all()
        );
      }),
    setBroadcastEmail: (input) =>
      dbResultCall("save_notice", async () => {
        const id = toBigIntId(input.actorId);

        if (id === null) {
          return Result.succeed(false);
        }

        const result = await db.orm.public.User.where((user) =>
          and(
            user.id.eq(id),
            user.status.eq("active"),
            user.role.in(["student", "adviser", "auditor", "admin"])
          )
        ).updateAndCount({ announcementEmail: input.enabled });

        return Result.succeed(result === 1);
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
            : await db.orm.public.AdviserAssignment.select(
                "slug",
                "termId",
                "programId"
              )
                .where((row) =>
                  and(
                    row.adviserId.eq(authorId),
                    row.status.eq("active"),
                    row.revokedAt.eq(null),
                    row.programId.isNotNull(),
                    row.sectionId.eq(null),
                    row.yearLevel.eq(null)
                  )
                )
                .include("program", (program) => program.select("abbreviation"))
                .include("term", (term) => term.select("name"))
                .all();

        const audiences =
          input.role === "admin"
            ? [{ id: "school", label: "School" }]
            : assignments.map((a) => ({
                id: a.slug,
                label: [
                  a.program?.abbreviation,
                  requireRelation(a.term).name,
                ].join(" · "),
              }));

        const rows = await db.orm.public.Announcement.select(
          "slug",
          "title",
          "body",
          "important",
          "edited",
          "termId",
          "programId"
        )
          .orderBy((a) => a.publishAt.desc())
          .where({ authorId, status: "published", audienceResolved: true })
          .all();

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

        const rows = await db.orm.public.AdviserAssignment.select("slug")
          .orderBy((row) => row.createdAt.asc())
          .where((row) =>
            and(
              row.adviserId.eq(adviserId),
              row.revokedAt.eq(null),
              row.sectionId.isNotNull(),
              row.status.eq("active")
            )
          )
          .all();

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

        const scopeResult = await adviserAnnouncementScope(db, adviserId);

        if (Result.isFailure(scopeResult)) {
          return Result.fail(scopeResult.failure);
        }

        const scope = scopeResult.success;

        if (scope === null) {
          return Result.succeed<AnnouncementRow[]>([]);
        }

        const records = await rowQuery(db).where(scope).all();

        const decodedResult = Result.all(
          records.map((row) =>
            decodeRowResult(announcementRecordSchema, {
              ...row,
              author: requireRelation(row.author),
            })
          )
        );

        if (Result.isFailure(decodedResult)) {
          return Result.fail(decodedResult.failure);
        }

        return await toRows(db, decodedResult.success);
      }),

    listSectionAnnouncements: (input) =>
      dbResultCall("read_notices", async () => {
        const studentId = toBigIntId(input.userId);

        if (studentId === null) {
          return Result.succeed<AnnouncementRow[]>([]);
        }

        const enrollmentRows = await db.orm.public.Enrollment.select(
          "programId",
          "sectionId",
          "termId",
          "yearLevel"
        )
          .where({ status: "enrolled", studentId })
          .all();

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

        const records = await rowQuery(db)
          .where((a) =>
            and(
              a.archivedAt.eq(null),
              or(
                a.audienceResolved.eq(false),
                a.announcementReceipts.some((receipt) =>
                  receipt.userId.eq(studentId)
                )
              ),
              or(a.expiresAt.eq(null), a.expiresAt.gt(input.now)),
              a.publishAt.lte(input.now),
              a.status.eq("published")
            )
          )
          .all();

        const decodedResult = Result.all(
          records.map((row) =>
            decodeRowResult(announcementRecordSchema, {
              ...row,
              author: requireRelation(row.author),
            })
          )
        );

        if (Result.isFailure(decodedResult)) {
          return Result.fail(decodedResult.failure);
        }

        const visible = decodedResult.success.filter((record) =>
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

        const createdRow = await rowQuery(db).create({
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
        });

        const createdResult = decodeRowResult(announcementRecordSchema, {
          ...createdRow,
          author: requireRelation(createdRow.author),
        });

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

        const students = await db.orm.public.Enrollment.select("studentId")
          .where({ sectionId: section.id, status: "enrolled" })
          .include("student", (user) => user.select("email", "id"))
          .all();

        const studentsResult = Result.all(
          students.map((row) =>
            decodeRowResult(studentEnrollmentEmailRowSchema, {
              ...row,
              student: requireRelation(row.student),
            })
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

        const scopeResult = await adviserAnnouncementScope(db, adviserId);

        if (Result.isFailure(scopeResult)) {
          return Result.fail(scopeResult.failure);
        }

        const scope = scopeResult.success;

        if (scope === null) {
          return Result.succeed<AnnouncementRow | null>(null);
        }

        const record = await rowQuery(db)
          .where({ slug: input.announcementId })
          .where(scope)
          .first();

        if (record === null) {
          return Result.succeed<AnnouncementRow | null>(null);
        }

        const decoded = decodeRowResult(announcementRecordSchema, {
          ...record,
          author: requireRelation(record.author),
        });

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const rowsResult = await toRows(db, [decoded.success]);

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

        const updateData = {
          body: input.body,
          expiresAt: input.endsAt,
          title: input.title,
        };

        const update =
          input.requiresAcknowledgment === undefined
            ? updateData
            : {
                ...updateData,
                requiresAcknowledgment: input.requiresAcknowledgment,
              };

        const updatedRow = await rowQuery(db)
          .where({ slug: current.slug })
          .updateFirst(update);

        if (updatedRow === null) {
          throw failWith(notFoundError("notice"));
        }

        const updatedResult = decodeRowResult(announcementRecordSchema, {
          ...updatedRow,
          author: requireRelation(updatedRow.author),
        });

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

          const removedRow = await rowQuery(db)
            .where({ slug: current.slug })
            .updateFirst({
              archiveReason: input.reason,
              archivedAt: now,
              archivedById: actorId,
              status: "archived",
            });

          if (removedRow === null) {
            throw failWith(notFoundError("notice"));
          }

          const removedResult = decodeRowResult(announcementRecordSchema, {
            ...removedRow,
            author: requireRelation(removedRow.author),
          });

          if (Result.isFailure(removedResult)) {
            return Result.fail(removedResult.failure);
          }

          const removed = removedResult.success;

          return await removalOutcome(removed, input);
        });
      }),
  } satisfies Parameters<typeof AnnouncementRepository.of>[0];

  const removalOutcome = async (
    removed: DecodedAnnouncement,
    input: { actorId: string; actorRole: string; reason: string }
  ) => {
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
  };

  return repository;
};

export const createPrismaAnnouncementRepository = () =>
  repositoryOnActiveDatabase(buildPrismaAnnouncementRepository);
