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
  BroadcastAttachmentInput,
  BroadcastFiltersInput,
  BroadcastInput,
  BroadcastOptionsResult,
  BroadcastRow,
} from "@core/modules/placements/application/ports/announcement-repository";
import type { AnnouncementRow } from "@core/modules/placements/domain/announcement";
import { resolveInstitutionId } from "@core/shared/institution";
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

interface BroadcastScope {
  label: string;
  programId: bigint | null;
  scopeType: "program" | "section" | "system_wide" | "term" | "year_level";
  sectionId: bigint | null;
  termId: bigint | null;
  yearLevel: number | null;
}

const audiencePrefixes = ["scheduled:", "published:", "draft:"] as const;

const stripAudiencePrefix = (value: string | null) => {
  if (value === null) {
    return null;
  }

  for (const prefix of audiencePrefixes) {
    if (value.startsWith(prefix)) {
      return value.slice(prefix.length);
    }
  }

  return value;
};

const roleAudienceOf = (audience: string) => {
  if (audience === "role:adviser") {
    return { label: "Advisers", role: "adviser" };
  }

  if (audience === "role:auditor") {
    return { label: "Auditors", role: "auditor" };
  }

  if (audience === "role:student") {
    return { label: "Students", role: "student" };
  }

  return null;
};

const isKnownAdminAudience = (audience: string) =>
  audience === "school" ||
  audience === "students" ||
  roleAudienceOf(audience) !== null;

const termFilterOf = async (db: Database, id: string | null | undefined) => {
  if (id === null || id === undefined || id === "") {
    return { ok: true as const, value: null };
  }

  const numericId = toBigIntId(id);

  const row = await db.orm.public.AcademicTerm.select("id", "name", "slug")
    .where((term) =>
      and(
        numericId === null ? term.slug.eq(id) : term.id.eq(numericId),
        term.archivedAt.eq(null)
      )
    )
    .first();

  return row === null
    ? { ok: false as const }
    : { ok: true as const, value: row };
};

const programFilterOf = async (db: Database, id: string | null | undefined) => {
  if (id === null || id === undefined || id === "") {
    return { ok: true as const, value: null };
  }

  const numericId = toBigIntId(id);

  const row = await db.orm.public.Program.select(
    "abbreviation",
    "id",
    "name",
    "slug"
  )
    .where((program) =>
      and(
        numericId === null ? program.slug.eq(id) : program.id.eq(numericId),
        program.archivedAt.eq(null)
      )
    )
    .first();

  return row === null
    ? { ok: false as const }
    : { ok: true as const, value: row };
};

const sectionFilterOf = async (db: Database, id: string | null | undefined) => {
  if (id === null || id === undefined || id === "") {
    return { ok: true as const, value: null };
  }

  const numericId = toBigIntId(id);

  const row = await db.orm.public.Section.select(
    "generatedName",
    "id",
    "programId",
    "slug",
    "termId",
    "yearLevel"
  )
    .where((section) =>
      and(
        numericId === null ? section.slug.eq(id) : section.id.eq(numericId),
        section.archivedAt.eq(null)
      )
    )
    .first();

  return row === null
    ? { ok: false as const }
    : { ok: true as const, value: row };
};

const studentScopeType = (input: {
  programId: bigint | null;
  sectionId: bigint | null;
  termId: bigint | null;
  yearLevel: number | null;
}) => {
  if (input.sectionId !== null) {
    return "section" as const;
  }

  if (input.yearLevel !== null) {
    return "year_level" as const;
  }

  if (input.programId !== null) {
    return "program" as const;
  }

  if (input.termId !== null) {
    return "term" as const;
  }

  return "system_wide" as const;
};

const studentScopeLabel = (input: {
  programLabel: string | null;
  sectionLabel: string | null;
  termLabel: string | null;
  yearLevel: number | null;
}) => {
  const parts = ["Students"];

  if (input.termLabel !== null && input.termLabel !== "") {
    parts.push(input.termLabel);
  }

  if (input.programLabel !== null && input.programLabel !== "") {
    parts.push(input.programLabel);
  }

  if (input.yearLevel !== null) {
    parts.push(`Year ${input.yearLevel}`);
  }

  if (input.sectionLabel !== null && input.sectionLabel !== "") {
    parts.push(input.sectionLabel);
  }

  return parts.length === 1 ? "Students · All" : parts.join(" · ");
};

interface StudentFilterValues {
  programId?: string | undefined;
  sectionId?: string | undefined;
  termId?: string | undefined;
  yearLevel?: number | undefined;
}

const filterIdsOf = (input: {
  filters: StudentFilterValues | undefined;
  program: Awaited<ReturnType<typeof programFilterOf>>;
  section: Awaited<ReturnType<typeof sectionFilterOf>>;
  term: Awaited<ReturnType<typeof termFilterOf>>;
}) => {
  const sectionRow = input.section.value ?? null;
  const termRow = input.term.value ?? null;
  const programRow = input.program.value ?? null;
  let termId: bigint | null = null;
  let programId: bigint | null = null;
  let yearLevel: number | null = null;
  let sectionId: bigint | null = null;

  if (sectionRow !== null) {
    const {
      id,
      programId: sectionProgramId,
      termId: sectionTermId,
      yearLevel: sectionYearLevel,
    } = sectionRow;

    termId = sectionTermId;
    programId = sectionProgramId;
    yearLevel = sectionYearLevel;
    sectionId = id;
  }

  if (termId === null && termRow !== null) {
    termId = termRow.id;
  }

  if (programId === null && programRow !== null) {
    programId = programRow.id;
  }

  const filterYearLevel = input.filters?.yearLevel;

  if (yearLevel === null && filterYearLevel !== undefined) {
    yearLevel = filterYearLevel;
  }

  const termLabel = termRow === null ? null : termRow.name;
  const programLabel = programRow === null ? null : programRow.abbreviation;
  const sectionLabel = sectionRow === null ? null : sectionRow.generatedName;

  return {
    label: studentScopeLabel({
      programLabel,
      sectionLabel,
      termLabel,
      yearLevel,
    }),
    programId,
    sectionId,
    termId,
    yearLevel,
  };
};

const resolveStudentBroadcastScope = async (
  db: Database,
  filters: BroadcastFiltersInput | undefined
) => {
  const term = await termFilterOf(db, filters?.termId);
  const program = await programFilterOf(db, filters?.programId);
  const section = await sectionFilterOf(db, filters?.sectionId);

  if (!term.ok || !program.ok || !section.ok) {
    return null;
  }

  const values = filterIdsOf({ filters, program, section, term });

  return {
    ...values,
    scopeType: studentScopeType(values),
  } satisfies BroadcastScope;
};

const resolveBroadcast = async (
  db: Database,
  input: {
    audience: string;
    filters?: BroadcastFiltersInput | undefined;
    role: string;
  },
  authorId: bigint
) => {
  if (input.role === "admin") {
    if (input.audience === "school") {
      return {
        label: "School",
        programId: null,
        scopeType: "system_wide",
        sectionId: null,
        termId: null,
        yearLevel: null,
      } satisfies BroadcastScope;
    }

    const roleAudience = roleAudienceOf(input.audience);

    if (roleAudience !== null) {
      return {
        label: roleAudience.label,
        programId: null,
        scopeType: "system_wide",
        sectionId: null,
        termId: null,
        yearLevel: null,
      } satisfies BroadcastScope;
    }

    if (input.audience === "students") {
      return await resolveStudentBroadcastScope(db, input.filters);
    }

    return null;
  }

  const assignment = await db.orm.public.AdviserAssignment.select(
    "termId",
    "programId"
  )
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

  if (assignment === null || assignment.programId === null) {
    return null;
  }

  return {
    label: assignment.program?.abbreviation ?? "Program",
    programId: assignment.programId,
    scopeType: "program",
    sectionId: null,
    termId: assignment.termId,
    yearLevel: null,
  } satisfies BroadcastScope;
};

const broadcastRecipients = async (
  db: Database,
  institutionId: bigint,
  authorId: bigint,
  input: { audience: string; role: string },
  scope: BroadcastScope
) =>
  await db.orm.public.User.select("id", "email", "announcementEmail")
    .where((user) => {
      const studentMatches = user.enrollments.some((enrollment) =>
        and(
          enrollment.status.eq("enrolled"),
          ...(scope.termId === null
            ? []
            : [enrollment.termId.eq(scope.termId)]),
          ...(scope.programId === null
            ? []
            : [enrollment.programId.eq(scope.programId)]),
          ...(scope.yearLevel === null
            ? []
            : [enrollment.yearLevel.eq(scope.yearLevel)]),
          ...(scope.sectionId === null
            ? []
            : [enrollment.sectionId.eq(scope.sectionId)])
        )
      );

      const base = and(
        user.institutionId.eq(institutionId),
        user.status.eq("active"),
        user.archivedAt.eq(null),
        user.id.neq(authorId)
      );

      if (input.role !== "admin") {
        return and(base, user.role.eq("student"), studentMatches);
      }

      if (input.audience === "school") {
        return and(
          base,
          or(
            and(user.role.eq("student"), studentMatches),
            user.role.eq("adviser"),
            user.role.eq("auditor")
          )
        );
      }

      if (input.audience === "students" || input.audience === "role:student") {
        return and(base, user.role.eq("student"), studentMatches);
      }

      if (input.audience === "role:adviser") {
        return and(base, user.role.eq("adviser"));
      }

      if (input.audience === "role:auditor") {
        return and(base, user.role.eq("auditor"));
      }

      return and(base, user.role.eq("adviser"));
    })
    .all();

const createBroadcastFiles = async (
  db: Database,
  announcementId: bigint,
  authorId: bigint,
  attachments: readonly BroadcastAttachmentInput[] | undefined
) =>
  await Promise.all(
    (attachments ?? []).map(async (attachment) => {
      const created = await db.orm.public.File.select("id").create({
        mimeType: attachment.mimeType,
        originalFilename: attachment.fileName,
        sizeBytes: BigInt(attachment.sizeBytes),
        slug: randomUUID(),
        storageKey: attachment.storageKey,
        uploadedById: authorId,
      });

      await db.orm.public.AnnouncementFile.create({
        announcementId,
        fileId: created.id,
      });
    })
  );

const scopeData = (scope: BroadcastScope) => ({
  programId: scope.programId,
  scopeType: scope.scopeType,
  sectionId: scope.sectionId,
  termId: scope.termId,
  yearLevel: scope.yearLevel,
});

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

    if (author === null) {
      return Result.succeed(null);
    }

    const institutionId = await resolveInstitutionId(db, author);

    if (institutionId === null) {
      return Result.succeed(null);
    }

    const scope = await resolveBroadcast(db, input, authorId);

    if (scope === null) {
      return Result.succeed(null);
    }

    return await storeBroadcast(db, input, scope, authorId, institutionId);
  });

const createPublishedBroadcast = async (
  db: Database,
  input: BroadcastInput,
  scope: BroadcastScope,
  authorId: bigint,
  institutionId: bigint,
  now: Date,
  scheduledSlug?: string
) => {
  const recipients = await broadcastRecipients(
    db,
    institutionId,
    authorId,
    input,
    scope
  );

  const slug: string = scheduledSlug ?? input.scheduledSlug ?? randomUUID();

  const content = {
    ...scopeData(scope),
    audienceResolved: true,
    body: input.body,
    important: input.important,
    publishAt: now,
    scheduledAudience: `published:${input.audience}`,
    status: "published" as const,
    title: input.title,
  };

  const post =
    scheduledSlug === undefined
      ? await db.orm.public.Announcement.select("id").create({
          ...content,
          authorId,
          slug,
        })
      : await db.orm.public.Announcement.select("id")
          .where({ authorId, slug, status: "draft" })
          .updateFirst(content);

  if (post === null) {
    return null;
  }

  await db.orm.public.AnnouncementReceipt.createAndCount(
    recipients.map((recipient) => ({
      announcementId: post.id,
      userId: recipient.id,
    }))
  );
  await createBroadcastFiles(db, post.id, authorId, input.attachments);

  return { label: scope.label, recipients, slug };
};

const storeBroadcast = async (
  db: Database,
  input: BroadcastInput,
  scope: BroadcastScope,
  authorId: bigint,
  institutionId: bigint
) => {
  const now = new Date();

  const content = {
    body: input.body,
    important: input.important,
    title: input.title,
    ...scopeData(scope),
  };

  if (input.scheduledSlug !== undefined) {
    const published = await createPublishedBroadcast(
      db,
      input,
      scope,
      authorId,
      institutionId,
      now,
      input.scheduledSlug
    );

    return Result.succeed(published);
  }

  if (input.slug !== undefined) {
    const existing = await db.orm.public.Announcement.where({
      authorId,
      slug: input.slug,
    })
      .select("id", "status")
      .first();

    if (existing === null || existing.status === "archived") {
      return Result.succeed(null);
    }

    if (existing.status === "published") {
      await db.orm.public.Announcement.where({ id: existing.id }).updateFirst({
        ...content,
        edited: true,
        scheduledAudience: `published:${input.audience}`,
        updatedAt: now,
      });
      await createBroadcastFiles(db, existing.id, authorId, input.attachments);

      return Result.succeed({
        label: scope.label,
        recipients: [],
        slug: input.slug,
      });
    }

    if (input.draft === true) {
      await db.orm.public.Announcement.where({ id: existing.id }).updateFirst({
        ...content,
        audienceResolved: false,
        scheduledAudience: `draft:${input.audience}`,
        status: "draft",
        updatedAt: now,
      });
      await createBroadcastFiles(db, existing.id, authorId, input.attachments);

      return Result.succeed({
        label: scope.label,
        recipients: [],
        slug: input.slug,
      });
    }

    if (input.publishAt !== undefined) {
      await db.orm.public.Announcement.where({ id: existing.id }).updateFirst({
        ...content,
        audienceResolved: false,
        publishAt: input.publishAt,
        scheduledAudience: `scheduled:${input.audience}`,
        status: "draft",
        updatedAt: now,
      });
      await createBroadcastFiles(db, existing.id, authorId, input.attachments);

      return Result.succeed({
        label: scope.label,
        recipients: [],
        slug: input.slug,
      });
    }

    const published = await createPublishedBroadcast(
      db,
      { ...input, scheduledSlug: input.slug },
      scope,
      authorId,
      institutionId,
      now,
      input.slug
    );

    return Result.succeed(published);
  }

  if (input.draft === true) {
    const created = await db.orm.public.Announcement.select(
      "id",
      "slug"
    ).create({
      ...content,
      authorId,
      audienceResolved: false,
      publishAt: now,
      scheduledAudience: `draft:${input.audience}`,
      slug: randomUUID(),
      status: "draft",
    });

    await createBroadcastFiles(db, created.id, authorId, input.attachments);

    return Result.succeed({
      label: scope.label,
      recipients: [],
      slug: created.slug,
    });
  }

  if (input.publishAt !== undefined) {
    const draft = await db.orm.public.Announcement.select("id", "slug").create({
      ...content,
      authorId,
      audienceResolved: false,
      publishAt: input.publishAt,
      scheduledAudience: `scheduled:${input.audience}`,
      slug: randomUUID(),
      status: "draft",
    });

    await createBroadcastFiles(db, draft.id, authorId, input.attachments);

    return Result.succeed({
      label: scope.label,
      recipients: [],
      slug: draft.slug,
    });
  }

  const published = await createPublishedBroadcast(
    db,
    input,
    scope,
    authorId,
    institutionId,
    now
  );

  return Result.succeed(published);
};

const adminAudienceOptions = [
  { id: "school", label: "Entire school" },
  { id: "students", label: "Students with filters" },
  { id: "role:student", label: "Students only" },
  { id: "role:adviser", label: "Advisers only" },
  { id: "role:auditor", label: "Auditors only" },
];

const adminAudienceLabelOf = (
  audience: string,
  row: {
    program: { abbreviation: string } | null;
    section: { generatedName: string } | null;
    term: { name: string } | null;
    yearLevel: number | null;
  }
) => {
  if (audience === "students") {
    return studentScopeLabel({
      programLabel: row.program?.abbreviation ?? null,
      sectionLabel: row.section?.generatedName ?? null,
      termLabel: row.term?.name ?? null,
      yearLevel: row.yearLevel,
    });
  }

  return (
    adminAudienceOptions.find((option) => option.id === audience)?.label ??
    roleAudienceOf(audience)?.label ??
    "Entire school"
  );
};

interface BroadcastOptionRow {
  announcementFiles: {
    file: { originalFilename: string; sizeBytes: bigint; slug: string } | null;
  }[];
  archiveReason: string | null;
  archivedAt: Date | null;
  body: string;
  edited: boolean;
  important: boolean;
  program: { abbreviation: string; slug: string } | null;
  programId: bigint | null;
  publishAt: Date;
  scheduledAudience: string | null;
  scopeType: string;
  section: { generatedName: string; slug: string } | null;
  sectionId: bigint | null;
  slug: string;
  status: "archived" | "draft" | "published";
  term: { name: string; slug: string } | null;
  termId: bigint | null;
  title: string;
  yearLevel: number | null;
}

const rowAudienceOf = (input: {
  assignments: readonly {
    programId: bigint | null;
    slug: string;
    termId: bigint;
  }[];
  assignmentSlugs: ReadonlySet<string>;
  role: string;
  row: {
    programId: bigint | null;
    scheduledAudience: string | null;
    scopeType: string;
    termId: bigint | null;
  };
}) => {
  const stored = stripAudiencePrefix(input.row.scheduledAudience);

  if (input.role === "admin") {
    if (stored !== null && isKnownAdminAudience(stored)) {
      return stored;
    }

    return input.row.scopeType === "system_wide" ? "school" : "students";
  }

  if (stored !== null && input.assignmentSlugs.has(stored)) {
    return stored;
  }

  return (
    input.assignments.find(
      (assignment) =>
        assignment.termId === input.row.termId &&
        assignment.programId === input.row.programId
    )?.slug ?? null
  );
};

const broadcastRowOf = (input: {
  assignmentBySlug: ReadonlyMap<string, string>;
  assignments: readonly {
    programId: bigint | null;
    slug: string;
    termId: bigint;
  }[];
  role: string;
  row: BroadcastOptionRow;
}) => {
  const audience = rowAudienceOf({
    assignmentSlugs: new Set(input.assignmentBySlug.keys()),
    assignments: input.assignments,
    role: input.role,
    row: input.row,
  });

  if (
    audience === null ||
    (input.role !== "admin" && !input.assignmentBySlug.has(audience))
  ) {
    return null;
  }

  const files = input.row.announcementFiles.flatMap((link) =>
    link.file === null
      ? []
      : [
          {
            fileName: link.file.originalFilename,
            fileSlug: link.file.slug,
            sizeBytes: Number(link.file.sizeBytes),
          },
        ]
  );

  return {
    archiveReason: input.row.archiveReason,
    archivedAt: input.row.archivedAt?.toISOString() ?? null,
    audience,
    audienceLabel:
      input.role === "admin"
        ? adminAudienceLabelOf(audience, input.row)
        : (input.assignmentBySlug.get(audience) ?? "Program"),
    body: input.row.body,
    edited: input.row.edited,
    files,
    important: input.row.important,
    programId: input.row.program?.slug ?? null,
    publishAt: input.row.publishAt.toISOString(),
    sectionId: input.row.section?.slug ?? null,
    slug: input.row.slug,
    status: input.row.status,
    termId: input.row.term?.slug ?? null,
    title: input.row.title,
    yearLevel: input.row.yearLevel,
  } satisfies BroadcastRow;
};

const buildPrismaAnnouncementRepository = (db: Database) => {
  const repository = {
    dueBroadcasts: (now) =>
      dbResultCall("read_notices", async () => {
        const rows = await db.orm.public.Announcement.select(
          "slug",
          "title",
          "body",
          "important",
          "authorId",
          "scheduledAudience",
          "publishAt",
          "yearLevel",
          "programId",
          "sectionId",
          "termId"
        )
          .orderBy([(a) => a.publishAt.asc(), (a) => a.id.asc()])
          .limit(100)
          .where((a) =>
            and(
              a.status.eq("draft"),
              a.scheduledAudience.isNotNull(),
              a.publishAt.lte(now),
              a.archivedAt.eq(null)
            )
          )
          .all();

        return Result.succeed(
          rows
            .filter(
              (row) => !(row.scheduledAudience ?? "").startsWith("draft:")
            )
            .slice(0, 25)
        );
      }),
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
          const empty: BroadcastOptionsResult = {
            archived: [],
            audiences: [],
            drafts: [],
            filterOptions: { programs: [], sections: [], terms: [] },
            posts: [],
            scheduled: [],
          };

          return Result.succeed(empty);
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
            ? adminAudienceOptions
            : assignments.map((assignment) => ({
                id: assignment.slug,
                label: [
                  assignment.program?.abbreviation,
                  requireRelation(assignment.term).name,
                ].join(" · "),
              }));

        const assignmentBySlug = new Map<string, string>(
          assignments.map((assignment) => [
            String(assignment.slug),
            [
              assignment.program?.abbreviation,
              requireRelation(assignment.term).name,
            ].join(" · "),
          ])
        );

        const rows = await db.orm.public.Announcement.select(
          "archiveReason",
          "archivedAt",
          "body",
          "edited",
          "important",
          "programId",
          "publishAt",
          "scheduledAudience",
          "scopeType",
          "sectionId",
          "slug",
          "status",
          "termId",
          "title",
          "yearLevel"
        )
          .orderBy((a) => a.publishAt.desc())
          .where({ authorId })
          .include("announcementFiles", (link) =>
            link
              .orderBy((l) => l.createdAt.asc())
              .include("file", (file) =>
                file.select("originalFilename", "sizeBytes", "slug")
              )
          )
          .include("program", (program) =>
            program.select("abbreviation", "slug")
          )
          .include("section", (section) =>
            section.select("generatedName", "slug")
          )
          .include("term", (term) => term.select("name", "slug"))
          .all();

        const mappedRows = rows.flatMap((row) => {
          const mapped = broadcastRowOf({
            assignmentBySlug,
            assignments,
            role: input.role,
            row,
          });

          return mapped === null ? [] : [mapped];
        });

        const filterOptions =
          input.role === "admin"
            ? await (async () => {
                const [terms, programs, sections] = await Promise.all([
                  db.orm.public.AcademicTerm.select("name", "slug")
                    .where({ archivedAt: null })
                    .orderBy((term) => term.name.asc())
                    .all(),
                  db.orm.public.Program.select("abbreviation", "name", "slug")
                    .where({ archivedAt: null })
                    .orderBy((program) => program.abbreviation.asc())
                    .all(),
                  db.orm.public.Section.select(
                    "generatedName",
                    "programId",
                    "slug",
                    "termId",
                    "yearLevel"
                  )
                    .where({ archivedAt: null, status: "active" })
                    .include("program", (program) => program.select("slug"))
                    .include("term", (term) => term.select("slug"))
                    .orderBy((section) => section.generatedName.asc())
                    .all(),
                ]);

                return {
                  programs: programs.map((program) => ({
                    id: program.slug,
                    label: `${program.abbreviation} · ${program.name}`,
                  })),
                  sections: sections.flatMap((section) =>
                    section.program === null || section.term === null
                      ? []
                      : [
                          {
                            id: section.slug,
                            label: section.generatedName,
                            programId: section.program.slug,
                            termId: section.term.slug,
                            yearLevel: section.yearLevel,
                          },
                        ]
                  ),
                  terms: terms.map((term) => ({
                    id: term.slug,
                    label: term.name,
                  })),
                };
              })()
            : { programs: [], sections: [], terms: [] };

        const scheduledSlugs = new Set(
          rows
            .filter((row) =>
              (row.scheduledAudience ?? "").startsWith("scheduled:")
            )
            .map((row) => String(row.slug))
        );

        const draftRows = mappedRows.filter(
          (row) => row.status === "draft" && !scheduledSlugs.has(row.slug)
        );

        const scheduledRows = mappedRows.filter(
          (row) => row.status === "draft" && scheduledSlugs.has(row.slug)
        );

        const result: BroadcastOptionsResult = {
          archived: mappedRows.filter((row) => row.status === "archived"),
          audiences,
          drafts: draftRows,
          filterOptions,
          posts: mappedRows.filter((row) => row.status === "published"),
          scheduled: scheduledRows,
        };

        return Result.succeed(result);
      }),
    archiveBroadcast: (input) =>
      dbResultCall("post_notice", async () => {
        const authorId = toBigIntId(input.actorId);

        if (authorId === null) {
          return Result.succeed(false);
        }

        const changed = await db.orm.public.Announcement.where((announcement) =>
          and(
            announcement.authorId.eq(authorId),
            announcement.slug.eq(input.slug),
            announcement.status.neq("archived")
          )
        ).updateAndCount({
          archiveReason: input.reason,
          archivedAt: new Date(),
          archivedById: authorId,
          status: "archived",
          updatedAt: new Date(),
        });

        return Result.succeed(changed === 1);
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
