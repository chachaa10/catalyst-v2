import {
  companyEvidenceCurrentAt,
  evidenceCorrectionEnd,
  evidenceDateFromInput,
  evidenceDateKey,
  evidenceDeadlineAt,
  evidenceRestrictedAt,
  evidenceReturnState,
  evidenceStatusAt,
  evidenceToday,
  normalizeEvidenceFormats,
  ruleAppliesToNewApplication,
} from "@core/modules/verification/domain/evidence";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Option, Schema } from "effect";

import { evidenceRendition } from "./image-preview";
import { principal, transaction, transition } from "./queue";

const companySelect = {
  employerUserId: true,
  id: true,
  industry: true,
  institutionId: true,
  registeredName: true,
  slug: true,
} as const;

interface CompanyScope {
  employerUserId: bigint | null;
  id: bigint;
  industry: string;
  institutionId: bigint;
  registeredName: string;
  slug: string;
}

interface RuleRow {
  actorId: bigint;
  alternatives: string;
  applicability: string;
  correctionInstructions: string;
  createdAt: Date;
  formats: string;
  id: bigint;
  instructions: string;
  justification: string;
  maxKb: number;
  name: string;
  organizationTypes: string;
  required: boolean;
  trackExpiry: boolean;
  version: number;
}

interface VersionRow {
  decidedAt: Date | null;
  expiry: Date | null;
  feedback: string | null;
  id: bigint;
  obligationId: bigint;
  reference: string;
  revision: number;
  ruleId: bigint;
  ruleVersion: number;
  status: string;
  submittedAt: Date;
}

interface ObligationDeskRow {
  company: { registeredName: string };
  companyId: bigint;
  corrections: number;
  expiry: Date | null;
  extensionStart: Date | null;
  feedback: string | null;
  id: bigint;
  name: string;
  pending: boolean;
  reference: string | null;
  required: boolean;
  rule: RuleRow;
  ruleId: bigint;
  submitted: Date | null;
  version: number;
}

type Scope =
  | {
      audit: true;
      companies: CompanyScope[];
      institutionId: bigint;
      user: { id: bigint; institutionId: bigint | null };
    }
  | {
      audit: false;
      companies: CompanyScope[];
      user: { id: bigint; institutionId: bigint | null };
    };

const scope = async (db: DatabaseClient, actor: Actor) => {
  const user = await principal(db, actor);

  if (!user) {
    return null;
  }

  if (actor.role === "auditor") {
    if (user.institutionId === null) {
      return null;
    }

    const companies = await db.company.findMany({
      where: {
        archivedAt: null,
        institutionId: user.institutionId,
        OR: [
          { status: { in: ["verified", "suspended"] } },
          { restorationPending: true, status: "needs_revision" },
        ],
      },
      select: companySelect,
    });

    return {
      audit: true,
      companies,
      institutionId: user.institutionId,
      user,
    } satisfies Scope;
  }

  if (actor.role !== "company_representative") {
    return null;
  }

  const repWhere: NonNullable<
    NonNullable<Parameters<DatabaseClient["company"]["findMany"]>[0]>["where"]
  > = {
    AND: [
      {
        OR: [
          { employerUserId: user.id },
          {
            companyRepresentatives: {
              some: {
                isAuthorizedRepresentative: true,
                status: "active",
                userId: user.id,
              },
            },
          },
        ],
      },
      {
        OR: [
          { status: { in: ["verified", "suspended"] } },
          { restorationPending: true, status: "needs_revision" },
        ],
      },
    ],
    archivedAt: null,
  };

  const companies = await db.company.findMany({
    where:
      user.institutionId === null
        ? repWhere
        : { ...repWhere, institutionId: user.institutionId },
    select: companySelect,
  });

  return { audit: false, companies, user } satisfies Scope;
};

const ruleView = (row: RuleRow, includeJustification: boolean) => ({
  alternatives: row.alternatives,
  applicability: row.applicability,
  correctionInstructions: row.correctionInstructions,
  createdAt: row.createdAt.toISOString(),
  formats: row.formats,
  id: String(row.id),
  instructions: row.instructions,
  justification: includeJustification ? row.justification : "",
  maxKb: row.maxKb,
  name: row.name,
  organizationTypes: row.organizationTypes,
  required: row.required,
  trackExpiry: row.trackExpiry,
  version: row.version,
});

const submissionView = (row: VersionRow) => ({
  decidedAt: row.decidedAt?.toISOString() ?? "",
  expiry: row.expiry ? evidenceDateKey(row.expiry) : "",
  feedback: row.feedback ?? "",
  revision: row.revision,
  ruleId: String(row.ruleId),
  ruleVersion: row.ruleVersion,
  status: row.status,
  submittedAt: row.submittedAt.toISOString(),
});

const obligationFacts = (item: {
  corrections: number;
  expiry: Date | null;
  extensionStart: Date | null;
  pending: boolean;
  required: boolean;
  submitted: Date | null;
}) => ({
  corrections: item.corrections,
  expiry: item.expiry,
  extensionStart: item.extensionStart,
  pending: item.pending,
  required: item.required,
  submitted: item.submitted,
});

const buildDeskItem = (input: {
  audit: boolean;
  item: ObligationDeskRow;
  owned: boolean;
  today: Date;
  versions: VersionRow[];
}) => {
  const { audit, item, owned, today, versions } = input;
  const facts = obligationFacts(item);

  const pendingVersion =
    versions.find((version) => version.status === "submitted") ?? null;

  const latest = versions[0] ?? null;
  const deadline = evidenceDeadlineAt(facts);
  const rule = ruleView(item.rule, audit);

  return {
    canReview:
      audit &&
      owned &&
      item.pending &&
      item.reference !== null &&
      pendingVersion !== null,
    canSubmit: !audit && !item.pending,
    company: item.company.registeredName,
    companyId: String(item.companyId),
    corrections: item.corrections,
    deadline: deadline === null ? "" : evidenceDateKey(deadline),
    expiry: item.expiry === null ? "" : evidenceDateKey(item.expiry),
    extensionStart:
      item.extensionStart === null ? "" : evidenceDateKey(item.extensionStart),
    feedback: item.feedback ?? "",
    id: String(item.id),
    latest: latest === null ? null : submissionView(latest),
    name: item.name,
    owned,
    pending: item.pending,
    pendingSubmission:
      pendingVersion === null ? null : submissionView(pendingVersion),
    reference: item.reference,
    required: item.required,
    restricted: evidenceRestrictedAt(facts, today),
    rule,
    status: evidenceStatusAt(facts, today),
    submissionRevision: pendingVersion?.revision ?? null,
    submitted: item.submitted === null ? "" : evidenceDateKey(item.submitted),
    version: item.version,
  };
};

const ownedRenewalReferences = async (db: DatabaseClient, context: Scope) => {
  if (!context.audit) {
    return new Set<string>();
  }

  const owned = await db.verificationRequest.findMany({
    where: {
      completedAt: null,
      institutionId: context.institutionId,
      kind: "renewal",
      ownerId: context.user.id,
      status: { in: ["reviewing", "resubmitted"] },
    },
    select: { reference: true },
  });

  return new Set(owned.map((row) => row.reference));
};

const rulesForInstitution = async (db: DatabaseClient, context: Scope) =>
  context.audit
    ? await db.evidenceRule.findMany({
        where: { institutionId: context.institutionId },
        orderBy: [{ name: "asc" }, { version: "desc" }],
      })
    : [];

const latestRulesByName = (rules: RuleRow[]) => {
  const latest = new Map<string, RuleRow>();

  for (const rule of rules) {
    if (!latest.has(rule.name)) {
      latest.set(rule.name, rule);
    }
  }

  return latest;
};

const versionsByObligation = (versions: VersionRow[]) => {
  const grouped = new Map<bigint, VersionRow[]>();

  for (const version of versions) {
    const existing = grouped.get(version.obligationId) ?? [];
    existing.push(version);
    grouped.set(version.obligationId, existing);
  }

  return grouped;
};

export const evidenceDesk = (actor: Actor) =>
  transaction(async (db) => {
    const context = await scope(db, actor);

    if (!context) {
      return null;
    }

    const obligations = await db.evidenceObligation.findMany({
      where: {
        companyId: { in: context.companies.map((company) => company.id) },
      },
      include: {
        company: { select: { registeredName: true } },
        rule: true,
      },
      orderBy: [{ companyId: "asc" }, { name: "asc" }],
    });

    const versions = await db.evidenceVersion.findMany({
      where: { obligationId: { in: obligations.map((item) => item.id) } },
      orderBy: [{ revision: "desc" }],
      select: {
        decidedAt: true,
        expiry: true,
        feedback: true,
        id: true,
        obligationId: true,
        reference: true,
        revision: true,
        ruleId: true,
        ruleVersion: true,
        status: true,
        submittedAt: true,
      },
    });

    const ownedReferences = await ownedRenewalReferences(db, context);
    const allRules = await rulesForInstitution(db, context);
    const latestByName = latestRulesByName(allRules);
    const groupedVersions = versionsByObligation(versions);
    const today = evidenceToday(new Date());

    const items = obligations.map((item) =>
      buildDeskItem({
        audit: context.audit,
        item,
        owned: item.reference !== null && ownedReferences.has(item.reference),
        today,
        versions: groupedVersions.get(item.id) ?? [],
      })
    );

    return {
      companies: context.audit
        ? context.companies.map((company) => ({
            id: String(company.id),
            name: company.registeredName,
          }))
        : [],
      items,
      role: context.audit ? "auditor" : "company_representative",
      ruleOptions: context.audit
        ? [...latestByName.values()].map((rule) => ruleView(rule, true))
        : [],
      rules: context.audit ? allRules.map((rule) => ruleView(rule, true)) : [],
    };
  });

const ownedReviewAccess = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string
) => {
  const user = await principal(db, actor);

  if (
    actor.role !== "auditor" ||
    !user ||
    user.institutionId === null ||
    reference.length === 0
  ) {
    return null;
  }

  const request = await db.verificationRequest.findFirst({
    where: {
      completedAt: null,
      institutionId: user.institutionId,
      kind: "renewal",
      ownerId: user.id,
      reference,
      status: { in: ["reviewing", "resubmitted"] },
    },
  });

  if (!request) {
    return null;
  }

  const allowed = await transition(
    db,
    request,
    actor,
    { action: "note", reference, text: "Review" },
    new Date()
  );

  return allowed ? request : null;
};

export const evidenceReview = (actor: Actor, reference: string) =>
  transaction(async (db) => {
    const request = await ownedReviewAccess(db, actor, reference);

    if (!request) {
      return null;
    }

    const obligation = await db.evidenceObligation.findFirst({
      where: { pending: true, reference },
      include: {
        company: { select: { registeredName: true } },
        rule: true,
      },
    });

    if (!obligation) {
      return null;
    }

    const version = await db.evidenceVersion.findFirst({
      where: {
        obligationId: obligation.id,
        reference,
        status: "submitted",
      },
      orderBy: { revision: "desc" },
    });

    if (!version || version.ruleId !== obligation.ruleId) {
      return null;
    }

    const history = await db.evidenceVersion.findMany({
      where: { obligationId: obligation.id, status: "returned" },
      orderBy: { revision: "asc" },
      select: {
        decidedAt: true,
        expiry: true,
        feedback: true,
        id: true,
        obligationId: true,
        reference: true,
        revision: true,
        ruleId: true,
        ruleVersion: true,
        status: true,
        submittedAt: true,
      },
    });

    return {
      checklistVersion: version.ruleVersion,
      companyName: obligation.company.registeredName,
      history: history.map((row) => submissionView(row)),
      obligationId: String(obligation.id),
      obligationVersion: obligation.version,
      reference,
      rule: ruleView(obligation.rule, true),
      submission: {
        expiry: version.expiry ? evidenceDateKey(version.expiry) : "",
        revision: version.revision,
        ruleVersion: version.ruleVersion,
        submittedAt: version.submittedAt.toISOString(),
      },
      submitted:
        obligation.submitted === null
          ? ""
          : evidenceDateKey(obligation.submitted),
    };
  });

const ruleCommand = Schema.Struct({
  alternatives: Schema.String.pipe(Schema.check(Schema.isMaxLength(1000))),
  applicability: Schema.Literals([
    "new_application",
    "existing_company",
    "all",
  ]),
  correctionInstructions: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(2000)
    )
  ),
  formats: Schema.String,
  instructions: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(2000)
    )
  ),
  justification: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(2000)
    )
  ),
  maxKb: Schema.Number.pipe(
    Schema.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(1),
      Schema.isLessThanOrEqualTo(2048)
    )
  ),
  name: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(120)
    )
  ),
  organizationTypes: Schema.String.pipe(
    Schema.check(Schema.isTrimmed(), Schema.isMaxLength(300))
  ),
  required: Schema.Boolean,
  trackExpiry: Schema.Boolean,
});

export interface EvidenceRuleInput {
  alternatives: string;
  applicability: string;
  correctionInstructions: string;
  formats: string;
  instructions: string;
  justification: string;
  maxKb: number;
  name: string;
  organizationTypes: string;
  required: boolean;
  trackExpiry: boolean;
}

export interface EvidenceComplianceInput {
  companyId: string;
  ruleId: string;
}

export interface EvidenceSubmissionInput {
  expiry: string;
  id: string;
  image: string;
  version: string;
}

export interface EvidenceDecisionInput {
  action: "approve" | "revision";
  feedback?: string | undefined;
  id: string;
  submissionRevision: number;
  version: string;
}

export const defineEvidenceRule = (actor: Actor, input: EvidenceRuleInput) => {
  const parsed = Schema.decodeUnknownOption(ruleCommand)(input);

  if (Option.isNone(parsed)) {
    return Effect.succeed(null);
  }

  const { value } = parsed;
  const formats = normalizeEvidenceFormats(value.formats);

  if (formats === "") {
    return Effect.succeed(null);
  }

  return transaction(async (db) => {
    const context = await scope(db, actor);

    if (!context || !context.audit) {
      return null;
    }

    const latest = await db.evidenceRule.findFirst({
      where: { institutionId: context.institutionId, name: value.name },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const created = await db.evidenceRule.create({
      data: {
        actorId: context.user.id,
        alternatives: value.alternatives.trim(),
        applicability: value.applicability,
        correctionInstructions: value.correctionInstructions,
        formats,
        institutionId: context.institutionId,
        instructions: value.instructions,
        justification: value.justification,
        maxKb: value.maxKb,
        name: value.name,
        organizationTypes: value.organizationTypes || "*",
        required: value.required,
        trackExpiry: value.trackExpiry,
        version: (latest?.version ?? 0) + 1,
      },
    });

    return {
      id: String(created.id),
      name: created.name,
      version: created.version,
    };
  });
};

const complianceCommand = Schema.Struct({
  companyId: Schema.String.check(Schema.isPattern(/^\d+$/u)),
  ruleId: Schema.String.check(Schema.isPattern(/^\d+$/u)),
});

const representativeFor = async (db: DatabaseClient, company: CompanyScope) => {
  if (company.employerUserId !== null) {
    return company.employerUserId;
  }

  const representative = await db.companyRepresentative.findFirst({
    orderBy: { createdAt: "asc" },
    select: { userId: true },
    where: {
      companyId: company.id,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: { not: null },
    },
  });

  return representative?.userId ?? null;
};

const complianceTarget = async (
  db: DatabaseClient,
  actor: Actor,
  value: EvidenceComplianceInput
) => {
  const context = await scope(db, actor);

  if (!context || !context.audit) {
    return null;
  }

  const company = context.companies.find(
    (item) => item.id === BigInt(value.companyId)
  );

  const rule = await db.evidenceRule.findFirst({
    where: {
      id: BigInt(value.ruleId),
      institutionId: context.institutionId,
    },
  });

  if (!company || !rule) {
    return null;
  }

  const recipient = await representativeFor(db, company);

  if (recipient === null) {
    return null;
  }

  const existing = await db.evidenceObligation.findUnique({
    where: {
      companyId_name: { companyId: company.id, name: rule.name },
    },
  });

  if (existing !== null && existing.pending) {
    return null;
  }

  if (existing !== null && existing.ruleId === rule.id) {
    return null;
  }

  return { company, existing, recipient, rule };
};

export const requestEvidenceCompliance = (
  actor: Actor,
  input: EvidenceComplianceInput
) => {
  const parsed = Schema.decodeOption(complianceCommand)(input);

  if (Option.isNone(parsed)) {
    return Effect.succeed(null);
  }

  return transaction(async (db) => {
    const target = await complianceTarget(db, actor, parsed.value);

    if (!target) {
      return null;
    }

    const { company, existing, recipient, rule } = target;

    const obligationText = [
      rule.instructions,
      `Allowed formats: ${rule.formats}. Maximum size: ${rule.maxKb} KB.`,
      rule.correctionInstructions,
    ].join("\n");

    const obligation =
      existing === null
        ? await db.evidenceObligation.create({
            data: {
              companyId: company.id,
              name: rule.name,
              required: rule.required,
              ruleId: rule.id,
            },
            select: { id: true, version: true },
          })
        : await db.evidenceObligation.update({
            where: { id: existing.id },
            data: { ruleId: rule.id, required: rule.required },
            select: { id: true, version: true },
          });

    await db.notification.create({
      data: {
        body: obligationText,
        notificationType: "company_verification",
        recipientId: recipient,
        slug: `evidence-request-${obligation.id}-${rule.id}-${recipient}`,
        subjectId: company.id,
        subjectSlug: company.slug,
        subjectType: "company",
        title: `Company evidence requested: ${rule.name} version ${rule.version}`,
      },
    });

    return {
      companyName: company.registeredName,
      obligationId: String(obligation.id),
      ruleName: rule.name,
      ruleVersion: rule.version,
    };
  });
};

export const attachEvidenceForNewCompany = async (
  db: DatabaseClient,
  input: {
    companyId: bigint;
    institutionId: bigint;
    organizationType: string;
  }
) => {
  const rules = await db.evidenceRule.findMany({
    where: { institutionId: input.institutionId },
    orderBy: [{ name: "asc" }, { version: "desc" }],
  });

  const latestByName = new Map<string, RuleRow>();

  for (const rule of rules) {
    if (!latestByName.has(rule.name)) {
      latestByName.set(rule.name, rule);
    }
  }

  const applicable = [...latestByName.values()].filter((rule) =>
    ruleAppliesToNewApplication({
      applicability: rule.applicability,
      organization: input.organizationType,
      organizationTypes: rule.organizationTypes,
    })
  );

  if (applicable.length === 0) {
    return 0;
  }

  const created = await db.evidenceObligation.createMany({
    data: applicable.map((rule) => ({
      companyId: input.companyId,
      name: rule.name,
      required: rule.required,
      ruleId: rule.id,
    })),
    skipDuplicates: true,
  });

  return created.count;
};

const submitCommand = Schema.Struct({
  expiry: Schema.String.pipe(Schema.check(Schema.isMaxLength(30))),
  id: Schema.String.check(Schema.isPattern(/^\d+$/u)),
  image: Schema.String.pipe(Schema.check(Schema.isMaxLength(4_000_000))),
  version: Schema.String.check(Schema.isPattern(/^\d+$/u)),
});

const nextRevisionFor = async (
  db: DatabaseClient,
  reference: string | null
) => {
  if (reference === null) {
    return 1;
  }

  const latest = await db.evidenceVersion.findFirst({
    where: { reference },
    orderBy: { revision: "desc" },
    select: { revision: true },
  });

  return (latest?.revision ?? 0) + 1;
};

const submissionTarget = async (
  db: DatabaseClient,
  actor: Actor,
  value: EvidenceSubmissionInput
) => {
  const context = await scope(db, actor);

  if (!context || context.audit) {
    return null;
  }

  const item = await db.evidenceObligation.findUnique({
    where: { id: BigInt(value.id) },
    include: { rule: true },
  });

  if (!item || item.version !== Number(value.version) || item.pending) {
    return null;
  }

  const company = context.companies.find(
    (entry) => entry.id === item.companyId
  );

  if (!company) {
    return null;
  }

  const request =
    item.reference === null
      ? null
      : await db.verificationRequest.findFirst({
          where: {
            applicantId: context.user.id,
            completedAt: null,
            institutionId: company.institutionId,
            kind: "renewal",
            reference: item.reference,
            status: "revision",
          },
        });

  if (item.reference !== null && !request) {
    return null;
  }

  return { company, context, item, request };
};

const submissionProofFor = async (
  rule: RuleRow,
  value: EvidenceSubmissionInput,
  today: Date
) => {
  const expiry = rule.trackExpiry ? evidenceDateFromInput(value.expiry) : null;

  if (
    rule.trackExpiry &&
    (expiry === null || expiry.getTime() <= today.getTime())
  ) {
    return null;
  }

  const image = await Effect.runPromise(
    evidenceRendition(value.image, rule.formats, rule.maxKb)
  );

  return image === "" ? null : { expiry, image };
};

type SubmissionTarget = NonNullable<
  Awaited<ReturnType<typeof submissionTarget>>
>;

type PreparedSubmission = NonNullable<
  Awaited<ReturnType<typeof prepareSubmission>>
>;

const prepareSubmission = async (
  db: DatabaseClient,
  actor: Actor,
  target: SubmissionTarget,
  value: EvidenceSubmissionInput
) => {
  const today = evidenceToday(new Date());
  const proof = await submissionProofFor(target.item.rule, value, today);

  if (!proof) {
    return null;
  }

  const now = new Date();

  const nextResubmit =
    target.request === null
      ? null
      : await transition(
          db,
          target.request,
          actor,
          { action: "resubmit", reference: target.request.reference },
          now
        );

  if (target.request !== null && nextResubmit === null) {
    return null;
  }

  const reference =
    target.request === null
      ? `REN-${crypto.randomUUID()}`
      : target.request.reference;

  const changed = await db.evidenceObligation.updateMany({
    where: { id: target.item.id, version: target.item.version },
    data: {
      feedback: null,
      pending: true,
      reference,
      submitted: today,
      version: { increment: 1 },
    },
  });

  if (!changed.count) {
    return null;
  }

  return { nextResubmit, now, proof, reference };
};

const persistSubmissionRequest = async (
  db: DatabaseClient,
  target: SubmissionTarget,
  prepared: PreparedSubmission
) => {
  const { company, context, item, request } = target;

  if (request === null || prepared.nextResubmit === null) {
    await db.verificationRequest.create({
      data: {
        applicantId: context.user.id,
        city: "",
        companyName: company.registeredName,
        duplicates: [],
        events: {
          create: { action: "submit", actorId: context.user.id },
        },
        industry: company.industry,
        institutionId: company.institutionId,
        kind: "renewal",
        missing: [],
        organizationType: item.rule.organizationTypes || "Not provided",
        province: "",
        reference: prepared.reference,
      },
    });

    return true;
  }

  const updated = await db.verificationRequest.updateMany({
    where: { id: request.id, version: request.version },
    data: {
      ...prepared.nextResubmit,
      activityAt: prepared.nextResubmit.ownerId === null ? null : prepared.now,
      reminded: false,
      resubmittedAt: prepared.now,
      version: { increment: 1 },
    },
  });

  if (!updated.count) {
    return false;
  }

  await db.verificationEvent.create({
    data: {
      action: "resubmit",
      actorId: context.user.id,
      ownerId: prepared.nextResubmit.ownerId,
      previousOwner: request.ownerId,
      reference: prepared.reference,
    },
  });

  return true;
};

export const submitEvidence = (
  actor: Actor,
  input: EvidenceSubmissionInput
) => {
  const parsed = Schema.decodeOption(submitCommand)(input);

  if (Option.isNone(parsed)) {
    return Effect.succeed(null);
  }

  const { value } = parsed;

  return transaction(async (db) => {
    const target = await submissionTarget(db, actor, value);

    if (!target) {
      return null;
    }

    const prepared = await prepareSubmission(db, actor, target, value);

    if (!prepared) {
      return null;
    }

    if (!(await persistSubmissionRequest(db, target, prepared))) {
      return null;
    }

    const revision = await nextRevisionFor(
      db,
      target.request?.reference ?? null
    );

    await db.evidenceVersion.create({
      data: {
        expiry: prepared.proof.expiry,
        image: prepared.proof.image,
        obligationId: target.item.id,
        reference: prepared.reference,
        revision,
        ruleId: target.item.rule.id,
        ruleVersion: target.item.rule.version,
        status: "submitted",
      },
    });

    return {
      expiry:
        prepared.proof.expiry === null
          ? ""
          : evidenceDateKey(prepared.proof.expiry),
      reference: prepared.reference,
      revision,
      ruleName: target.item.rule.name,
      ruleVersion: target.item.rule.version,
    };
  });
};

const decisionCommand = Schema.Struct({
  action: Schema.Literals(["approve", "revision"]),
  feedback: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isMaxLength(2000)))
  ),
  id: Schema.String.check(Schema.isPattern(/^\d+$/u)),
  submissionRevision: Schema.Number.pipe(
    Schema.check(Schema.isInt(), Schema.isGreaterThan(0))
  ),
  version: Schema.String.check(Schema.isPattern(/^\d+$/u)),
});

const decisionTarget = async (
  db: DatabaseClient,
  actor: Actor,
  value: EvidenceDecisionInput
) => {
  const context = await scope(db, actor);

  if (!context || !context.audit) {
    return null;
  }

  const item = await db.evidenceObligation.findUnique({
    where: { id: BigInt(value.id) },
    include: { rule: true },
  });

  if (
    !item ||
    item.version !== Number(value.version) ||
    !item.pending ||
    item.reference === null
  ) {
    return null;
  }

  if (!context.companies.some((company) => company.id === item.companyId)) {
    return null;
  }

  const request = await db.verificationRequest.findFirst({
    where: {
      completedAt: null,
      institutionId: context.institutionId,
      kind: "renewal",
      ownerId: context.user.id,
      reference: item.reference,
      status: { in: ["reviewing", "resubmitted"] },
    },
  });

  if (!request) {
    return null;
  }

  if (item.reference === null) {
    return null;
  }

  const version = await db.evidenceVersion.findFirst({
    where: {
      obligationId: item.id,
      reference: item.reference,
      revision: value.submissionRevision,
      status: "submitted",
    },
  });

  return !version || version.ruleId !== item.ruleId
    ? null
    : { context, item, request, version };
};

const decisionFeedback = (value: EvidenceDecisionInput) => {
  const feedback = (value.feedback ?? "").trim();

  return value.action === "revision" && feedback === "" ? null : feedback;
};

const decisionAllowed = (
  value: EvidenceDecisionInput,
  version: { expiry: Date | null },
  today: Date
) =>
  !(
    value.action === "approve" &&
    version.expiry !== null &&
    version.expiry.getTime() <= today.getTime()
  );

type DecisionTarget = NonNullable<Awaited<ReturnType<typeof decisionTarget>>>;

const obligationUpdateFor = (
  value: EvidenceDecisionInput,
  version: { expiry: Date | null },
  returned: ReturnType<typeof evidenceReturnState>,
  feedback: string
) =>
  value.action === "approve"
    ? {
        corrections: 0,
        expiry: version.expiry,
        extensionStart: null,
        feedback: null,
        pending: false,
        reference: null,
        submitted: null,
      }
    : {
        corrections: returned.corrections,
        extensionStart: returned.extensionStart,
        feedback,
        pending: false,
      };

const decisionWindowEnd = (
  item: { corrections: number },
  returned: ReturnType<typeof evidenceReturnState>
) => {
  const granted =
    item.corrections === 0 &&
    returned.corrections === 1 &&
    returned.extensionStart !== null;

  return granted && returned.extensionStart !== null
    ? evidenceCorrectionEnd(returned.extensionStart)
    : null;
};

const applyDecision = async (
  db: DatabaseClient,
  actor: Actor,
  target: DecisionTarget,
  value: EvidenceDecisionInput,
  feedback: string,
  now: Date,
  today: Date
) => {
  const { context, item, request, version } = target;

  const next = await transition(
    db,
    request,
    actor,
    {
      action: value.action,
      reference: request.reference,
      text: value.action === "revision" ? feedback : "Approved",
    },
    now
  );

  if (!next) {
    return null;
  }

  const requestUpdate = await db.verificationRequest.updateMany({
    where: {
      id: request.id,
      ownerId: context.user.id,
      status: { in: ["reviewing", "resubmitted"] },
      version: request.version,
    },
    data: {
      ...next,
      activityAt: value.action === "approve" ? now : null,
      completedAt: value.action === "approve" ? now : null,
      reminded: false,
      version: { increment: 1 },
    },
  });

  if (!requestUpdate.count) {
    return null;
  }

  const versionUpdate = await db.evidenceVersion.updateMany({
    where: { id: version.id, status: "submitted" },
    data: {
      decidedAt: now,
      feedback: value.action === "revision" ? feedback : null,
      status: value.action === "approve" ? "approved" : "returned",
    },
  });

  if (!versionUpdate.count) {
    return null;
  }

  const returned = evidenceReturnState(obligationFacts(item), today);

  const changed = await db.evidenceObligation.updateMany({
    where: { id: item.id, version: item.version },
    data: {
      ...obligationUpdateFor(value, version, returned, feedback),
      version: { increment: 1 },
    },
  });

  if (!changed.count) {
    return null;
  }

  return {
    expiryLabel: version.expiry === null ? "" : evidenceDateKey(version.expiry),
    windowEnd: decisionWindowEnd(item, returned),
  };
};

type AppliedDecision = NonNullable<Awaited<ReturnType<typeof applyDecision>>>;

const notifyDecision = async (
  db: DatabaseClient,
  target: DecisionTarget,
  value: EvidenceDecisionInput,
  feedback: string,
  applied: AppliedDecision
) => {
  const { item, request } = target;
  const { expiryLabel, windowEnd } = applied;

  const deadline =
    windowEnd === null
      ? ""
      : ` Submit corrected evidence by ${evidenceDateKey(windowEnd)} to keep recruitment eligibility while it waits for review.`;

  await db.verificationEvent.create({
    data: {
      action: value.action,
      actorId: target.context.user.id,
      ownerId: request.ownerId,
      previousOwner: request.ownerId,
      reference: request.reference,
      text: value.action === "revision" ? feedback : null,
    },
  });

  await db.notification.create({
    data: {
      body:
        value.action === "approve"
          ? `${request.reference} approved. New expiry: ${expiryLabel || "none"}. Other restrictions still apply.`
          : `${request.reference} returned. ${feedback}${deadline}`,
      notificationType: "company_verification",
      recipientId: request.applicantId,
      slug: crypto.randomUUID(),
      subjectId: request.id,
      subjectSlug: request.reference,
      subjectType: "verification_request",
      title:
        value.action === "approve"
          ? `Evidence approved: ${item.rule.name}`
          : `Evidence returned for correction: ${item.rule.name}`,
    },
  });
};

const decisionOutcome = (
  value: EvidenceDecisionInput,
  target: DecisionTarget,
  applied: AppliedDecision
) => ({
  action: value.action === "approve" ? "approved" : "returned",
  correctionDeadline:
    value.action === "revision" && applied.windowEnd !== null
      ? evidenceDateKey(applied.windowEnd)
      : "",
  expiry: value.action === "approve" ? applied.expiryLabel : "",
  reference: target.request.reference,
  ruleName: target.item.rule.name,
  ruleVersion: target.version.ruleVersion,
});

const completeRestorationAfterEvidence = async (
  db: DatabaseClient,
  actor: Actor,
  companyId: bigint,
  today: Date
) => {
  const company = await db.company.findUnique({
    select: {
      id: true,
      recordVersion: true,
      restorationPending: true,
      slug: true,
      status: true,
    },
    where: { id: companyId },
  });

  if (
    company === null ||
    !company.restorationPending ||
    company.status !== "needs_revision"
  ) {
    return;
  }

  const obligations = await db.evidenceObligation.findMany({
    select: {
      expiry: true,
      required: true,
      rule: { select: { trackExpiry: true } },
    },
    where: { companyId: company.id },
  });

  const current = companyEvidenceCurrentAt(
    obligations.map((item) => ({
      expiry: item.expiry,
      required: item.required,
      trackExpiry: item.rule.trackExpiry,
    })),
    today
  );

  if (!current) {
    return;
  }

  const updated = await db.company.updateMany({
    data: {
      recordVersion: { increment: 1 },
      restorationPending: false,
      status: "verified",
    },
    where: {
      id: company.id,
      recordVersion: company.recordVersion,
      restorationPending: true,
      status: "needs_revision",
    },
  });

  if (updated.count !== 1) {
    return;
  }

  await db.auditLog.create({
    data: {
      action: "company.restore.complete",
      actorId: toBigIntId(actor.userId),
      actorRole: actor.role,
      entitySlug: company.slug,
      entityType: "company",
      newValues: {
        approvalReused: true,
        outcome: "done",
        status: "verified",
      },
      reason: "Restoration evidence approved",
    },
  });
};

export const decideEvidence = (actor: Actor, input: EvidenceDecisionInput) => {
  const parsed = Schema.decodeOption(decisionCommand)(input);

  if (Option.isNone(parsed)) {
    return Effect.succeed(null);
  }

  const { value } = parsed;

  return transaction(async (db) => {
    const target = await decisionTarget(db, actor, value);

    if (target === null) {
      return null;
    }

    const feedback = decisionFeedback(value);

    if (feedback === null) {
      return null;
    }

    const now = new Date();
    const today = evidenceToday(now);

    if (!decisionAllowed(value, target.version, today)) {
      return null;
    }

    const applied = await applyDecision(
      db,
      actor,
      target,
      value,
      feedback,
      now,
      today
    );

    if (applied === null) {
      return null;
    }

    await notifyDecision(db, target, value, feedback, applied);

    if (value.action === "approve") {
      await completeRestorationAfterEvidence(
        db,
        actor,
        target.item.companyId,
        today
      );
    }

    return decisionOutcome(value, target, applied);
  });
};

export const evidencePreview = (
  actor: Actor,
  reference: string,
  revision: number
) =>
  transaction(async (db) => {
    const user = await principal(db, actor);

    if (
      actor.role !== "auditor" ||
      !user ||
      user.institutionId === null ||
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      reference.length === 0
    ) {
      return null;
    }

    const request = await db.verificationRequest.findFirst({
      where: {
        completedAt: null,
        institutionId: user.institutionId,
        kind: "renewal",
        ownerId: user.id,
        reference,
        status: { in: ["reviewing", "resubmitted"] },
      },
    });

    if (!request) {
      return null;
    }

    const allowed = await transition(
      db,
      request,
      actor,
      { action: "note", reference, text: "Review" },
      new Date()
    );

    if (!allowed) {
      return null;
    }

    const obligation = await db.evidenceObligation.findFirst({
      where: { pending: true, reference },
      select: { id: true },
    });

    if (!obligation) {
      return null;
    }

    const proof = await db.evidenceVersion.findFirst({
      where: {
        obligationId: obligation.id,
        reference,
        revision,
        status: "submitted",
      },
      select: { image: true },
    });

    return proof?.image ?? null;
  });
