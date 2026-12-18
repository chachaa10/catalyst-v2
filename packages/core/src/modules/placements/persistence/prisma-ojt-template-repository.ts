import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type { OjtTemplateRepository as OjtTemplateRepositoryService } from "@core/modules/placements/application/ports/ojt-template-repository";
import type { OjtTemplateKind } from "@core/modules/placements/domain/ojt-template";
import {
  isOjtTemplateKind,
  nextTemplateVersion,
  ojtTemplateKinds,
} from "@core/modules/placements/domain/ojt-template";
import {
  AppError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type OjtTemplateRepositoryContract = Parameters<
  typeof OjtTemplateRepositoryService.of
>[0];

type PublishInput = Parameters<
  OjtTemplateRepositoryContract["publishTemplate"]
>[0];

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

type Client = Pick<
  Database,
  "adviserAssignment" | "enrollment" | "file" | "section"
>;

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

const sectionSelect = {
  id: true,
  programId: true,
  slug: true,
  termId: true,
  yearLevel: true,
} as const;

const resolveSection = async (
  client: Client | TransactionClient,
  sectionCourseId: string
) => {
  const assignment = await client.adviserAssignment.findFirst({
    select: { section: { select: sectionSelect }, sectionId: true },
    where: { slug: sectionCourseId, status: "active" },
  });

  if (assignment !== null && assignment.sectionId !== null) {
    return assignment.section;
  }

  return await client.section.findFirst({
    select: sectionSelect,
    where: { slug: sectionCourseId },
  });
};

const resolveSectionIds = async (
  client: Client,
  sectionCourseIds: readonly string[]
) => {
  const sections = await Promise.all(
    sectionCourseIds.map(async (id) => await resolveSection(client, id))
  );

  return [
    ...new Set(
      sections.flatMap((section) => (section === null ? [] : [section.id]))
    ),
  ];
};

const templateSelect = {
  createdAt: true,
  file: {
    select: {
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      sizeBytes: true,
      slug: true,
      storageKey: true,
    },
  },
  requirement: {
    select: { instructions: true, slug: true },
  },
  requirementId: true,
  slug: true,
  versionNo: true,
} as const;

type TemplateRecord = Prisma.RequirementTemplateGetPayload<{
  select: typeof templateSelect;
}>;

const toRow = (record: TemplateRecord, kind: OjtTemplateKind) => ({
  document: {
    documentId: record.file.slug,
    fileName: record.file.originalFilename,
    sizeBytes: Number(record.file.sizeBytes),
  },
  instructions: record.requirement.instructions ?? "",
  kind,
  publishedAt: record.createdAt.toISOString(),
  version: record.versionNo,
});

const toFile = (record: TemplateRecord, kind: OjtTemplateKind) => ({
  ...toRow(record, kind),
  declaredType: record.file.mimeType,
  documentId: record.file.slug,
  scanStatus: scanStatusToDomain(record.file.scanStatus),
  storageKey: record.file.storageKey,
});

const latestTemplates = (records: TemplateRecord[]) => {
  const latest = new Map<bigint, TemplateRecord>();

  for (const record of records) {
    const current = latest.get(record.requirementId);

    if (current === undefined || record.versionNo > current.versionNo) {
      latest.set(record.requirementId, record);
    }
  }

  return [...latest.values()].flatMap((record) => {
    const kind = kindForRequirementSlug(record.requirement.slug);

    return kind === null ? [] : [{ kind, record }];
  });
};

const templatesWhere: (
  sectionIds: bigint[]
) => Prisma.RequirementTemplateWhereInput = (sectionIds) => ({
  requirement: {
    AND: [
      {
        OR: [{ scopeSectionId: { in: sectionIds } }, { scopeSectionId: null }],
      },
      {
        OR: baseSlugs.map((slug) => ({ slug: { startsWith: slug } })),
      },
      { status: "active" },
    ],
  },
});

const requirePublishable = async (
  client: TransactionClient,
  input: PublishInput
) => {
  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    throw failWith(notFoundError("Section course not found."));
  }

  const assignment = await client.adviserAssignment.findFirst({
    select: {
      adviserId: true,
      section: { select: sectionSelect },
      sectionId: true,
    },
    where: { slug: input.sectionCourseId, status: "active" },
  });

  if (assignment !== null && assignment.sectionId !== null) {
    if (assignment.adviserId !== actorId || assignment.section === null) {
      throw failWith(notFoundError("Section course not found."));
    }

    return assignment.section;
  }

  const section = await client.section.findFirst({
    select: sectionSelect,
    where: { slug: input.sectionCourseId },
  });

  if (section === null) {
    throw failWith(notFoundError("Section course not found."));
  }

  const owned = await client.adviserAssignment.findFirst({
    select: { id: true },
    where: { adviserId: actorId, sectionId: section.id, status: "active" },
  });

  if (owned === null) {
    throw failWith(notFoundError("Section course not found."));
  }

  return section;
};

const requirementFor = async (
  tx: TransactionClient,
  input: PublishInput,
  section: ResolvedSection,
  actorId: bigint
) => {
  const definition = kindRequirements[input.kind];

  const existing = await tx.requirement.findFirst({
    orderBy: [{ isCurrent: "desc" }, { versionNo: "desc" }],
    select: { id: true, slug: true, versionNo: true },
    where: {
      isCurrent: true,
      scopeSectionId: section.id,
      slug: { startsWith: definition.slug },
      status: "active",
    },
  });

  if (existing !== null) {
    await tx.requirement.update({
      data: { instructions: input.instructions },
      where: { id: existing.id },
    });

    return existing;
  }

  return await tx.requirement.create({
    data: {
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
    },
    select: { id: true, slug: true, versionNo: true },
  });
};

const findCurrentTemplateFor = async (
  db: Database,
  input: { kind: OjtTemplateKind; sectionCourseIds: readonly string[] }
) => {
  if (input.sectionCourseIds.length === 0) {
    return null;
  }

  const sectionIds = await resolveSectionIds(db, input.sectionCourseIds);

  if (sectionIds.length === 0) {
    return null;
  }

  const definition = kindRequirements[input.kind];

  const records = await db.requirementTemplate.findMany({
    orderBy: { versionNo: "desc" },
    select: templateSelect,
    where: {
      requirement: {
        OR: [{ scopeSectionId: { in: sectionIds } }, { scopeSectionId: null }],
        slug: { startsWith: definition.slug },
        status: "active",
      },
    },
  });

  const [latest] = latestTemplates(records);

  return latest === undefined ? null : toFile(latest.record, latest.kind);
};

const listCurrentTemplatesFor = async (
  db: Database,
  input: { sectionCourseIds: readonly string[] }
) => {
  if (input.sectionCourseIds.length === 0) {
    return [];
  }

  const sectionIds = await resolveSectionIds(db, input.sectionCourseIds);

  if (sectionIds.length === 0) {
    return [];
  }

  const records = await db.requirementTemplate.findMany({
    orderBy: [{ requirementId: "asc" }, { versionNo: "desc" }],
    select: templateSelect,
    where: templatesWhere(sectionIds),
  });

  return latestTemplates(records)
    .map(({ kind, record }) => toRow(record, kind))
    .toSorted((left, right) => left.kind.localeCompare(right.kind));
};

const publishTemplateTx = async (
  tx: TransactionClient,
  input: PublishInput
) => {
  const section = await requirePublishable(tx, input);
  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    throw failWith(notFoundError("Section course not found."));
  }

  const file = await tx.file.findFirst({
    select: { id: true, scanStatus: true },
    where: { slug: input.documentId },
  });

  if (file === null) {
    throw failWith(validationError("Choose the template file again."));
  }

  if (file.scanStatus !== "clean") {
    throw failWith(validationError("The template file is not ready."));
  }

  if (!isOjtTemplateKind(input.kind)) {
    throw failWith(validationError("Choose a known template kind."));
  }

  const requirement = await requirementFor(tx, input, section, actorId);

  const current = await tx.requirementTemplate.findFirst({
    orderBy: { versionNo: "desc" },
    select: { versionNo: true },
    where: { requirementId: requirement.id },
  });

  const created = await tx.requirementTemplate.create({
    data: {
      fileId: file.id,
      requirementId: requirement.id,
      slug: randomUUID(),
      uploadedById: actorId,
      versionNo: nextTemplateVersion(current?.versionNo ?? null),
    },
    select: templateSelect,
  });

  await appendAuditRow(tx, {
    action: "ojt_template.publish",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: {
      documentId: input.documentId,
      kind: input.kind,
      previousVersion: current?.versionNo ?? null,
      version: created.versionNo,
    },
    outcome: "done",
    targetId: created.slug,
    targetType: "requirement_template",
  });

  return toRow(created, input.kind);
};

const adviserSectionCourseIdsFor = async (db: Database, userId: bigint) => {
  const rows = await db.adviserAssignment.findMany({
    orderBy: { createdAt: "asc" },
    select: { slug: true },
    where: { adviserId: userId, sectionId: { not: null }, status: "active" },
  });

  return rows.map((row) => row.slug);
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
  row: { section: { slug: string } | null; sectionId: bigint | null },
  bySection: Map<bigint, string>
) => {
  if (row.sectionId === null) {
    return "";
  }

  return bySection.get(row.sectionId) ?? row.section?.slug ?? "";
};

const studentSectionCourseIdsFor = async (db: Database, userId: bigint) => {
  const enrollments = await db.enrollment.findMany({
    select: { section: { select: { slug: true } }, sectionId: true },
    where: { sectionId: { not: null }, status: "enrolled", studentId: userId },
  });

  const sectionIds = [
    ...new Set(
      enrollments.flatMap((row) =>
        row.sectionId === null ? [] : [row.sectionId]
      )
    ),
  ];

  const assignments =
    sectionIds.length === 0
      ? []
      : await db.adviserAssignment.findMany({
          orderBy: { createdAt: "asc" },
          select: { sectionId: true, slug: true },
          where: { sectionId: { in: sectionIds }, status: "active" },
        });

  const bySection = firstSlugBySection(assignments);

  return enrollments.map((row) => enrollmentCourseId(row, bySection));
};

const scopedSectionCourseIdsFor = async (
  db: Database,
  input: { role: "adviser" | "student"; userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return [];
  }

  if (input.role === "adviser") {
    return await adviserSectionCourseIdsFor(db, userId);
  }

  return await studentSectionCourseIdsFor(db, userId);
};

export const createPrismaOjtTemplateRepository = (db: Database) => {
  const repository: OjtTemplateRepositoryContract = {
    findCurrentTemplate: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the template."),
        try: async () => await findCurrentTemplateFor(db, input),
      }),

    listCurrentTemplates: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the templates."),
        try: async () => await listCurrentTemplatesFor(db, input),
      }),

    publishTemplate: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not publish the template."),
        try: async () =>
          await db.$transaction(
            async (tx) => await publishTemplateTx(tx, input)
          ),
      }),

    scopedSectionCourseIds: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asAppError(cause, "Could not read the section courses."),
        try: async () => await scopedSectionCourseIdsFor(db, input),
      }),
  };

  return repository;
};
