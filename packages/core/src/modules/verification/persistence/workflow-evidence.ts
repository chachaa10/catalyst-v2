import type { DatabaseClient } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { evidenceRendition } from "@core/modules/verification/application/image-preview";
import type {
  EvidenceComplianceInput,
  EvidenceComplianceResult,
  EvidenceDecisionInput,
  EvidenceDecisionRepositoryValue,
  EvidenceDeskItemView,
  EvidenceDeskView,
  EvidenceReviewView,
  EvidenceRuleCreated,
  EvidenceRuleInput,
  EvidenceSubmissionInput,
  EvidenceSubmissionResult,
  EvidenceWorkflowResult,
} from "@core/modules/verification/application/ports/evidence-workflow-repository";
import type { VerificationNoticeEvent } from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  companyEvidenceCurrentAt,
  evidenceCorrectionEnd,
  evidenceDateFromInput,
  evidenceDateKey,
  evidenceDeadlineAt,
  evidenceRejectionCategories,
  evidenceRestrictedAt,
  evidenceReturnState,
  evidenceStatusAt,
  evidenceToday,
  normalizeEvidenceFormats,
} from "@core/modules/verification/domain/evidence";
import type { Actor } from "@core/shared/actor";
import { Effect, Option, Schema } from "effect";

import { transition } from "./workflow-queue";

type VerificationState =
  | "submitted"
  | "reviewing"
  | "revision"
  | "resubmitted"
  | "approved"
  | "rejected"
  | "withdrawn";

const companySelect = [
  "address",
  "employerUserId",
  "id",
  "industry",
  "institutionId",
  "registeredName",
  "slug",
] as const;

const activeUser = { banned: false, status: "active" } as const;

interface CompanyScope {
  address: string;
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
  expiry: string | null;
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
  company: { registeredName: string } | null;
  companyId: bigint;
  corrections: number;
  expiry: string | null;
  extensionStart: string | null;
  feedback: string | null;
  id: bigint;
  name: string;
  pending: boolean;
  reference: string | null;
  required: boolean;
  rule: RuleRow;
  ruleId: bigint;
  submitted: string | null;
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

const principal = async (db: DatabaseClient, actor: Actor) =>
  await db.orm.public.User.select("id", "institutionId")
    .where({
      ...activeUser,
      id: BigInt(actor.userId),
      role: actor.role,
    })
    .first();

const contactOf = async (db: DatabaseClient, userId: bigint) => {
  const user = await db.orm.public.User.select("email", "id", "role")
    .where({ id: userId })
    .first();

  return user === null
    ? null
    : { email: user.email, id: String(user.id), role: user.role };
};

const locationOfAddress = (address: string) => {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return { city: "", province: "" };
  }

  return {
    city: parts.length >= 2 ? (parts.at(-2) ?? "") : (parts[0] ?? ""),
    province: parts.length >= 2 ? (parts.at(-1) ?? "") : "",
  };
};

const versionPayloadSchema = Schema.fromJsonString(
  Schema.Struct({
    city: Schema.optional(Schema.String),
    organizationType: Schema.optional(Schema.String),
    province: Schema.optional(Schema.String),
  })
);

const payloadFieldsOf = (value: string) => {
  const parsed = Schema.decodeOption(versionPayloadSchema)(value);

  if (Option.isNone(parsed)) {
    return { city: "", organizationType: "", province: "" };
  }

  return {
    city: parsed.value.city?.trim() ?? "",
    organizationType: parsed.value.organizationType?.trim() ?? "",
    province: parsed.value.province?.trim() ?? "",
  };
};

const firstNonEmpty = (values: readonly string[]) =>
  values.find((value) => value.length > 0) ?? "";

const fallbackOrganizationType = (value: string) => {
  const trimmed = value.trim();

  if (trimmed.length === 0 || trimmed === "*" || trimmed === "all") {
    return "Not provided";
  }

  return trimmed;
};

const companyRequestFields = async (
  db: DatabaseClient,
  references: readonly string[],
  organizationType: string
) => {
  if (organizationType.length > 0 || references.length === 0) {
    return null;
  }

  const requests = await db.orm.public.VerificationRequest.select(
    "city",
    "organizationType",
    "province"
  )
    .where((r) => r.organizationType.neq(""))
    .where((r) => r.reference.in([...references]))
    .orderBy((r) => r.id.desc())
    .limit(20)
    .all();

  const [request] = requests;

  return request ?? null;
};

const queueFieldsForCompany = async (
  db: DatabaseClient,
  companyId: bigint,
  address: string,
  fallback: string
) => {
  const versions = await db.orm.public.RegistrationVersion.select(
    "payload",
    "reference"
  )
    .where({ companyId })
    .orderBy((v) => v.id.desc())
    .limit(40)
    .all();

  const payloads = versions.map((version) => payloadFieldsOf(version.payload));
  const references = versions.map((version) => version.reference);

  const storedOrganizationType = firstNonEmpty(
    payloads.map((item) => item.organizationType)
  );

  const request = await companyRequestFields(
    db,
    references,
    storedOrganizationType
  );

  const city = firstNonEmpty([
    ...payloads.map((item) => item.city),
    request?.city.trim() ?? "",
  ]);

  const province = firstNonEmpty([
    ...payloads.map((item) => item.province),
    request?.province.trim() ?? "",
  ]);

  const organizationType =
    storedOrganizationType.length > 0
      ? storedOrganizationType
      : (request?.organizationType.trim() ?? "");

  const parsed = locationOfAddress(address);

  return {
    city: firstNonEmpty([city, parsed.city]),
    organizationType: firstNonEmpty([
      organizationType,
      fallbackOrganizationType(fallback),
    ]),
    province: firstNonEmpty([province, parsed.province]),
  };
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

    const companies = await db.orm.public.Company.select(...companySelect)
      .where({ archivedAt: null, institutionId: user.institutionId })
      .where((c) =>
        or(
          c.status.in(["verified", "suspended"]),
          and(c.restorationPending.eq(true), c.status.eq("needs_revision"))
        )
      )
      .all();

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

  const companies = await db.orm.public.Company.select(...companySelect)
    .where({ archivedAt: null })
    .with((q) =>
      user.institutionId === null
        ? q
        : q.where({ institutionId: user.institutionId })
    )
    .where((c) =>
      and(
        or(
          c.employerUserId.eq(user.id),
          c.companyRepresentatives.some({
            isAuthorizedRepresentative: true,
            status: "active",
            userId: user.id,
          })
        ),
        or(
          c.status.in(["verified", "suspended"]),
          and(c.restorationPending.eq(true), c.status.eq("needs_revision"))
        )
      )
    )
    .all();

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
  expiry: row.expiry ?? "",
  feedback: row.feedback ?? "",
  revision: row.revision,
  ruleId: String(row.ruleId),
  ruleVersion: row.ruleVersion,
  status: row.status,
  submittedAt: row.submittedAt.toISOString(),
});

const dateFromRow = (value: string | null) =>
  value === null ? null : evidenceDateFromInput(value);

const obligationFacts = (item: {
  corrections: number;
  expiry: string | null;
  extensionStart: string | null;
  pending: boolean;
  required: boolean;
  submitted: string | null;
}) => ({
  corrections: item.corrections,
  expiry: dateFromRow(item.expiry),
  extensionStart: dateFromRow(item.extensionStart),
  pending: item.pending,
  required: item.required,
  submitted: dateFromRow(item.submitted),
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
    company: item.company?.registeredName ?? "",
    companyId: String(item.companyId),
    corrections: item.corrections,
    deadline: deadline === null ? "" : evidenceDateKey(deadline),
    expiry: item.expiry ?? "",
    extensionStart: item.extensionStart ?? "",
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
    submitted: item.submitted ?? "",
    version: item.version,
  } satisfies EvidenceDeskItemView;
};

const ownedRenewalReferences = async (db: DatabaseClient, context: Scope) => {
  if (!context.audit) {
    return new Set<string>();
  }

  const owned = await db.orm.public.VerificationRequest.select("reference")
    .where({
      completedAt: null,
      institutionId: context.institutionId,
      kind: "renewal",
      ownerId: context.user.id,
    })
    .where((r) => r.status.in(["reviewing", "resubmitted"]))
    .all();

  return new Set(owned.map((row) => String(row.reference)));
};

const rulesForInstitution = async (db: DatabaseClient, context: Scope) =>
  context.audit
    ? await db.orm.public.EvidenceRule.orderBy([
        (r) => r.name.asc(),
        (r) => r.version.desc(),
      ])
        .where({ institutionId: context.institutionId })
        .all()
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

export const readEvidenceDesk = async (
  db: DatabaseClient,
  actor: Actor,
  now: Date
) => {
  const context = await scope(db, actor);

  if (!context) {
    return null;
  }

  const obligations = await db.orm.public.EvidenceObligation.include(
    "company",
    (c) => c.select("registeredName")
  )
    .include("rule")
    .where((o) =>
      o.companyId.in(context.companies.map((company) => company.id))
    )
    .orderBy([(o) => o.companyId.asc(), (o) => o.name.asc()])
    .all();

  const versions = await db.orm.public.EvidenceVersion.select(
    "decidedAt",
    "expiry",
    "feedback",
    "id",
    "obligationId",
    "reference",
    "revision",
    "ruleId",
    "ruleVersion",
    "status",
    "submittedAt"
  )
    .where((v) => v.obligationId.in(obligations.map((item) => item.id)))
    .orderBy((v) => v.revision.desc())
    .all();

  const ownedReferences = await ownedRenewalReferences(db, context);
  const allRules = await rulesForInstitution(db, context);
  const latestByName = latestRulesByName(allRules);
  const groupedVersions = versionsByObligation(versions);
  const today = evidenceToday(now);

  const items = obligations.map((item) =>
    buildDeskItem({
      audit: context.audit,
      item,
      owned:
        item.reference !== null && ownedReferences.has(String(item.reference)),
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
  } satisfies EvidenceDeskView;
};

const ownedReviewAccess = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string,
  now: Date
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

  const request = await db.orm.public.VerificationRequest.where({
    completedAt: null,
    institutionId: user.institutionId,
    kind: "renewal",
    ownerId: user.id,
    reference,
  })
    .where((r) => r.status.in(["reviewing", "resubmitted"]))
    .first();

  if (!request) {
    return null;
  }

  const allowed = await transition(
    db,
    request,
    actor,
    { action: "note", reference, text: "Review" },
    now
  );

  return allowed ? request : null;
};

export const readEvidenceReview = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string,
  now: Date
) => {
  const request = await ownedReviewAccess(db, actor, reference, now);

  if (!request) {
    return null;
  }

  const obligation = await db.orm.public.EvidenceObligation.include(
    "company",
    (c) => c.select("registeredName")
  )
    .include("rule")
    .where({ pending: true, reference })
    .first();

  if (!obligation) {
    return null;
  }

  const version = await db.orm.public.EvidenceVersion.where({
    obligationId: obligation.id,
    reference,
    status: "submitted",
  })
    .orderBy((v) => v.revision.desc())
    .first();

  if (!version || version.ruleId !== obligation.ruleId) {
    return null;
  }

  const history = await db.orm.public.EvidenceVersion.select(
    "decidedAt",
    "expiry",
    "feedback",
    "id",
    "obligationId",
    "reference",
    "revision",
    "ruleId",
    "ruleVersion",
    "status",
    "submittedAt"
  )
    .where({ obligationId: obligation.id, status: "returned" })
    .orderBy((v) => v.revision.asc())
    .all();

  return {
    checklistVersion: version.ruleVersion,
    companyName: obligation.company?.registeredName ?? "",
    history: history.map((row) => submissionView(row)),
    obligationId: String(obligation.id),
    obligationVersion: obligation.version,
    reference,
    rule: ruleView(obligation.rule, true),
    submission: {
      expiry: version.expiry ?? "",
      revision: version.revision,
      ruleVersion: version.ruleVersion,
      submittedAt: version.submittedAt.toISOString(),
    },
    submitted: obligation.submitted ?? "",
  } satisfies EvidenceReviewView;
};

const emptyRuleResult = () =>
  ({
    auditEvents: [],
    noticeEvents: [],
    value: null,
  }) satisfies EvidenceWorkflowResult<EvidenceRuleCreated | null>;

export const defineEvidenceRuleRecord = async (
  db: DatabaseClient,
  actor: Actor,
  input: EvidenceRuleInput,
  now: Date
) => {
  const formats = normalizeEvidenceFormats(input.formats);

  if (formats === "") {
    return emptyRuleResult();
  }

  const context = await scope(db, actor);

  if (!context || !context.audit) {
    return emptyRuleResult();
  }

  const latest = await db.orm.public.EvidenceRule.select("id", "version")
    .where({ institutionId: context.institutionId, name: input.name })
    .orderBy((r) => r.version.desc())
    .first();

  const nextVersion = (latest?.version ?? 0) + 1;

  const created = await db.orm.public.EvidenceRule.create({
    actorId: context.user.id,
    alternatives: input.alternatives.trim(),
    applicability: input.applicability,
    correctionInstructions: input.correctionInstructions,
    createdAt: now,
    formats,
    institutionId: context.institutionId,
    instructions: input.instructions,
    justification: input.justification,
    maxKb: input.maxKb,
    name: input.name,
    organizationTypes: input.organizationTypes || "*",
    required: input.required,
    trackExpiry: input.trackExpiry,
    version: nextVersion,
  });

  return {
    auditEvents: [
      {
        action: "verification.evidence_rule.define",
        actorId: String(context.user.id),
        actorRole: actor.role,
        metadata: {
          applicability: input.applicability,
          formats,
          justification: input.justification,
          maxKb: input.maxKb,
          name: created.name,
          organizationTypes: created.organizationTypes,
          required: input.required,
          ruleId: String(created.id),
          trackExpiry: input.trackExpiry,
          version: created.version,
        },
        outcome: "done",
        previousValues: latest === null ? {} : { version: latest.version },
        reason: input.justification,
        targetId: String(context.institutionId),
        targetType: "institution",
      },
    ],
    noticeEvents: [],
    value: {
      id: String(created.id),
      name: created.name,
      version: created.version,
    },
  } satisfies EvidenceWorkflowResult<EvidenceRuleCreated | null>;
};

const representativeFor = async (db: DatabaseClient, company: CompanyScope) => {
  if (company.employerUserId !== null) {
    return company.employerUserId;
  }

  const representative = await db.orm.public.CompanyRepresentative.select(
    "userId"
  )
    .where({
      companyId: company.id,
      isAuthorizedRepresentative: true,
      status: "active",
    })
    .where((r) => r.userId.isNotNull())
    .orderBy((r) => r.createdAt.asc())
    .first();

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

  const rule = await db.orm.public.EvidenceRule.where({
    id: BigInt(value.ruleId),
    institutionId: context.institutionId,
  }).first();

  if (!company || !rule) {
    return null;
  }

  const recipient = await representativeFor(db, company);

  if (recipient === null) {
    return null;
  }

  const existing = await db.orm.public.EvidenceObligation.where({
    companyId: company.id,
    name: rule.name,
  }).first();

  if (existing !== null && existing.pending) {
    return null;
  }

  if (existing !== null && existing.ruleId === rule.id) {
    return null;
  }

  return { company, existing, recipient, rule };
};

const emptyComplianceResult = () =>
  ({
    auditEvents: [],
    noticeEvents: [],
    value: null,
  }) satisfies EvidenceWorkflowResult<EvidenceComplianceResult | null>;

export const requestEvidenceComplianceRecord = async (
  db: DatabaseClient,
  actor: Actor,
  input: EvidenceComplianceInput
) => {
  const target = await complianceTarget(db, actor, input);

  if (!target) {
    return emptyComplianceResult();
  }

  const { company, existing, recipient, rule } = target;

  const obligation =
    existing === null
      ? await db.orm.public.EvidenceObligation.select("id", "version").create({
          companyId: company.id,
          name: rule.name,
          required: rule.required,
          ruleId: rule.id,
        })
      : await db.orm.public.EvidenceObligation.select("id", "version")
          .where({ id: existing.id })
          .updateFirst({ required: rule.required, ruleId: rule.id });

  if (obligation === null) {
    return emptyComplianceResult();
  }

  const contact = await contactOf(db, recipient);

  const obligationText = [
    rule.instructions,
    `Allowed formats: ${rule.formats}. Maximum size: ${rule.maxKb} KB.`,
    rule.correctionInstructions,
  ].join("\n");

  const noticeEvents: EvidenceWorkflowResult<null>["noticeEvents"] =
    contact === null
      ? []
      : [
          {
            body: obligationText,
            dedupeKey: `evidence-request-${String(obligation.id)}-${String(rule.id)}-${contact.id}`,
            recipient: contact,
            relatedId: company.slug,
            relatedType: "company",
            title: `Company evidence requested: ${rule.name} version ${rule.version}`,
          },
        ];

  return {
    auditEvents: [
      {
        action: "verification.evidence.request",
        actorId: actor.userId,
        actorRole: actor.role,
        metadata: {
          companyId: String(company.id),
          obligationId: String(obligation.id),
          ruleId: String(rule.id),
          ruleName: rule.name,
          ruleVersion: rule.version,
        },
        outcome: "done",
        previousValues:
          existing === null
            ? {}
            : {
                obligationId: String(existing.id),
                ruleId: String(existing.ruleId),
              },
        reason: null,
        targetId: String(company.id),
        targetType: "company",
      },
    ],
    noticeEvents,
    value: {
      companyName: company.registeredName,
      obligationId: String(obligation.id),
      ruleName: rule.name,
      ruleVersion: rule.version,
    },
  } satisfies EvidenceWorkflowResult<EvidenceComplianceResult | null>;
};

const nextRevisionFor = async (
  db: DatabaseClient,
  reference: string | null
) => {
  if (reference === null) {
    return 1;
  }

  const latest = await db.orm.public.EvidenceVersion.select("revision")
    .where({ reference })
    .orderBy((v) => v.revision.desc())
    .first();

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

  const item = await db.orm.public.EvidenceObligation.include("rule")
    .where({ id: BigInt(value.id) })
    .first();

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
      : await db.orm.public.VerificationRequest.where({
          completedAt: null,
          institutionId: company.institutionId,
          kind: "renewal",
          reference: item.reference,
          status: "revision",
        }).first();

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

interface NextResubmitState {
  ownerId: bigint | null;
  status: "resubmitted";
}

const activeAuditor = async (
  db: DatabaseClient,
  input: { id: bigint; institutionId: bigint }
) =>
  await db.orm.public.User.select("id")
    .where({
      ...activeUser,
      id: input.id,
      institutionId: input.institutionId,
      role: "auditor",
    })
    .first();

const prepareSubmission = async (
  db: DatabaseClient,
  target: SubmissionTarget,
  value: EvidenceSubmissionInput,
  now: Date
) => {
  const today = evidenceToday(now);
  const proof = await submissionProofFor(target.item.rule, value, today);

  if (!proof) {
    return null;
  }

  let nextResubmit: NextResubmitState | null = null;

  if (target.request !== null) {
    if (target.request.status !== "revision") {
      return null;
    }

    const owner =
      target.request.ownerId === null
        ? null
        : await activeAuditor(db, {
            id: target.request.ownerId,
            institutionId: target.company.institutionId,
          });

    nextResubmit = {
      ownerId: owner?.id ?? null,
      status: "resubmitted",
    };
  }

  const reference =
    target.request === null
      ? `REN-${crypto.randomUUID()}`
      : target.request.reference;

  const changed = await db.orm.public.EvidenceObligation.where({
    id: target.item.id,
    version: target.item.version,
  }).updateAndCount((x, { fns }) => ({
    feedback: null,
    pending: true,
    reference,
    submitted: evidenceDateKey(today),
    version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
  }));

  if (changed === 0) {
    return null;
  }

  return { nextResubmit, now, proof, reference, today };
};

type PreparedSubmission = NonNullable<
  Awaited<ReturnType<typeof prepareSubmission>>
>;

const submitRenewalRequest = async (
  db: DatabaseClient,
  target: SubmissionTarget,
  prepared: PreparedSubmission
) => {
  if (target.request === null || prepared.nextResubmit === null) {
    const fields = await queueFieldsForCompany(
      db,
      target.company.id,
      target.company.address,
      target.item.rule.organizationTypes
    );

    await db.orm.public.VerificationRequest.create({
      applicantId: target.context.user.id,
      city: fields.city,
      companyName: target.company.registeredName,
      duplicates: [],
      events: (e) =>
        e.create({
          action: "submit",
          actorId: target.context.user.id,
          newValues: { status: "submitted" },
          previousValues: {},
        }),
      industry: target.company.industry,
      institutionId: target.company.institutionId,
      kind: "renewal",
      missing: [],
      organizationType: fields.organizationType,
      province: fields.province,
      reference: prepared.reference,
    });

    const noticeEvents: VerificationNoticeEvent[] = [];

    return { noticeEvents, ok: true };
  }

  const { request } = target;
  const next = prepared.nextResubmit;

  const updated = await db.orm.public.VerificationRequest.where({
    id: request.id,
    version: request.version,
  }).updateAndCount((x, { fns }) => ({
    ...next,
    activityAt: next.ownerId === null ? null : prepared.now,
    reminded: false,
    resubmittedAt: prepared.now,
    version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
  }));

  if (updated === 0) {
    const noticeEvents: VerificationNoticeEvent[] = [];

    return { noticeEvents, ok: false };
  }

  await db.orm.public.VerificationEvent.create({
    action: "resubmit",
    actorId: target.context.user.id,
    newValues: {
      ownerId: next.ownerId === null ? null : String(next.ownerId),
      status: "resubmitted",
    },
    ownerId: next.ownerId,
    previousOwner: request.ownerId,
    previousValues: {
      ownerId: request.ownerId === null ? null : String(request.ownerId),
      status: request.status,
    },
    reason: null,
    reference: prepared.reference,
  });

  const noticeEvents: VerificationNoticeEvent[] = [];

  if (next.ownerId !== null) {
    const recipient = await contactOf(db, next.ownerId);

    if (recipient !== null) {
      noticeEvents.push({
        body: prepared.reference,
        recipient,
        relatedId: prepared.reference,
        relatedType: "verification_request",
        title: "Verification request: resubmit",
      });
    }
  }

  return { noticeEvents, ok: true };
};

const evidenceSubmitAudit = (input: {
  actor: Actor;
  companyId: bigint;
  expiryLabel: string;
  item: {
    id: bigint;
    pending: boolean;
    reference: string | null;
    rule: { name: string; version: number };
    submitted: string | null;
    version: number;
  };
  reference: string;
  revision: number;
  userId: bigint;
}) =>
  [
    {
      action: "verification.evidence.submit",
      actorId: String(input.userId),
      actorRole: input.actor.role,
      metadata: {
        companyId: String(input.companyId),
        expiry: input.expiryLabel,
        obligationId: String(input.item.id),
        reference: input.reference,
        revision: input.revision,
        ruleName: input.item.rule.name,
        ruleVersion: input.item.rule.version,
      },
      outcome: "done",
      previousValues: {
        obligationVersion: input.item.version,
        pending: input.item.pending,
        reference: input.item.reference,
        submitted: input.item.submitted,
      },
      reason: null,
      targetId: String(input.companyId),
      targetType: "company",
    },
  ] satisfies AuditInput[];

const emptySubmissionResult = () =>
  ({
    auditEvents: [],
    noticeEvents: [],
    value: null,
  }) satisfies EvidenceWorkflowResult<EvidenceSubmissionResult | null>;

export const submitEvidenceRecord = async (
  db: DatabaseClient,
  actor: Actor,
  input: EvidenceSubmissionInput,
  now: Date
) => {
  const target = await submissionTarget(db, actor, input);

  if (!target) {
    return emptySubmissionResult();
  }

  const prepared = await prepareSubmission(db, target, input, now);

  if (!prepared) {
    return emptySubmissionResult();
  }

  const { company, context, item } = target;
  const submitted = await submitRenewalRequest(db, target, prepared);

  if (!submitted.ok) {
    return emptySubmissionResult();
  }

  const revision = await nextRevisionFor(db, target.request?.reference ?? null);

  await db.orm.public.EvidenceVersion.create({
    expiry:
      prepared.proof.expiry === null
        ? null
        : evidenceDateKey(prepared.proof.expiry),
    image: prepared.proof.image,
    obligationId: item.id,
    reference: prepared.reference,
    revision,
    ruleId: item.rule.id,
    ruleVersion: item.rule.version,
    status: "submitted",
  });

  const expiryLabel =
    prepared.proof.expiry === null
      ? ""
      : evidenceDateKey(prepared.proof.expiry);

  return {
    auditEvents: evidenceSubmitAudit({
      actor,
      companyId: company.id,
      expiryLabel,
      item,
      reference: prepared.reference,
      revision,
      userId: context.user.id,
    }),
    noticeEvents: submitted.noticeEvents,
    value: {
      expiry: expiryLabel,
      reference: prepared.reference,
      revision,
      ruleName: item.rule.name,
      ruleVersion: item.rule.version,
    },
  } satisfies EvidenceWorkflowResult<EvidenceSubmissionResult | null>;
};

const decisionTarget = async (
  db: DatabaseClient,
  actor: Actor,
  value: EvidenceDecisionInput
) => {
  const context = await scope(db, actor);

  if (!context || !context.audit) {
    return null;
  }

  const item = await db.orm.public.EvidenceObligation.include("rule")
    .where({ id: BigInt(value.id) })
    .first();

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

  const request = await db.orm.public.VerificationRequest.where({
    completedAt: null,
    institutionId: context.institutionId,
    kind: "renewal",
    ownerId: context.user.id,
    reference: item.reference,
  })
    .where((r) => r.status.in(["reviewing", "resubmitted"]))
    .first();

  if (!request) {
    return null;
  }

  const version = await db.orm.public.EvidenceVersion.where({
    obligationId: item.id,
    reference: item.reference,
    revision: value.submissionRevision,
    status: "submitted",
  }).first();

  return !version || version.ruleId !== item.ruleId
    ? null
    : { context, item, request, version };
};

const decisionFeedback = (value: EvidenceDecisionInput) => {
  const feedback = (value.feedback ?? "").trim();

  if (value.action === "revision" && feedback === "") {
    return null;
  }

  if (
    value.action === "reject" &&
    (feedback === "" ||
      !evidenceRejectionCategories.some(
        (category) => category === value.category
      ))
  ) {
    return null;
  }

  return feedback;
};

const decisionAllowed = (
  value: EvidenceDecisionInput,
  version: { expiry: string | null },
  today: Date
) => {
  const expiry = dateFromRow(version.expiry);

  return !(
    value.action === "approve" &&
    expiry !== null &&
    expiry.getTime() <= today.getTime()
  );
};

type DecisionTarget = NonNullable<Awaited<ReturnType<typeof decisionTarget>>>;

const dateKeyOrNull = (value: Date | null) =>
  value === null ? null : evidenceDateKey(value);

const obligationUpdateFor = (
  value: EvidenceDecisionInput,
  version: { expiry: string | null },
  returned: ReturnType<typeof evidenceReturnState>,
  feedback: string
) => {
  if (value.action === "approve") {
    return {
      corrections: 0,
      expiry: version.expiry,
      extensionStart: null,
      feedback: null,
      pending: false,
      reference: null,
      submitted: null,
    };
  }

  if (value.action === "reject") {
    return {
      corrections: returned.corrections,
      extensionStart: dateKeyOrNull(returned.extensionStart),
      feedback,
      pending: false,
      reference: null,
    };
  }

  return {
    corrections: returned.corrections,
    extensionStart: dateKeyOrNull(returned.extensionStart),
    feedback,
    pending: false,
  };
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

const decisionTransitionText = (
  value: EvidenceDecisionInput,
  feedback: string
) => {
  if (value.action === "revision") {
    return feedback;
  }

  if (value.action === "reject") {
    return `${value.category ?? ""}: ${feedback}`;
  }

  return "Approved";
};

const decisionVersionStatus = (action: EvidenceDecisionInput["action"]) => {
  if (action === "approve") {
    return "approved";
  }

  if (action === "reject") {
    return "rejected";
  }

  return "returned";
};

const decisionRequestData =
  (
    next: { ownerId: bigint | null; status: VerificationState },
    action: EvidenceDecisionInput["action"],
    now: Date
  ) =>
  (
    x: { version: number },
    {
      fns,
    }: {
      fns: {
        raw: (
          strings: TemplateStringsArray,
          ...values: unknown[]
        ) => { returns: (codec: string) => number };
      };
    }
  ) => ({
    ...next,
    activityAt: action === "approve" ? now : null,
    completedAt: action === "approve" || action === "reject" ? now : null,
    reminded: false,
    version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
  });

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
      text: decisionTransitionText(value, feedback),
    },
    now
  );

  if (!next) {
    return null;
  }

  const requestUpdate = await db.orm.public.VerificationRequest.where({
    id: request.id,
    ownerId: context.user.id,
    version: request.version,
  })
    .where((r) => r.status.in(["reviewing", "resubmitted"]))
    .updateAndCount((x, { fns }) => ({
      ...decisionRequestData(next, value.action, now),
      version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
    }));

  if (requestUpdate === 0) {
    return null;
  }

  const versionUpdate = await db.orm.public.EvidenceVersion.where({
    id: version.id,
    status: "submitted",
  }).updateAndCount({
    decidedAt: now,
    feedback: value.action === "revision" ? feedback : null,
    status: decisionVersionStatus(value.action),
  });

  if (versionUpdate === 0) {
    return null;
  }

  const returned = evidenceReturnState(obligationFacts(item), today);

  const changed = await db.orm.public.EvidenceObligation.where({
    id: item.id,
    version: item.version,
  }).updateAndCount((x, { fns }) => ({
    ...obligationUpdateFor(value, version, returned, feedback),
    version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
  }));

  if (changed === 0) {
    return null;
  }

  return {
    expiryLabel: version.expiry ?? "",
    next,
    windowEnd:
      value.action === "revision" ? decisionWindowEnd(item, returned) : null,
  };
};

type AppliedDecision = NonNullable<Awaited<ReturnType<typeof applyDecision>>>;

const decisionOutcomeAction = (action: EvidenceDecisionInput["action"]) => {
  if (action === "approve") {
    return "approved" as const;
  }

  if (action === "reject") {
    return "rejected" as const;
  }

  return "returned" as const;
};

const decisionOutcome = (
  value: EvidenceDecisionInput,
  target: DecisionTarget,
  applied: AppliedDecision
) => ({
  action: decisionOutcomeAction(value.action),
  correctionDeadline:
    value.action === "revision" && applied.windowEnd !== null
      ? evidenceDateKey(applied.windowEnd)
      : "",
  expiry: value.action === "approve" ? applied.expiryLabel : "",
  reference: target.request.reference,
  ruleName: target.item.rule.name,
  ruleVersion: target.version.ruleVersion,
});

const restorationCandidateFor = async (
  db: DatabaseClient,
  companyId: bigint,
  today: Date
) => {
  const company = await db.orm.public.Company.select(
    "id",
    "restorationPending",
    "status"
  )
    .where({ id: companyId })
    .first();

  if (
    company === null ||
    !company.restorationPending ||
    company.status !== "needs_revision"
  ) {
    return null;
  }

  const obligations = await db.orm.public.EvidenceObligation.select(
    "expiry",
    "required"
  )
    .include("rule", (r) => r.select("trackExpiry"))
    .where({ companyId: company.id })
    .all();

  const current = companyEvidenceCurrentAt(
    obligations.map((item) => ({
      expiry: dateFromRow(item.expiry),
      required: item.required,
      trackExpiry: item.rule?.trackExpiry ?? false,
    })),
    today
  );

  return current ? { companyId: String(company.id) } : null;
};

const decisionDetailFor = (value: EvidenceDecisionInput, feedback: string) => {
  if (value.action === "reject") {
    return `Category: ${value.category ?? ""}. ${feedback}`;
  }

  return feedback;
};

const decisionBlockedFor = (value: EvidenceDecisionInput) =>
  value.action === "reject" &&
  ["False documents", "Suspected fraud", "Serious violation"].includes(
    value.category ?? ""
  );

const blockEvidenceApplicant = async (
  db: DatabaseClient,
  request: { applicantId: bigint },
  value: EvidenceDecisionInput
) => {
  if (!decisionBlockedFor(value)) {
    return;
  }

  await db.orm.public.RegistrationDesk.upsert({
    create: { applicantId: request.applicantId, blocked: true },
    update: { blocked: true },
    conflictOn: ["applicantId"],
  });
};

const decisionEventText = (
  value: EvidenceDecisionInput,
  feedback: string,
  detail: string
) => {
  if (value.action === "revision") {
    return feedback;
  }

  if (value.action === "reject") {
    return detail;
  }

  return null;
};

const evidenceDecisionEvent = async (
  db: DatabaseClient,
  target: DecisionTarget,
  value: EvidenceDecisionInput,
  applied: AppliedDecision,
  actorId: bigint,
  feedback: string,
  detail: string
) => {
  const { item, request } = target;

  await db.orm.public.VerificationEvent.create({
    action: value.action,
    actorId,
    newValues: {
      category: value.action === "reject" ? (value.category ?? null) : null,
      ownerId:
        applied.next.ownerId === null ? null : String(applied.next.ownerId),
      status: applied.next.status,
    },
    ownerId: applied.next.ownerId,
    previousOwner: request.ownerId,
    previousValues: {
      category: null,
      ownerId: request.ownerId === null ? null : String(request.ownerId),
      status: request.status,
    },
    reason: detail.length > 0 ? detail : null,
    reference: request.reference,
    text: decisionEventText(value, feedback, detail),
  });

  return item.id;
};

const decisionDeadlineText = (windowEnd: Date | null) =>
  windowEnd === null
    ? ""
    : ` Submit corrected evidence by ${evidenceDateKey(windowEnd)} to keep recruitment eligibility while it waits for review.`;

const decisionNoticeBody = (
  value: EvidenceDecisionInput,
  request: { reference: string },
  feedback: string,
  detail: string,
  deadline: string,
  expiryLabel: string
) => {
  if (value.action === "approve") {
    return `${request.reference} approved. New expiry: ${expiryLabel || "none"}. Other restrictions still apply.`;
  }

  if (value.action === "reject") {
    return `${request.reference} rejected. ${detail}`;
  }

  return `${request.reference} returned. ${feedback}${deadline}`;
};

const decisionNoticeTitle = (
  value: EvidenceDecisionInput,
  item: { rule: { name: string } }
) => {
  if (value.action === "approve") {
    return `Evidence approved: ${item.rule.name}`;
  }

  if (value.action === "reject") {
    return `Evidence rejected: ${item.rule.name}`;
  }

  return `Evidence returned for correction: ${item.rule.name}`;
};

const evidenceDecisionNotices = async (
  db: DatabaseClient,
  request: { applicantId: bigint; reference: string },
  item: { id: bigint; rule: { name: string } },
  value: EvidenceDecisionInput,
  feedback: string,
  detail: string,
  deadline: string,
  expiryLabel: string
) => {
  const recipient = await contactOf(db, request.applicantId);
  const noticeEvents: VerificationNoticeEvent[] = [];

  if (recipient === null) {
    return noticeEvents;
  }

  noticeEvents.push({
    body: decisionNoticeBody(
      value,
      request,
      feedback,
      detail,
      deadline,
      expiryLabel
    ),
    dedupeKey: `verification-evidence-${String(item.id)}-${value.action}-${String(value.submissionRevision)}-${recipient.id}`,
    recipient,
    relatedId: request.reference,
    relatedType: "verification_request",
    title: decisionNoticeTitle(value, item),
  });

  return noticeEvents;
};

const evidenceDecisionAudit = (input: {
  actor: Actor;
  actorId: bigint;
  detail: string;
  expiryLabel: string;
  item: {
    companyId: bigint;
    corrections: number;
    id: bigint;
    pending: boolean;
    rule: { name: string };
    version: number;
  };
  request: { reference: string };
  target: { version: { ruleVersion: number; status: string } };
  value: EvidenceDecisionInput;
}) =>
  [
    {
      action: `verification.evidence.${input.value.action}`,
      actorId: String(input.actorId),
      actorRole: input.actor.role,
      metadata: {
        category:
          input.value.action === "reject"
            ? (input.value.category ?? null)
            : null,
        companyId: String(input.item.companyId),
        decision: input.value.action,
        expiry: input.expiryLabel,
        obligationId: String(input.item.id),
        reference: input.request.reference,
        ruleName: input.item.rule.name,
        ruleVersion: input.target.version.ruleVersion,
        submissionRevision: input.value.submissionRevision,
      },
      outcome: "done",
      previousValues: {
        corrections: input.item.corrections,
        obligationVersion: input.item.version,
        pending: input.item.pending,
        status: input.target.version.status,
      },
      reason: input.detail.length > 0 ? input.detail : null,
      targetId: String(input.item.companyId),
      targetType: "company",
    },
  ] satisfies AuditInput[];

const emptyDecisionResult = () =>
  ({
    auditEvents: [],
    noticeEvents: [],
    value: null,
  }) satisfies EvidenceWorkflowResult<EvidenceDecisionRepositoryValue | null>;

export const decideEvidenceRecord = async (
  db: DatabaseClient,
  actor: Actor,
  input: EvidenceDecisionInput,
  now: Date
) => {
  const target = await decisionTarget(db, actor, input);

  if (target === null) {
    return emptyDecisionResult();
  }

  const feedback = decisionFeedback(input);

  if (feedback === null) {
    return emptyDecisionResult();
  }

  const today = evidenceToday(now);

  if (!decisionAllowed(input, target.version, today)) {
    return emptyDecisionResult();
  }

  const applied = await applyDecision(
    db,
    actor,
    target,
    input,
    feedback,
    now,
    today
  );

  if (applied === null) {
    return emptyDecisionResult();
  }

  const { item, request } = target;
  const { expiryLabel, windowEnd } = applied;
  const deadline = decisionDeadlineText(windowEnd);
  const detail = decisionDetailFor(input, feedback);
  const actorId = BigInt(actor.userId);

  await blockEvidenceApplicant(db, request, input);
  await evidenceDecisionEvent(
    db,
    target,
    input,
    applied,
    actorId,
    feedback,
    detail
  );

  const noticeEvents = await evidenceDecisionNotices(
    db,
    request,
    item,
    input,
    feedback,
    detail,
    deadline,
    expiryLabel
  );

  const auditEvents: AuditInput[] = evidenceDecisionAudit({
    actor,
    actorId,
    detail,
    expiryLabel,
    item,
    request,
    target,
    value: input,
  });

  const restoration =
    input.action === "approve"
      ? await restorationCandidateFor(db, item.companyId, today)
      : null;

  return {
    auditEvents,
    noticeEvents,
    value: {
      decision: decisionOutcome(input, target, applied),
      restoration,
    },
  } satisfies EvidenceWorkflowResult<EvidenceDecisionRepositoryValue | null>;
};

export const readEvidencePreview = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string,
  revision: number,
  now: Date
) => {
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

  const request = await db.orm.public.VerificationRequest.where({
    completedAt: null,
    institutionId: user.institutionId,
    kind: "renewal",
    ownerId: user.id,
    reference,
  })
    .where((r) => r.status.in(["reviewing", "resubmitted"]))
    .first();

  if (!request) {
    return null;
  }

  const allowed = await transition(
    db,
    request,
    actor,
    { action: "note", reference, text: "Review" },
    now
  );

  if (!allowed) {
    return null;
  }

  const obligation = await db.orm.public.EvidenceObligation.select("id")
    .where({ pending: true, reference })
    .first();

  if (!obligation) {
    return null;
  }

  const proof = await db.orm.public.EvidenceVersion.select("image")
    .where({
      obligationId: obligation.id,
      reference,
      revision,
      status: "submitted",
    })
    .first();

  return proof?.image ?? null;
};
