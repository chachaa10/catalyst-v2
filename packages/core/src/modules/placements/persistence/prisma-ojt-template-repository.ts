import { randomUUID } from "node:crypto";

import type { Database, DatabaseClient, ResultType } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import {
  placementNotFoundError,
  placementValidationError,
} from "@core/modules/placements/application/placement-errors";
import type { PlacementError } from "@core/modules/placements/application/placement-errors";
import { toPlacementWriteOutcome } from "@core/modules/placements/application/placement-writes";
import type { OjtTemplateRepository as OjtTemplateRepositoryService } from "@core/modules/placements/application/ports/ojt-template-repository";
import type {
  OjtTemplateKind,
  OjtTemplateVariant,
} from "@core/modules/placements/domain/ojt-template";
import {
  isOjtTemplateKind,
  isOjtTemplateVariant,
  nextTemplateVersion,
  normalizedTemplateVariant,
  ojtTemplateKinds,
} from "@core/modules/placements/domain/ojt-template";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, Result, Schema } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  assignmentResolvedSectionLookupSchema,
  assignmentSectionSlugRowSchema,
  enrollmentSectionRowSchema,
  resolvedSectionSchema,
  slugRowSchema,
  templateFileRowSchema,
  templateRequirementRowSchema,
  versionNoRowSchema,
} from "./placements-row-schemas";

const templateRecordSchema = Schema.Struct({
  createdAt: Schema.Date,
  file: Schema.NullOr(
    Schema.Struct({
      mimeType: Schema.String,
      originalFilename: Schema.String,
      scanStatus: Schema.Literals(["pending", "clean", "infected"]),
      sizeBytes: Schema.BigInt,
      slug: Schema.String,
      storageKey: Schema.String,
    })
  ),
  requirement: Schema.NullOr(
    Schema.Struct({
      instructions: Schema.NullOr(Schema.String),
      scopeSectionId: Schema.NullOr(Schema.BigInt),
      slug: Schema.String,
    })
  ),
  requirementId: Schema.BigInt,
  slug: Schema.String,
  variant: Schema.NullOr(Schema.String),
  versionNo: Schema.Finite,
});

type OjtTemplateRepositoryContract = Parameters<
  typeof OjtTemplateRepositoryService.of
>[0];

type PublishInput = Parameters<
  OjtTemplateRepositoryContract["publishTemplate"]
>[0];

type TransactionClient = DatabaseClient;

type Client = DatabaseClient;

const requireRelation = <T>(value: T | null) => {
  if (value === null) {
    throw failWith(notFoundError("template"));
  }

  return value;
};

const failWith = (failure: PlacementError) => failure;

const notFoundError = placementNotFoundError;
const validationError = placementValidationError;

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

interface KindRequirement {
  name: string;
  slug: string;
  stage: "completion" | "during" | "pre_deployment";
}

const kindRequirements: Record<OjtTemplateKind, KindRequirement> = {
  apprentice_ledger: { name: "Ledger", slug: "ledger", stage: "during" },
  company_acceptance: {
    name: "Company Acceptance Form",
    slug: "company-acceptance-form",
    stage: "pre_deployment",
  },
  endorsement_letter: {
    name: "Endorsement Letter",
    slug: "endorsement-letter",
    stage: "pre_deployment",
  },
  memorandum_of_agreement: {
    name: "Memorandum of Agreement (MOA)",
    slug: "moa",
    stage: "pre_deployment",
  },
  performance_evaluation_form: {
    name: "Performance Evaluation Form",
    slug: "performance-evaluation-form",
    stage: "completion",
  },
  statement_of_co_responsibility: {
    name: "Statement of Co-Responsibility (SCR)",
    slug: "scr",
    stage: "pre_deployment",
  },
  weekly_accomplishment_report: {
    name: "Weekly Accomplishment Report",
    slug: "weekly-accomplishment-report",
    stage: "during",
  },
};

const kindForRequirementSlug = (slug: string) => {
  for (const kind of ojtTemplateKinds) {
    const base = kindRequirements[kind].slug;

    if (slug === base || slug.startsWith(`${base}-`)) {
      return kind;
    }
  }

  return null;
};

const baseSlugs = Object.values(kindRequirements).map((row) => row.slug);

const scanStatusToDomain = (status: string) =>
  status === "clean" ? "ready" : status;

interface ResolvedSection {
  id: bigint;
  programId: bigint;
  slug: string;
  termId: bigint;
  yearLevel: number;
}

const sectionQuery = (client: DatabaseClient) =>
  client.orm.public.Section.select(
    "id",
    "programId",
    "slug",
    "termId",
    "yearLevel"
  );

const resolveSection = async (client: Client, sectionCourseId: string) => {
  const assignment = await client.orm.public.AdviserAssignment.select(
    "adviserId",
    "sectionId"
  )
    .where({ slug: sectionCourseId, status: "active" })
    .include("section", (section) =>
      section.select("id", "programId", "slug", "termId", "yearLevel")
    )
    .first();

  if (assignment !== null && assignment.sectionId !== null) {
    return Result.map(
      decodeRowResult(assignmentResolvedSectionLookupSchema, {
        ...assignment,
        section: requireRelation(assignment.section),
      }),
      (decoded) => decoded.section
    );
  }

  const section = await sectionQuery(client)
    .where({ slug: sectionCourseId })
    .first();

  return section === null
    ? Result.succeed<ResolvedSection | null>(null)
    : decodeRowResult(resolvedSectionSchema, section);
};

const resolveSectionIds = async (
  client: Client,
  sectionCourseIds: readonly string[]
) => {
  const sections = await Promise.all(
    sectionCourseIds.map(async (id) => await resolveSection(client, id))
  );

  return Result.map(Result.all(sections), (resolved) => [
    ...new Set(
      resolved.flatMap((section) => (section === null ? [] : [section.id]))
    ),
  ]);
};

const templateQuery = (client: DatabaseClient) =>
  client.orm.public.RequirementTemplate.select(
    "createdAt",
    "requirementId",
    "slug",
    "variant",
    "versionNo"
  )
    .include("file", (file) =>
      file.select(
        "mimeType",
        "originalFilename",
        "scanStatus",
        "sizeBytes",
        "slug",
        "storageKey"
      )
    )
    .include("requirement", (requirement) =>
      requirement.select("instructions", "scopeSectionId", "slug")
    );

type TemplateRecord = ResultType<ReturnType<typeof templateQuery>>;

type DecodedTemplate = Schema.Schema.Type<typeof templateRecordSchema>;

const toRow = (
  recordInput: TemplateRecord,
  kind: OjtTemplateKind,
  variant: OjtTemplateVariant | null = normalizedTemplateVariant(
    kind,
    recordInput.variant
  )
) =>
  Result.map(decodeRowResult(templateRecordSchema, recordInput), (record) => {
    const file = requireRelation(record.file);
    const requirement = requireRelation(record.requirement);

    return {
      document: {
        documentId: file.slug,
        fileName: file.originalFilename,
        sizeBytes: Number(file.sizeBytes),
      },
      instructions: requirement.instructions ?? "",
      kind,
      publishedAt: record.createdAt.toISOString(),
      variant,
      version: record.versionNo,
    };
  });

const toRowFromDecoded = (
  record: DecodedTemplate,
  kind: OjtTemplateKind,
  variant: OjtTemplateVariant | null
) => {
  const file = requireRelation(record.file);
  const requirement = requireRelation(record.requirement);

  return Result.succeed({
    document: {
      documentId: file.slug,
      fileName: file.originalFilename,
      sizeBytes: Number(file.sizeBytes),
    },
    instructions: requirement.instructions ?? "",
    kind,
    publishedAt: record.createdAt.toISOString(),
    variant,
    version: record.versionNo,
  });
};

const toFile = (recordInput: TemplateRecord, kind: OjtTemplateKind) =>
  Result.flatMap(
    decodeRowResult(templateRecordSchema, recordInput),
    (record) => {
      const file = requireRelation(record.file);

      return Result.map(toRow(recordInput, kind), (row) => ({
        ...row,
        declaredType: file.mimeType,
        documentId: file.slug,
        scanStatus: scanStatusToDomain(file.scanStatus),
        storageKey: file.storageKey,
      }));
    }
  );

const preferTemplate = (
  candidate: DecodedTemplate,
  current: DecodedTemplate
) => {
  const scoped = requireRelation(candidate.requirement).scopeSectionId !== null;

  if (
    scoped !==
    (requireRelation(current.requirement).scopeSectionId !== null)
  ) {
    return scoped;
  }

  return candidate.createdAt.getTime() === current.createdAt.getTime()
    ? candidate.requirementId > current.requirementId
    : candidate.createdAt > current.createdAt;
};

interface LatestTemplateEntry {
  kind: OjtTemplateKind;
  record: DecodedTemplate;
  raw: TemplateRecord;
  variant: OjtTemplateVariant | null;
}

const latestTemplateEntries = (
  records: readonly DecodedTemplate[],
  entries: readonly { decoded: DecodedTemplate; raw: TemplateRecord }[]
) => {
  const latest = new Map<string, LatestTemplateEntry>();

  for (const record of records) {
    const kind = kindForRequirementSlug(
      requireRelation(record.requirement).slug
    );

    if (kind === null) {
      continue;
    }

    const variant = normalizedTemplateVariant(kind, record.variant);
    const key = `${record.requirementId.toString()}:${variant ?? ""}`;
    const current = latest.get(key);

    if (current === undefined || record.versionNo > current.record.versionNo) {
      const raw = entries.find(
        (entry) =>
          entry.decoded.requirementId === record.requirementId &&
          entry.decoded.versionNo === record.versionNo
      )?.raw;

      if (raw === undefined) {
        continue;
      }

      latest.set(key, { kind, record, variant, raw });
    }
  }

  return latest;
};

const latestTemplates = (recordsInput: TemplateRecord[]) =>
  Result.map(
    Result.all(
      recordsInput.map((row) =>
        Result.all({
          decoded: decodeRowResult(templateRecordSchema, row),
          raw: Result.succeed(row),
        })
      )
    ),
    (entries) => {
      const records = entries.map((entry) => entry.decoded);

      const latest = latestTemplateEntries(records, entries);

      const selected: typeof latest = new Map();

      for (const entry of latest.values()) {
        const key = `${entry.kind}:${entry.variant ?? ""}`;
        const current = selected.get(key);

        if (
          current === undefined ||
          preferTemplate(entry.record, current.record)
        ) {
          selected.set(key, entry);
        }
      }

      return [...selected.values()];
    }
  );

const requirePublishable = async (
  client: TransactionClient,
  input: PublishInput
) => {
  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    throw failWith(notFoundError("section_course"));
  }

  const assignment = await client.orm.public.AdviserAssignment.select(
    "adviserId",
    "sectionId"
  )
    .where({ slug: input.sectionCourseId, status: "active" })
    .include("section", (section) =>
      section.select("id", "programId", "slug", "termId", "yearLevel")
    )
    .first();

  if (assignment !== null && assignment.sectionId !== null) {
    const decodedResult = decodeRowResult(
      assignmentResolvedSectionLookupSchema,
      { ...assignment, section: requireRelation(assignment.section) }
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

  const sectionRow = await sectionQuery(client)
    .where({ slug: input.sectionCourseId })
    .first();

  if (sectionRow === null) {
    throw failWith(notFoundError("section_course"));
  }

  const sectionResult = decodeRowResult(resolvedSectionSchema, sectionRow);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;

  const owned = await client.orm.public.AdviserAssignment.select("id")
    .where({ adviserId: actorId, sectionId: section.id, status: "active" })
    .first();

  if (owned === null) {
    throw failWith(notFoundError("section_course"));
  }

  return Result.succeed(section);
};

const requirementFor = async (
  tx: TransactionClient,
  input: PublishInput,
  section: ResolvedSection,
  actorId: bigint
) => {
  const definition = kindRequirements[input.kind];

  const existing = await tx.orm.public.Requirement.select(
    "id",
    "slug",
    "versionNo"
  )
    .orderBy((r) => r.versionNo.desc())
    .where((r) =>
      and(
        r.isCurrent.eq(true),
        r.scopeSectionId.eq(section.id),
        r.slug.like(`${definition.slug}%`),
        r.status.eq("active")
      )
    )
    .first();

  if (existing !== null) {
    const decodedResult = decodeRowResult(
      templateRequirementRowSchema,
      existing
    );

    if (Result.isFailure(decodedResult)) {
      return Result.fail(decodedResult.failure);
    }

    const decoded = decodedResult.success;

    await tx.orm.public.Requirement.where({ id: decoded.id }).updateFirst({
      instructions: input.instructions,
    });

    return Result.succeed(decoded);
  }

  const created = await tx.orm.public.Requirement.select(
    "id",
    "slug",
    "versionNo"
  ).create({
    createdById: actorId,
    instructions: input.instructions,
    name: definition.name,
    scopeProgramId: section.programId,
    scopeSectionId: section.id,
    scopeTermId: section.termId,
    scopeYearLevel: section.yearLevel,
    slug: `${definition.slug}-${section.slug}`,
    stage: definition.stage,
    status: "active",
  });

  return decodeRowResult(templateRequirementRowSchema, created);
};

const findCurrentTemplateFor = async (
  db: Database,
  input: {
    kind: OjtTemplateKind;
    sectionCourseIds: readonly string[];
    variant?: OjtTemplateVariant | null | undefined;
  }
) => {
  const sectionIdsResult = await resolveSectionIds(db, input.sectionCourseIds);

  if (Result.isFailure(sectionIdsResult)) {
    return Result.fail(sectionIdsResult.failure);
  }

  const sectionIds = sectionIdsResult.success;
  const definition = kindRequirements[input.kind];
  const requestedVariant = normalizedTemplateVariant(input.kind, input.variant);

  const records = await templateQuery(db)
    .orderBy((row) => row.versionNo.desc())
    .where((row) =>
      row.requirement.some((requirement) =>
        and(
          sectionIds.length === 0
            ? requirement.scopeSectionId.eq(null)
            : or(
                requirement.scopeSectionId.in(sectionIds),
                requirement.scopeSectionId.eq(null)
              ),
          requirement.slug.like(`${definition.slug}%`),
          requirement.status.eq("active")
        )
      )
    )
    .all();

  return Result.flatMap(latestTemplates(records), (latest) => {
    const match = latest.find(
      (entry) => entry.kind === input.kind && entry.variant === requestedVariant
    );

    return match === undefined
      ? Result.succeed<Result.Result.Success<ReturnType<typeof toFile>> | null>(
          null
        )
      : toFile(match.raw, match.kind);
  });
};

const listCurrentTemplatesFor = async (
  db: Database,
  input: { sectionCourseIds: readonly string[] }
) => {
  const sectionIdsResult = await resolveSectionIds(db, input.sectionCourseIds);

  if (Result.isFailure(sectionIdsResult)) {
    return Result.fail(sectionIdsResult.failure);
  }

  const sectionIds = sectionIdsResult.success;

  const records = await templateQuery(db)
    .orderBy([(row) => row.requirementId.asc(), (row) => row.versionNo.desc()])
    .where((row) =>
      row.requirement.some((requirement) =>
        and(
          sectionIds.length === 0
            ? requirement.scopeSectionId.eq(null)
            : or(
                requirement.scopeSectionId.in(sectionIds),
                requirement.scopeSectionId.eq(null)
              ),
          or(...baseSlugs.map((slug) => requirement.slug.like(`${slug}%`))),
          requirement.status.eq("active")
        )
      )
    )
    .all();

  return Result.flatMap(latestTemplates(records), (latest) =>
    Result.map(
      Result.all(
        latest.map(({ kind, raw, variant }) => toRow(raw, kind, variant))
      ),
      (rows) =>
        rows.toSorted((left, right) => {
          const kindOrder = left.kind.localeCompare(right.kind);

          return kindOrder === 0
            ? (left.variant ?? "").localeCompare(right.variant ?? "")
            : kindOrder;
        })
    )
  );
};

const publishTemplateTx = async (
  tx: TransactionClient,
  input: PublishInput
) => {
  const sectionResult = await requirePublishable(tx, input);

  if (Result.isFailure(sectionResult)) {
    return Result.fail(sectionResult.failure);
  }

  const section = sectionResult.success;
  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    throw failWith(notFoundError("section_course"));
  }

  const fileRow = await tx.orm.public.File.select("id", "scanStatus")
    .where({ slug: input.documentId })
    .first();

  if (fileRow === null) {
    throw failWith(validationError("template_file_choose_again"));
  }

  const fileResult = decodeRowResult(templateFileRowSchema, fileRow);

  if (Result.isFailure(fileResult)) {
    return Result.fail(fileResult.failure);
  }

  const file = fileResult.success;

  if (file.scanStatus !== "clean") {
    throw failWith(validationError("template_file_not_ready"));
  }

  if (!isOjtTemplateKind(input.kind)) {
    throw failWith(validationError("template_kind_unknown"));
  }

  if (
    input.kind === "endorsement_letter" &&
    input.variant !== null &&
    input.variant !== undefined &&
    !isOjtTemplateVariant(input.variant)
  ) {
    throw failWith(
      validationError("template_kind_unknown", { field: "variant" })
    );
  }

  const variant = normalizedTemplateVariant(input.kind, input.variant);
  const requirementResult = await requirementFor(tx, input, section, actorId);

  if (Result.isFailure(requirementResult)) {
    return Result.fail(requirementResult.failure);
  }

  const requirement = requirementResult.success;

  const currentRow = await tx.orm.public.RequirementTemplate.select("versionNo")
    .orderBy((row) => row.versionNo.desc())
    .where({ requirementId: requirement.id })
    .first();

  const currentResult =
    currentRow === null
      ? Result.succeed<{ versionNo: number } | null>(null)
      : decodeRowResult(versionNoRowSchema, currentRow);

  if (Result.isFailure(currentResult)) {
    return Result.fail(currentResult.failure);
  }

  const current = currentResult.success;

  const createdRow = await templateQuery(tx).create({
    fileId: file.id,
    requirementId: requirement.id,
    slug: randomUUID(),
    uploadedById: actorId,
    variant,
    versionNo: nextTemplateVersion(current?.versionNo ?? null),
  });

  const created = decodeRowResult(templateRecordSchema, createdRow);

  if (Result.isFailure(created)) {
    return Result.fail(created.failure);
  }

  const record = created.success;

  return Result.map(toRowFromDecoded(record, input.kind, variant), (template) =>
    toPlacementWriteOutcome(template, {
      audits: [
        {
          action: "ojt_template.publish",
          actorId: input.actorId,
          actorRole: input.actorRole,
          metadata: {
            documentId: input.documentId,
            kind: input.kind,
            previousVersion: current?.versionNo ?? null,
            variant,
            version: record.versionNo,
          },
          outcome: "done",
          targetId: record.slug,
          targetType: "requirement_template",
        },
      ],
      notices: [],
      representativeNotices: [],
    })
  );
};

const adviserSectionCourseIdsFor = async (db: Database, userId: bigint) => {
  const rows = await db.orm.public.AdviserAssignment.select("slug")
    .orderBy((row) => row.createdAt.asc())
    .where((row) =>
      and(
        row.adviserId.eq(userId),
        row.sectionId.isNotNull(),
        row.status.eq("active")
      )
    )
    .all();

  return Result.map(
    Result.all(rows.map((row) => decodeRowResult(slugRowSchema, row))),
    (decoded) => decoded.map((row) => row.slug)
  );
};

interface SectionAssignmentSlug {
  sectionId: bigint | null;
  slug: string;
}

const firstSlugBySection = (assignments: SectionAssignmentSlug[]) => {
  const bySection = new Map<bigint, string>();

  for (const assignment of assignments) {
    if (assignment.sectionId !== null && !bySection.has(assignment.sectionId)) {
      bySection.set(assignment.sectionId, assignment.slug);
    }
  }

  return bySection;
};

const enrollmentCourseId = (
  rowInput: {
    section: { slug: string } | null;
    sectionId: bigint | null;
  },
  bySection: Map<bigint, string>
) =>
  Result.map(decodeRowResult(enrollmentSectionRowSchema, rowInput), (row) =>
    row.sectionId === null
      ? ""
      : (bySection.get(row.sectionId) ?? row.section?.slug ?? "")
  );

const studentSectionCourseIdsFor = async (db: Database, userId: bigint) => {
  const enrollments = await db.orm.public.Enrollment.select("sectionId")
    .where((row) =>
      and(
        row.sectionId.isNotNull(),
        row.status.eq("enrolled"),
        row.studentId.eq(userId)
      )
    )
    .include("section", (section) => section.select("slug"))
    .all();

  const sectionIds = [
    ...new Set(
      enrollments.flatMap((row) =>
        row.sectionId === null ? [] : [row.sectionId]
      )
    ),
  ];

  const assignmentRows =
    sectionIds.length === 0
      ? []
      : await db.orm.public.AdviserAssignment.select("sectionId", "slug")
          .orderBy((row) => row.createdAt.asc())
          .where((row) =>
            and(row.sectionId.in(sectionIds), row.status.eq("active"))
          )
          .all();

  const assignmentsResult = Result.all(
    assignmentRows.map((row) =>
      decodeRowResult(assignmentSectionSlugRowSchema, row)
    )
  );

  if (Result.isFailure(assignmentsResult)) {
    return Result.fail(assignmentsResult.failure);
  }

  const bySection = firstSlugBySection(assignmentsResult.success);

  return Result.all(
    enrollments.map((row) => enrollmentCourseId(row, bySection))
  );
};

const scopedSectionCourseIdsFor = async (
  db: Database,
  input: { role: "adviser" | "student"; userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return Result.succeed<string[]>([]);
  }

  if (input.role === "adviser") {
    return await adviserSectionCourseIdsFor(db, userId);
  }

  return await studentSectionCourseIdsFor(db, userId);
};

const buildPrismaOjtTemplateRepository = (db: Database) => {
  const repository: OjtTemplateRepositoryContract = {
    findCurrentTemplate: (input) =>
      dbResultCall(
        "read_template",
        async () => await findCurrentTemplateFor(db, input)
      ),

    listCurrentTemplates: (input) =>
      dbResultCall(
        "read_templates",
        async () => await listCurrentTemplatesFor(db, input)
      ),

    publishTemplate: (input) =>
      dbResultCall(
        "publish_template",
        async () => await publishTemplateTx(db, input)
      ),

    scopedSectionCourseIds: (input) =>
      dbResultCall(
        "read_section_courses",
        async () => await scopedSectionCourseIdsFor(db, input)
      ),
  };

  return repository;
};

export const createPrismaOjtTemplateRepository = () =>
  repositoryOnActiveDatabase(buildPrismaOjtTemplateRepository);
