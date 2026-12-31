import type { DatabaseClient } from "@catalyst-v2/db";
import { and } from "@catalyst-v2/db";
import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  DuplicateComparison,
  DuplicateComparisonCandidate,
  DuplicateComparisonSide,
  DuplicateHistoryRequest,
  VerificationNoticeEvent,
  WorkflowResult,
} from "@core/modules/verification/application/ports/verification-workflow-repository";
import type {
  DuplicateInput,
  DuplicateReason,
} from "@core/modules/verification/domain/duplicate-review";
import {
  duplicateReasonLabels,
  duplicateReasonsFor,
  duplicateReviewStatuses,
  duplicateReviewStatusLabels,
  splitDuplicateBranches,
} from "@core/modules/verification/domain/duplicate-review";
import type { Actor } from "@core/shared/actor";

interface MatchedCompany {
  readonly address: string;
  readonly branches: readonly string[];
  readonly companyId: bigint;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly reasons: readonly DuplicateReason[];
  readonly registeredName: string;
  readonly registrationNumber: string | null;
}

const candidateStatuses = [
  "draft",
  "needs_revision",
  "pending_verification",
  "verified",
  "suspended",
  "inactive",
] as const;

const findMatchedCompanies = async (
  db: DatabaseClient,
  input: DuplicateInput & {
    readonly excludeCompanyId: bigint;
    readonly institutionId: bigint;
  }
) => {
  const rows = await db.orm.public.Company.select(
    "address",
    "contactEmail",
    "contactPhone",
    "id",
    "registeredName",
    "registrationNumber",
    "status"
  )
    .where({
      institutionId: input.institutionId,
      archivedAt: null,
      mergedIntoId: null,
    })
    .where((c) =>
      and(c.id.neq(input.excludeCompanyId), c.status.in([...candidateStatuses]))
    )
    .orderBy((c) => c.id.asc())
    .limit(100)
    .all();

  if (!rows.length) {
    return [] satisfies MatchedCompany[];
  }

  const ids = rows.map((row) => row.id);

  const versions = await db.orm.public.RegistrationVersion.select("companyId")
    .where((v) => v.companyId.in(ids))
    .distinct("companyId")
    .all();

  const submittedIds = new Set(versions.map((row) => row.companyId));

  const eligible = rows.filter(
    (row) => row.status === "verified" || submittedIds.has(row.id)
  );

  if (!eligible.length) {
    return [] satisfies MatchedCompany[];
  }

  const branches = await db.orm.public.CompanyBranch.select(
    "address",
    "companyId"
  )
    .where((b) => b.companyId.in(eligible.map((row) => row.id)))
    .orderBy((b) => b.id.asc())
    .all();

  const branchMap = new Map<bigint, string[]>();

  for (const branch of branches) {
    const list = branchMap.get(branch.companyId) ?? [];
    list.push(branch.address);
    branchMap.set(branch.companyId, list);
  }

  const matched: MatchedCompany[] = [];

  for (const row of eligible) {
    const reasons = duplicateReasonsFor(input, {
      address: row.address,
      branches: branchMap.get(row.id) ?? [],
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      registeredName: row.registeredName,
      registrationNumber: row.registrationNumber,
    });

    if (reasons.length) {
      matched.push({
        address: row.address,
        branches: branchMap.get(row.id) ?? [],
        companyId: row.id,
        contactEmail: row.contactEmail,
        contactPhone: row.contactPhone,
        reasons,
        registeredName: row.registeredName,
        registrationNumber: row.registrationNumber,
      });
    }
  }

  return matched;
};

export const findDuplicateCandidates = async (
  db: DatabaseClient,
  input: DuplicateInput & {
    readonly excludeCompanyId: bigint;
    readonly institutionId: bigint;
  }
) => await findMatchedCompanies(db, input);

interface ReciprocalChanges {
  readonly creates: {
    candidateCompanyId: bigint;
    companyId: bigint;
    institutionId: bigint;
    reasons: DuplicateReason[];
    reference: string;
  }[];
  readonly reasonUpdates: { id: bigint; reasons: DuplicateReason[] }[];
}

const collectReciprocalChanges = (input: {
  readonly actorCompanyId: bigint;
  readonly existingByReference: ReadonlyMap<
    string,
    { readonly id: bigint; readonly status: string }
  >;
  readonly institutionId: bigint;
  readonly latest: ReadonlyMap<string, bigint>;
  readonly matched: readonly MatchedCompany[];
  readonly requests: readonly { readonly reference: string }[];
}) => {
  const changes: ReciprocalChanges = { creates: [], reasonUpdates: [] };

  for (const request of input.requests) {
    const otherCompanyId = input.latest.get(request.reference);

    if (
      otherCompanyId === undefined ||
      otherCompanyId === input.actorCompanyId
    ) {
      continue;
    }

    const match = input.matched.find(
      (item) => item.companyId === otherCompanyId
    );

    const existing = input.existingByReference.get(request.reference);

    if (existing) {
      if (existing.status === "possible" && match) {
        changes.reasonUpdates.push({
          id: existing.id,
          reasons: [...match.reasons],
        });
      }

      continue;
    }

    changes.creates.push({
      candidateCompanyId: input.actorCompanyId,
      companyId: otherCompanyId,
      institutionId: input.institutionId,
      reasons: [...(match?.reasons ?? [])],
      reference: request.reference,
    });
  }

  return changes;
};

const addReciprocalCandidates = async (
  db: DatabaseClient,
  input: {
    readonly actorCompanyId: bigint;
    readonly institutionId: bigint;
    readonly matched: readonly MatchedCompany[];
    readonly reference: string;
  }
) => {
  if (!input.matched.length) {
    return;
  }

  const matchedIds = input.matched.map((item) => item.companyId);

  const versions = await db.orm.public.RegistrationVersion.select(
    "companyId",
    "reference",
    "revision"
  )
    .where((v) => v.companyId.in(matchedIds))
    .orderBy((v) => v.revision.desc())
    .all();

  const latest = new Map<string, bigint>();

  for (const version of versions) {
    if (!latest.has(version.reference)) {
      latest.set(version.reference, version.companyId);
    }
  }

  const references = [...latest.keys()].filter(
    (reference) => reference !== input.reference
  );

  if (!references.length) {
    return;
  }

  const requests = await db.orm.public.VerificationRequest.select("reference")
    .where({
      institutionId: input.institutionId,
      completedAt: null,
    })
    .where((r) =>
      and(r.reference.in(references), r.kind.in(["registration", "proposal"]))
    )
    .all();

  const existingReviews = await db.orm.public.CompanyDuplicateReview.where({
    candidateCompanyId: input.actorCompanyId,
  })
    .where((r) => r.reference.in(references))
    .all();

  const existingByReference = new Map<string, (typeof existingReviews)[number]>(
    existingReviews.map((review) => [review.reference, review])
  );

  const { creates, reasonUpdates } = collectReciprocalChanges({
    actorCompanyId: input.actorCompanyId,
    existingByReference,
    institutionId: input.institutionId,
    latest,
    matched: input.matched,
    requests,
  });

  await Promise.all(
    reasonUpdates.map(
      async (update) =>
        await db.orm.public.CompanyDuplicateReview.where({
          id: update.id,
        }).updateFirst({ reasons: update.reasons })
    )
  );

  if (creates.length) {
    await db.orm.public.CompanyDuplicateReview.createAndCount(creates);
  }
};

export const syncDuplicateCandidates = async (
  db: DatabaseClient,
  input: {
    readonly actorCompanyId: bigint;
    readonly fields: DuplicateInput;
    readonly institutionId: bigint;
    readonly matched: readonly MatchedCompany[];
    readonly reference: string;
  }
) => {
  const existing = await db.orm.public.CompanyDuplicateReview.where({
    reference: input.reference,
  }).all();

  const matchedIds = new Set(input.matched.map((item) => item.companyId));

  const reasonUpdates: { id: bigint; reasons: DuplicateReason[] }[] = [];

  const creates: {
    candidateCompanyId: bigint;
    companyId: bigint;
    institutionId: bigint;
    reasons: DuplicateReason[];
    reference: string;
  }[] = [];

  for (const match of input.matched) {
    const prior = existing.find(
      (item) => item.candidateCompanyId === match.companyId
    );

    if (prior) {
      if (prior.status === "possible") {
        reasonUpdates.push({ id: prior.id, reasons: [...match.reasons] });
      }

      continue;
    }

    creates.push({
      candidateCompanyId: match.companyId,
      companyId: input.actorCompanyId,
      institutionId: input.institutionId,
      reasons: [...match.reasons],
      reference: input.reference,
    });
  }

  await Promise.all(
    reasonUpdates.map(
      async (update) =>
        await db.orm.public.CompanyDuplicateReview.where({
          id: update.id,
        }).updateFirst({ reasons: update.reasons })
    )
  );

  if (creates.length) {
    await db.orm.public.CompanyDuplicateReview.createAndCount(creates);
  }

  const stale = existing.filter(
    (item) =>
      item.status === "possible" && !matchedIds.has(item.candidateCompanyId)
  );

  if (stale.length) {
    await db.orm.public.CompanyDuplicateReview.where((r) =>
      r.id.in(stale.map((item) => item.id))
    ).deleteAndCount();
  }

  await addReciprocalCandidates(db, {
    actorCompanyId: input.actorCompanyId,
    institutionId: input.institutionId,
    matched: input.matched,
    reference: input.reference,
  });
};

const readCompanyHistory = async (db: DatabaseClient, companyId: bigint) => {
  const versions = await db.orm.public.RegistrationVersion.select("reference")
    .where({ companyId })
    .distinct("reference")
    .all();

  const references = versions.map((version) => version.reference);

  if (!references.length) {
    return [] satisfies DuplicateHistoryRequest[];
  }

  const requests = await db.orm.public.VerificationRequest.select(
    "completedAt",
    "kind",
    "reference",
    "status",
    "submittedAt"
  )
    .include("events", (event) =>
      event
        .select("action", "createdAt")
        .where((entry) =>
          entry.action.in([
            "submit",
            "revision",
            "resubmit",
            "approve",
            "reject",
            "withdraw",
          ])
        )
        .orderBy((entry) => entry.id.asc())
    )
    .where((r) => r.reference.in(references))
    .orderBy((r) => r.id.asc())
    .all();

  return requests.map((request) => ({
    completedAt: request.completedAt?.toISOString() ?? null,
    events: request.events.map((event) => ({
      action: event.action,
      at: event.createdAt.toISOString(),
    })),
    kind: request.kind,
    reference: request.reference,
    status: request.status,
    submittedAt: request.submittedAt.toISOString(),
  }));
};

const comparisonCandidate = (input: {
  readonly branches: readonly string[];
  readonly company: {
    readonly address: string;
    readonly id: bigint;
    readonly registeredName: string;
    readonly registrationNumber: string | null;
    readonly status: string;
    readonly verifiedAt: Date | null;
  };
  readonly history: readonly DuplicateHistoryRequest[];
  readonly resolvedByName: string | null;
  readonly review: {
    readonly reason: string | null;
    readonly reasons: readonly string[];
    readonly resolvedAt: Date | null;
    readonly status: string;
  };
}) => {
  const status =
    duplicateReviewStatuses.find((item) => item === input.review.status) ??
    "possible";

  return {
    address: input.company.address,
    branches: input.branches,
    companyId: String(input.company.id),
    history: input.history,
    name: input.company.registeredName,
    reason: input.review.reason,
    reasons: input.review.reasons.filter(
      (reason): reason is DuplicateReason => reason in duplicateReasonLabels
    ),
    registrationNumber: input.company.registrationNumber ?? "",
    resolvedAt: input.review.resolvedAt?.toISOString() ?? null,
    resolvedByName: input.resolvedByName,
    status,
    statusLabel: duplicateReviewStatusLabels[status],
    verificationStatus: input.company.status,
    verifiedAt: input.company.verifiedAt?.toISOString() ?? null,
  };
};

export const readDuplicateComparison = async (
  db: DatabaseClient,
  input: {
    readonly companyId: bigint;
    readonly fields: DuplicateInput;
    readonly reference: string;
  }
) => {
  const reviews = await db.orm.public.CompanyDuplicateReview.where({
    reference: input.reference,
    companyId: input.companyId,
  })
    .orderBy((r) => r.id.asc())
    .all();

  const candidateIds = reviews.map((review) => review.candidateCompanyId);

  const [companies, branches, resolvedBy] = await Promise.all([
    candidateIds.length
      ? db.orm.public.Company.select(
          "address",
          "id",
          "registeredName",
          "registrationNumber",
          "status",
          "verifiedAt"
        )
          .where((c) => c.id.in(candidateIds))
          .all()
      : Promise.resolve([]),
    candidateIds.length
      ? db.orm.public.CompanyBranch.select("address", "companyId")
          .where((b) => b.companyId.in(candidateIds))
          .orderBy((b) => b.id.asc())
          .all()
      : Promise.resolve([]),
    db.orm.public.User.select("id", "name")
      .where((u) =>
        u.id.in(
          reviews
            .map((review) => review.resolvedById)
            .filter((id): id is bigint => id !== null)
        )
      )
      .all(),
  ]);

  const branchMap = new Map<bigint, string[]>();

  for (const branch of branches) {
    const list = branchMap.get(branch.companyId) ?? [];
    list.push(branch.address);
    branchMap.set(branch.companyId, list);
  }

  const companyMap = new Map(companies.map((company) => [company.id, company]));
  const resolvedMap = new Map(resolvedBy.map((user) => [user.id, user.name]));

  const historyIds = [
    ...new Set([input.companyId, ...companies.map((company) => company.id)]),
  ];

  const histories = new Map(
    await Promise.all(
      historyIds.map(
        async (companyId) =>
          [companyId, await readCompanyHistory(db, companyId)] as const
      )
    )
  );

  const incoming: DuplicateComparisonSide = {
    address: input.fields.address ?? "",
    branches: splitDuplicateBranches(input.fields.branches),
    companyId: String(input.companyId),
    history: histories.get(input.companyId) ?? [],
    name: input.fields.companyName ?? "",
    registrationNumber: input.fields.registrationNumber ?? "",
  };

  const candidates: DuplicateComparisonCandidate[] = [];

  for (const review of reviews) {
    const company = companyMap.get(review.candidateCompanyId);

    if (!company) {
      continue;
    }

    candidates.push(
      comparisonCandidate({
        branches: branchMap.get(company.id) ?? [],
        company,
        history: histories.get(company.id) ?? [],
        resolvedByName:
          review.resolvedById === null
            ? null
            : (resolvedMap.get(review.resolvedById) ?? null),
        review: {
          ...review,
          reasons:
            review.reasons?.filter(
              (reason): reason is string => reason !== null
            ) ?? [],
        },
      })
    );
  }

  return { candidates, incoming } satisfies DuplicateComparison;
};

export const readDuplicateNames = async (
  db: DatabaseClient,
  references: readonly string[]
) => {
  const result = new Map<string, string[]>();

  if (!references.length) {
    return result;
  }

  const reviews = await db.orm.public.CompanyDuplicateReview.select(
    "candidateCompanyId",
    "reference"
  )
    .where((r) => r.reference.in([...references]))
    .orderBy((r) => r.id.asc())
    .all();

  if (!reviews.length) {
    return result;
  }

  const companies = await db.orm.public.Company.select("id", "registeredName")
    .where((c) =>
      c.id.in([...new Set(reviews.map((item) => item.candidateCompanyId))])
    )
    .all();

  const names = new Map(
    companies.map((company) => [company.id, company.registeredName])
  );

  for (const review of reviews) {
    const name = names.get(review.candidateCompanyId);

    if (name === undefined) {
      continue;
    }

    const { reference } = review;
    const list = result.get(reference) ?? [];
    list.push(name);
    result.set(reference, list);
  }

  return result;
};

const day = 86_400_000;

const active = { banned: false, status: "active" } as const;

const principal = async (db: DatabaseClient, actor: Actor) =>
  await db.orm.public.User.select("email", "id", "institutionId", "role")
    .where({
      ...active,
      id: BigInt(actor.userId),
      role: actor.role,
    })
    .first();

const versionFor = async (db: DatabaseClient, reference: string) =>
  await db.orm.public.RegistrationVersion.where({ reference })
    .orderBy((v) => v.revision.desc())
    .first();

const contactOf = async (db: DatabaseClient, userId: bigint) => {
  const user = await db.orm.public.User.select("email", "id", "role")
    .where({ id: userId })
    .first();

  return user === null
    ? null
    : { email: user.email, id: String(user.id), role: user.role };
};

const owned = async (
  db: DatabaseClient,
  actor: Actor,
  reference: string,
  now: Date
) => {
  if (actor.role !== "auditor") {
    return null;
  }

  const user = await principal(db, actor);

  if (!user || user.institutionId === null) {
    return null;
  }

  const row = await db.orm.public.VerificationRequest.where({
    completedAt: null,
    institutionId: user.institutionId,
    ownerId: user.id,
    reference,
  })
    .where((r) =>
      and(
        r.kind.in(["registration", "proposal"]),
        r.status.in(["reviewing", "resubmitted"])
      )
    )
    .first();

  if (
    !row ||
    row.ownerId !== user.id ||
    row.activityAt === null ||
    now.getTime() - row.activityAt.getTime() >= 5 * day
  ) {
    return null;
  }

  const version = await versionFor(db, reference);

  if (!version) {
    return null;
  }

  return { row, version };
};

const resolveDuplicateContext = async (
  db: DatabaseClient,
  actor: Actor,
  input: { candidateCompanyId: string; now: Date; reference: string }
) => {
  if (actor.role !== "auditor") {
    return null;
  }

  const context = await owned(db, actor, input.reference, input.now);

  if (!context) {
    return null;
  }

  const candidateCompanyId = BigInt(input.candidateCompanyId);

  const duplicate = await db.orm.public.CompanyDuplicateReview.where({
    candidateCompanyId,
    reference: input.reference,
  }).first();

  if (!duplicate || duplicate.companyId !== context.version.companyId) {
    return null;
  }

  return { candidateCompanyId, context, duplicate };
};

const duplicateAuditAction = (status: string) =>
  status === "confirmed"
    ? "company.duplicate.confirm"
    : "company.duplicate.dismiss";

const duplicateNotices = (
  input: { reference: string },
  context: { row: { kind: string; reference: string } },
  recipient: { email: string; id: string; role: string } | null
) => {
  if (recipient === null) {
    const emptyEvents: VerificationNoticeEvent[] = [];

    return emptyEvents;
  }

  const body = `${input.reference}: Your company submission is marked as a duplicate. The school will review the next step.`;

  const events: VerificationNoticeEvent[] = [
    {
      body,
      external: context.row.kind === "proposal",
      recipient,
      relatedId: context.row.reference,
      relatedType: "verification_request",
      title: "Verification request: duplicate marked",
      variables: {
        body,
        title: "Verification request: duplicate marked",
      },
    },
  ];

  return events;
};

export const resolveDuplicate = async (
  db: DatabaseClient,
  input: {
    actor: Actor;
    candidateCompanyId: string;
    now: Date;
    reason?: string | undefined;
    reference: string;
    status: "confirmed" | "dismissed";
  }
) => {
  const { actor } = input;

  const empty = {
    auditEvents: [],
    noticeEvents: [],
    value: false,
  } satisfies WorkflowResult<boolean>;

  if (actor.role !== "auditor") {
    return empty;
  }

  const resolved = await resolveDuplicateContext(db, actor, input);

  if (resolved === null) {
    return empty;
  }

  const { candidateCompanyId, context, duplicate } = resolved;

  if (duplicate.status === input.status) {
    return {
      auditEvents: [],
      noticeEvents: [],
      value: true,
    } satisfies WorkflowResult<boolean>;
  }

  const reason = input.reason?.trim() ?? "";
  const reasonValue = reason.length > 0 ? reason : null;
  const actorId = BigInt(actor.userId);

  await db.orm.public.CompanyDuplicateReview.where({
    id: duplicate.id,
  }).updateFirst({
    reason: reasonValue,
    resolvedAt: input.now,
    resolvedById: actorId,
    status: input.status,
  });

  const notificationRecipient =
    input.status === "confirmed"
      ? await contactOf(db, context.row.applicantId)
      : null;

  const metadata: AuditInput["metadata"] = {
    candidateCompanyId: String(candidateCompanyId),
    companyId: String(context.version.companyId),
    reason: reasonValue,
    status: input.status,
  };

  const auditEvents: AuditInput[] = [
    {
      action: duplicateAuditAction(input.status),
      actorId: String(actorId),
      actorRole: "auditor",
      metadata,
      outcome: "done",
      previousValues: {
        candidateCompanyId: String(candidateCompanyId),
        reasons:
          duplicate.reasons?.filter(
            (duplicateReason): duplicateReason is string =>
              duplicateReason !== null
          ) ?? [],
        status: duplicate.status,
      },
      reason: reasonValue,
      targetId: input.reference,
      targetType: "company",
    },
  ];

  return {
    auditEvents,
    noticeEvents: duplicateNotices(input, context, notificationRecipient),
    value: true,
  } satisfies WorkflowResult<boolean>;
};
