import { randomUUID } from "node:crypto";

import type { Database, ModelAccessor } from "@catalyst-v2/db";
import { all, and, or } from "@catalyst-v2/db";
import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/enums";
import type {
  CompanyStatus as DbCompanyStatus,
  EmployerClaimStatus,
} from "@catalyst-v2/db/enums";
import type { Contract, Models } from "@catalyst-v2/db/generated8";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { activePostingTakedownStatuses } from "@core/modules/internships/internships.public";
import { adminNoticeTemplates } from "@core/modules/notifications/notifications.public";
import {
  isOrganizationsError,
  organizationsConflictError,
  organizationsDatabaseError,
  organizationsForbiddenError,
  organizationsNotFoundError,
  organizationsValidationError,
} from "@core/modules/organizations/application/organizations-errors";
import type {
  OrganizationsDatabaseReason,
  OrganizationsError,
} from "@core/modules/organizations/application/organizations-errors";
import type {
  CompanyAccreditation,
  CompanyArchiveOutcome,
  CompanyDetail,
  CompanyDirectoryRow,
  CompanyReportFact,
  CompanyRestoreOutcome,
  CompanyRow,
  MembershipRow,
  NoticeEvent,
  OrganizationsRepositoryPort,
  PageRows,
} from "@core/modules/organizations/application/ports/organizations-repository";
import type {
  CompanyLifecycleState,
  RestorationEvidenceGap,
} from "@core/modules/organizations/domain/company-lifecycle";
import {
  archiveBlockersFor,
  companyLifecycleStateLabels,
  lifecycleStateOf,
  restorationEvidenceGaps,
  restorationPlanFor,
} from "@core/modules/organizations/domain/company-lifecycle";
import type {
  CompanyStatus,
  MembershipDecision,
  MembershipStatus,
} from "@core/modules/organizations/domain/company-policy";
import {
  membershipTransition,
  resubmitTransition,
} from "@core/modules/organizations/domain/company-policy";
import {
  companyEvidenceRestrictedAt,
  evidenceToday,
} from "@core/modules/verification/verification.public";
import { slugify, toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Option, pipe, Predicate, Result, Schema } from "effect";

import {
  accountInstitutionRowSchema,
  addressCompanyRowSchema,
  adminEmailRowSchema,
  claimCompanyRowSchema,
  claimRecordSchema,
  claimWithCompanyIdSchema,
  companyPlacementRowSchema,
  companyRecordSchema,
  employerUserIdRowSchema,
  idRowSchema,
  idSlugRowSchema,
  institutionIdRowSchema,
  pendingClaimRowSchema,
} from "./organizations-row-schemas";

type DatabaseClient = Pick<
  Database,
  "orm" | "sql" | "raw" | "query" | "execute"
>;

const dateOrNull = (value: string | null | undefined) =>
  value === null || value === undefined ? null : new Date(value);

const dateStringOrNull = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

const escapedLikeValue = (value: string) =>
  value.replaceAll(/[\\%_]/gu, (character) => `\\${character}`);

const companyStatusToDomain: (status: string) => CompanyStatus = (status) => {
  if (status === "verified") {
    return "approved";
  }

  if (status === "rejected") {
    return "rejected";
  }

  if (status === "suspended") {
    return "suspended";
  }

  return "pending";
};

const companyStatusToDatabase: (status: CompanyStatus) => DbCompanyStatus[] = (
  status
) => {
  if (status === "approved") {
    return ["verified"];
  }

  if (status === "rejected") {
    return ["rejected"];
  }

  if (status === "suspended") {
    return ["suspended"];
  }

  return ["draft", "pending_verification"];
};

const membershipStatusToDomain: (status: string) => MembershipStatus = (
  status
) => {
  if (status === "approved") {
    return "active";
  }

  if (status === "rejected" || status === "cancelled") {
    return "revoked";
  }

  return "pending";
};

const membershipStatusToDatabase: (
  status: MembershipStatus
) => EmployerClaimStatus[] = (status) => {
  if (status === "active") {
    return ["approved"];
  }

  if (status === "revoked") {
    return ["rejected", "cancelled"];
  }

  return ["pending", "needs_revision"];
};

const companyRecordSchema8 = Schema.Struct({
  address: Schema.String,
  companyRepresentatives: Schema.Array(
    Schema.Struct({
      email: Schema.String,
      fullName: Schema.String,
      isAuthorizedRepresentative: Schema.Boolean,
      userId: Schema.NullOr(Schema.BigInt),
    })
  ),
  contactEmail: Schema.String,
  contactPhone: Schema.String,
  description: Schema.NullOr(Schema.String),
  employerUserId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  industry: Schema.String,
  placements: Schema.Finite,
  postings: Schema.Finite,
  registeredName: Schema.String,
  slug: Schema.String,
  status: companyRecordSchema.fields.status,
  statusReason: Schema.NullOr(Schema.String),
  submittedById: Schema.NullOr(Schema.BigInt),
  vacantAt: Schema.NullOr(Schema.Date),
  vacancyReason: Schema.NullOr(Schema.String),
  verifiedById: Schema.NullOr(Schema.BigInt),
  website: Schema.NullOr(Schema.String),
});

const companyListRecordSchema = Schema.Struct({
  companyRepresentatives: Schema.Finite,
  employerUserId: Schema.NullOr(Schema.BigInt),
  id: Schema.BigInt,
  industry: Schema.String,
  placements: Schema.Finite,
  postings: Schema.Finite,
  registeredName: Schema.String,
  slug: Schema.String,
  status: companyRecordSchema.fields.status,
});

const companyFragment = (db: DatabaseClient, internal: boolean) =>
  db.orm.public.Company.fragment((company) =>
    company
      .select(
        "address",
        "contactEmail",
        "contactPhone",
        "description",
        "employerUserId",
        "id",
        "industry",
        "logoFileId",
        "registeredName",
        "slug",
        "status",
        "statusReason",
        "submittedById",
        "vacantAt",
        "vacancyReason",
        "verifiedById",
        "website"
      )
      .include("companyRepresentatives", (representative) =>
        representative
          .select("email", "fullName", "isAuthorizedRepresentative", "userId")
          .where({ status: "active" })
      )
      .include("placements", (placement) =>
        internal
          ? placement
              .where({ source: "internal", externalRequestId: null })
              .count()
          : placement.count()
      )
      .include("postings", (posting) => posting.count())
  );

const companyListFragment = (db: DatabaseClient, internal: boolean) =>
  db.orm.public.Company.fragment((company) =>
    company
      .select(
        "employerUserId",
        "id",
        "industry",
        "registeredName",
        "slug",
        "status"
      )
      .include("companyRepresentatives", (representative) =>
        representative.where({ status: "active" }).count()
      )
      .include("placements", (placement) =>
        internal
          ? placement
              .where({ source: "internal", externalRequestId: null })
              .count()
          : placement.count()
      )
      .include("postings", (posting) => posting.count())
  );

const accreditationFor: (status: string) => CompanyAccreditation | null = (
  status
) => {
  if (status === "verified") {
    return "active";
  }

  if (status === "pending_verification" || status === "draft") {
    return "pending";
  }

  return null;
};

const toCompanyRow = (
  recordInput: Schema.Codec.Encoded<typeof companyRecordSchema8> | null
) =>
  Result.map(
    Schema.decodeUnknownResult(companyRecordSchema8)(recordInput),
    (record) =>
      ({
        accreditation: accreditationFor(record.status),
        activePlacements: record.placements,
        id: record.slug,
        industry: record.industry,
        members:
          record.companyRepresentatives.length +
          (record.employerUserId === null ? 0 : 1),
        name: record.registeredName,
        postings: record.postings,
        status: companyStatusToDomain(record.status),
      }) satisfies CompanyRow
  );

const toCompanyListRow = (
  recordInput: Schema.Codec.Encoded<typeof companyListRecordSchema> | null
) =>
  Result.map(
    Schema.decodeUnknownResult(companyListRecordSchema)(recordInput),
    (record) =>
      ({
        accreditation: accreditationFor(record.status),
        activePlacements: record.placements,
        id: record.slug,
        industry: record.industry,
        members:
          record.companyRepresentatives +
          (record.employerUserId === null ? 0 : 1),
        name: record.registeredName,
        postings: record.postings,
        status: companyStatusToDomain(record.status),
      }) satisfies CompanyRow
  );

const contactNameFor = (record: {
  companyRepresentatives: readonly { fullName: string }[];
}) => record.companyRepresentatives[0]?.fullName ?? "";

const toCompanyDetail = (
  recordInput: Schema.Codec.Encoded<typeof companyRecordSchema8> | null
) =>
  Result.flatMap(
    Schema.decodeUnknownResult(companyRecordSchema8)(recordInput),
    (record) =>
      Result.map(toCompanyRow(record), (row) => {
        const representative =
          record.companyRepresentatives.find(
            (item) => item.isAuthorizedRepresentative && item.userId !== null
          ) ?? null;

        return {
          ...row,
          address: record.address,
          contactEmail: record.contactEmail,
          contactName: contactNameFor(record),
          description: record.description,
          rejectionReason:
            companyStatusToDomain(record.status) === "rejected"
              ? record.statusReason
              : null,
          representativeEmail: representative?.email ?? null,
          representativeName: representative?.fullName ?? null,
          representativeUserId:
            representative?.userId === null ||
            representative?.userId === undefined
              ? null
              : String(representative.userId),
          suspensionReason:
            companyStatusToDomain(record.status) === "suspended"
              ? record.statusReason
              : null,
          vacantAt: record.vacantAt?.toISOString() ?? null,
          vacancyReason: record.vacancyReason,
          website: record.website,
        } satisfies CompanyDetail;
      })
  );

const companyWhereFor = (viewer: { role: string; userId: string }) => {
  const userId = toBigIntId(viewer.userId) ?? -1n;

  return (x: ModelAccessor<Contract, "Company", "public">) => {
    if (viewer.role === "student") {
      return and(
        x.placements.some((placement) => placement.studentId.eq(userId)),
        x.status.eq("verified")
      );
    }

    if (viewer.role === "adviser") {
      return x.placements.some((placement) => placement.adviserId.eq(userId));
    }

    if (viewer.role === "company_representative") {
      return or(
        x.employerUserId.eq(userId),
        x.employerClaims.some((claim) =>
          and(claim.claimantId.eq(userId), claim.status.eq("approved"))
        ),
        x.companyRepresentatives.some((representative) =>
          and(
            representative.status.eq("active"),
            representative.userId.eq(userId)
          )
        )
      );
    }

    if (viewer.role === "auditor" || viewer.role === "admin") {
      return all();
    }

    return x.status.eq("verified");
  };
};

interface CompanyListQuery {
  readonly companyId?: string;
  readonly search: string;
  readonly status?: CompanyStatus;
  readonly viewer: { role: string; userId: string };
}

const companyListBase = (db: DatabaseClient, query: CompanyListQuery) => {
  const { companyId, search, status } = query;

  const statuses =
    status === undefined ? null : companyStatusToDatabase(status);

  const term = search.trim();

  return db.orm.public.Company.where(companyWhereFor(query.viewer))
    .where({ archivedAt: null })
    .with((q) =>
      companyId === undefined ? undefined : q.where({ slug: companyId })
    )
    .with((q) =>
      term === ""
        ? undefined
        : q.where((x) => x.registeredName.ilike(`%${term}%`))
    )
    .with((q) =>
      statuses === null ? undefined : q.where((x) => x.status.in(statuses))
    );
};

interface MembershipRecordInput {
  claimant: { id: bigint; name: string } | null;
  company: { registeredName: string } | null;
  createdAt: Date;
  decidedAt: Date | null;
  id: bigint;
  reviewReason: string | null;
  slug: string;
  status: string;
}

const toMembershipRow = (recordInput: MembershipRecordInput) =>
  Result.map(
    decodeRowResult(claimRecordSchema, recordInput),
    (record) =>
      ({
        companyName: record.company.registeredName,
        decidedAt: record.decidedAt?.toISOString() ?? null,
        id: record.slug,
        reason: record.reviewReason,
        requestedAt: record.createdAt.toISOString(),
        status: membershipStatusToDomain(record.status),
        userId: String(record.claimant.id),
        userName: record.claimant.name,
      }) satisfies MembershipRow
  );

const claimFragment = (db: DatabaseClient, withCompanyId = false) =>
  db.orm.public.EmployerClaim.fragment((claim) =>
    claim
      .select(
        ...(withCompanyId
          ? ([
              "companyId",
              "createdAt",
              "decidedAt",
              "id",
              "reviewReason",
              "slug",
              "status",
            ] as const)
          : ([
              "createdAt",
              "decidedAt",
              "id",
              "reviewReason",
              "slug",
              "status",
            ] as const))
      )
      .include("claimant", (claimant) => claimant.select("id", "name"))
      .include("company", (company) => company.select("registeredName"))
  );

const companySlug = (name: string) =>
  `${slugify(name, 32)}-${randomUUID().slice(0, 8)}`;

const asOrganizationsError = (
  cause: unknown,
  reason: OrganizationsDatabaseReason
) => {
  if (isOrganizationsError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isOrganizationsError(cause.cause)) {
    return cause.cause;
  }

  return organizationsDatabaseError(reason, cause);
};

const decode = <A>(
  reason: OrganizationsDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asOrganizationsError(cause, reason));

const dbResultCall = <A>(
  reason: OrganizationsDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asOrganizationsError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const employerActorIdFor = (actorId: string) => {
  const parsed = toBigIntId(actorId);

  if (parsed === null) {
    throw organizationsValidationError("employer_account_invalid");
  }

  return parsed;
};

const employerInstitutionFor = async (
  tx: DatabaseClient,
  accountRow: { institutionId: bigint | null } | null
) => {
  const account =
    accountRow === null
      ? Result.succeed(null)
      : decodeRowResult(accountInstitutionRowSchema, accountRow);

  const fallbackInstitutionRow = await tx.orm.public.Institution.select("id")
    .orderBy((x) => x.id.asc())
    .first();

  const fallbackInstitution =
    fallbackInstitutionRow === null
      ? Result.succeed(null)
      : decodeRowResult(institutionIdRowSchema, fallbackInstitutionRow);

  const decoded = Result.all({ account, fallback: fallbackInstitution });

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const institution =
    decoded.success.account?.institutionId ?? decoded.success.fallback?.id;

  if (institution === undefined || institution === null) {
    throw organizationsDatabaseError("institution_missing");
  }

  return Result.succeed(institution);
};

const runWithClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const loadClaimCompany = async (tx: DatabaseClient, companyId: string) => {
  const company = await tx.orm.public.Company.select(
    "id",
    "registeredName",
    "slug"
  )
    .where({ archivedAt: null, slug: companyId })
    .first();

  if (company === null) {
    throw organizationsNotFoundError("company");
  }

  return decodeRowResult(claimCompanyRowSchema, company);
};

const membershipDecisionStatus = (
  to: MembershipStatus,
  decision: MembershipDecision
) => {
  if (to === "active") {
    return "approved";
  }

  if (decision === "revoke") {
    return "cancelled";
  }

  return "rejected";
};

const hasUniqueViolation = (cause: unknown) =>
  Predicate.isObject(cause) &&
  "sqlState" in cause &&
  cause["sqlState"] === "23505";

const membershipDecisionError = (cause: unknown) => {
  if (isOrganizationsError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isOrganizationsError(cause.cause)) {
    return cause.cause;
  }

  if (hasUniqueViolation(cause)) {
    return organizationsConflictError("employer_holds_another_company");
  }

  return organizationsDatabaseError("decide_membership", cause);
};

const applyMembershipCompanyEffect = async (
  tx: DatabaseClient,
  input: {
    claimantId: bigint;
    companyId: bigint;
    status: EmployerClaimStatus;
  }
) => {
  if (input.status === "approved") {
    const company = await tx.orm.public.Company.select("institutionId")
      .where({ id: input.companyId })
      .first();

    if (company !== null) {
      const holder = await tx.orm.public.Company.select("id")
        .where({
          employerUserId: input.claimantId,
          institutionId: company.institutionId,
        })
        .where((x) => x.id.neq(input.companyId))
        .first();

      if (holder !== null) {
        const decoded = decodeRowResult(idRowSchema, holder);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        throw organizationsConflictError("employer_holds_another_company");
      }
    }

    await tx.orm.public.Company.where({ id: input.companyId }).updateFirst({
      employerUserId: input.claimantId,
    });
  }

  if (input.status === "cancelled") {
    await tx.orm.public.Company.where({
      employerUserId: input.claimantId,
      id: input.companyId,
    }).updateAndCount({ employerUserId: null });
  }

  return Result.succeed(undefined);
};

const notifyMembershipAdmins = async (
  tx: DatabaseClient,
  input: {
    actorName: string;
    claimSlug: string;
    companyName: string;
    now: Date;
  }
) => {
  const adminRows = await tx.orm.public.User.select("email", "id")
    .where({ role: "admin", status: "active" })
    .all();

  const admins = Result.all(
    adminRows.map((row) => decodeRowResult(adminEmailRowSchema, row))
  );

  if (Result.isFailure(admins)) {
    return Result.fail(admins.failure);
  }

  return Result.succeed(
    admins.success.map(
      (admin) =>
        ({
          availableAt: input.now,
          recipient: { email: admin.email, userId: String(admin.id) },
          relatedId: input.claimSlug,
          relatedType: "membership",
          template: adminNoticeTemplates.membershipRequest,
          variables: {
            company: input.companyName,
            employer: input.actorName,
          },
        }) satisfies NoticeEvent
    )
  );
};

const requestMembershipInTransaction = async (
  tx: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["requestMembership"]>[0]
) => {
  const companyResult = await loadClaimCompany(tx, input.companyId);

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;
  const claimantId = toBigIntId(input.actorId);

  const proofRow = await tx.orm.public.File.select("id")
    .where({ slug: input.proofFileId })
    .first();

  if (claimantId === null || proofRow === null) {
    throw organizationsValidationError("proof_file_missing");
  }

  const proofResult = decodeRowResult(idRowSchema, proofRow);

  if (Result.isFailure(proofResult)) {
    return Result.fail(proofResult.failure);
  }

  const proof = proofResult.success;

  const existing = await tx.orm.public.EmployerClaim.select(
    "id",
    "slug",
    "status"
  )
    .where({ claimantId, companyId: company.id })
    .where((x) => x.status.in(["pending", "needs_revision"]))
    .first();

  if (existing !== null) {
    const pending = decodeRowResult(pendingClaimRowSchema, existing);

    if (Result.isFailure(pending)) {
      return Result.fail(pending.failure);
    }

    throw organizationsConflictError("membership_claim_pending");
  }

  const active = await tx.orm.public.EmployerClaim.with(claimFragment(tx))
    .where({ claimantId, companyId: company.id, status: "approved" })
    .first();

  if (active !== null) {
    return Result.map(toMembershipRow(active), (membership) => ({
      auditEvents: [],
      membership,
      noticeEvents: [],
    }));
  }

  const claimResult = Schema.decodeUnknownResult(claimRecordSchema)(
    await tx.orm.public.EmployerClaim.with(claimFragment(tx)).create({
      claimantId,
      companyId: company.id,
      proofFileId: proof.id,
      slug: randomUUID(),
      status: "pending",
    })
  );

  if (Result.isFailure(claimResult)) {
    return Result.fail(claimResult.failure);
  }

  const claim = claimResult.success;

  const auditEvents: AuditInput[] = [
    {
      action: "membership.request",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { companyId: company.slug },
      outcome: "done",
      targetId: claim.slug,
      targetType: "employer_claim",
    },
  ];

  const notified = await notifyMembershipAdmins(tx, {
    actorName: input.actorName,
    claimSlug: claim.slug,
    companyName: company.registeredName,
    now: input.now,
  });

  if (Result.isFailure(notified)) {
    return Result.fail(notified.failure);
  }

  return Result.map(toMembershipRow(claim), (membership) => ({
    auditEvents,
    membership,
    noticeEvents: notified.success satisfies NoticeEvent[],
  }));
};

const decideMembershipInTransaction = async (
  tx: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["decideMembership"]>[0]
) => {
  const claim = await tx.orm.public.EmployerClaim.with(claimFragment(tx, true))
    .where({ slug: input.membershipId })
    .first();

  if (claim === null) {
    throw organizationsNotFoundError("membership");
  }

  const decodedClaimResult = Schema.decodeUnknownResult(
    claimWithCompanyIdSchema
  )(claim);

  if (Result.isFailure(decodedClaimResult)) {
    return Result.fail(decodedClaimResult.failure);
  }

  const decodedClaim = decodedClaimResult.success;

  const from = membershipStatusToDomain(decodedClaim.status);
  const to = membershipTransition(from, input.decision);

  if (to === null) {
    throw organizationsConflictError("membership_decision_invalid");
  }

  const status = membershipDecisionStatus(to, input.decision);

  const actorId = toBigIntId(input.actorId);
  await tx.orm.public.EmployerClaim.where({ id: decodedClaim.id }).updateFirst({
    decidedAt: new Date(),
    reviewReason: input.reason.length > 0 ? input.reason : null,
    reviewerId: actorId,
    status,
  });

  const updatedResult = Schema.decodeUnknownResult(claimRecordSchema)(
    await tx.orm.public.EmployerClaim.with(claimFragment(tx))
      .where({ id: decodedClaim.id })
      .firstOrThrow()
  );

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  const applied = await applyMembershipCompanyEffect(tx, {
    claimantId: decodedClaim.claimant.id,
    companyId: decodedClaim.companyId,
    status,
  });

  if (Result.isFailure(applied)) {
    return Result.fail(applied.failure);
  }

  const auditEvents: AuditInput[] = [
    {
      action: `membership.${input.decision}`,
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { reason: input.reason },
      outcome: "done",
      targetId: decodedClaim.slug,
      targetType: "employer_claim",
    },
  ];

  return Result.map(toMembershipRow(updated), (membership) => ({
    auditEvents,
    membership,
  }));
};

const lifecycleCompanyFields = [
  "archivedAt",
  "archivedById",
  "archivedFromStatus",
  "archiveReason",
  "employerUserId",
  "id",
  "industry",
  "institutionId",
  "recordVersion",
  "registeredName",
  "restorationPending",
  "slug",
  "status",
  "statusReason",
  "suspendedAt",
  "verifiedAt",
  "verifiedById",
] as const;

type LifecycleCompany = Pick<
  Models.public_Company,
  (typeof lifecycleCompanyFields)[number]
>;

const lifecycleCompanyFragment = (
  db: DatabaseClient,
  ref: string,
  institutionId: string | null
) => {
  const numeric = toBigIntId(ref);
  const institution = institutionId === null ? null : toBigIntId(institutionId);

  return db.orm.public.Company.fragment((company) =>
    company
      .where((x) =>
        numeric === null ? x.slug.eq(ref) : or(x.slug.eq(ref), x.id.eq(numeric))
      )
      .with((q) => {
        if (institutionId === null) {
          return q;
        }

        if (institution === null) {
          return q.where((x) =>
            x.institution.some((i) => i.slug.eq(institutionId))
          );
        }

        return q.where({ institutionId: institution });
      })
      .where((x) => x.status.neq("draft"))
  );
};

const lifecycleUnresolvedApplicationStatuses = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
] as const;

const lifecycleOngoingPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const lifecycleOngoingRequestStatuses = [
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
] as const;

const lifecycleActiveRequestStatuses = [
  "submitted",
  "reviewing",
  "revision",
  "resubmitted",
] as const;

const companyRuleMatchesOrganization = (
  organizationTypes: string,
  organization: string
) => {
  const types = organizationTypes
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);

  const target = organization.trim().toLowerCase();

  return (
    types.length === 0 ||
    types.includes("*") ||
    types.includes("all") ||
    types.includes(target)
  );
};

const versionPayloadFields = Schema.Struct({
  organizationType: Schema.optional(Schema.String),
});

const organizationTypeFromPayload = (value: string) => {
  const fromString = Schema.decodeOption(
    Schema.fromJsonString(versionPayloadFields)
  )(value);

  const parsed = Option.isSome(fromString)
    ? fromString
    : Schema.decodeUnknownOption(versionPayloadFields)(value);

  if (Option.isNone(parsed)) {
    return "";
  }

  return parsed.value.organizationType?.trim() ?? "";
};

const organizationTypeForCompany = async (
  db: DatabaseClient,
  companyId: bigint
) => {
  const versions = await db.orm.public.RegistrationVersion.select(
    "payload",
    "reference"
  )
    .where({ companyId })
    .orderBy((x) => x.id.desc())
    .limit(40)
    .all();

  for (const version of versions) {
    const organizationType = organizationTypeFromPayload(version.payload);

    if (organizationType.length > 0) {
      return organizationType;
    }
  }

  const references = versions.map((version) => version.reference);

  if (references.length === 0) {
    return "";
  }

  const requests = await db.orm.public.VerificationRequest.select(
    "organizationType"
  )
    .where((x) => x.organizationType.neq(""))
    .where((x) => x.reference.in(references))
    .orderBy((x) => x.id.desc())
    .limit(20)
    .all();

  return requests[0]?.organizationType.trim() ?? "";
};

const laterDate = (
  current: Date | null,
  candidate: Date | null | undefined
) => {
  if (candidate === null || candidate === undefined) {
    return current;
  }

  if (current === null || candidate.getTime() > current.getTime()) {
    return candidate;
  }

  return current;
};

const recruitmentActivityFor = async (
  db: DatabaseClient,
  companyIds: readonly bigint[]
) => {
  const activity = new Map<bigint, Date>();

  if (companyIds.length === 0) {
    return activity;
  }

  const bump = (companyId: bigint, dates: readonly (Date | null)[]) => {
    let current = activity.get(companyId) ?? null;

    for (const date of dates) {
      current = laterDate(current, date);
    }

    if (current !== null) {
      activity.set(companyId, current);
    }
  };

  const [postings, applications, offers, placements, externalRequests] =
    await Promise.all([
      db.orm.public.Posting.select(
        "closedAt",
        "companyId",
        "createdAt",
        "publishedAt",
        "updatedAt"
      )
        .where((x) => x.companyId.in([...companyIds]))
        .all(),
      db.orm.public.Application.select("appliedAt", "decidedAt", "updatedAt")
        .include("posting", (posting) => posting.select("companyId"))
        .where((x) =>
          x.posting.some((posting) => posting.companyId.in([...companyIds]))
        )
        .all(),
      db.orm.public.Offer.select("createdAt", "respondedAt", "updatedAt")
        .include("application", (application) =>
          application.include("posting", (posting) =>
            posting.select("companyId")
          )
        )
        .where((x) =>
          x.application.some((application) =>
            application.posting.some((posting) =>
              posting.companyId.in([...companyIds])
            )
          )
        )
        .all(),
      db.orm.public.Placement.select(
        "companyId",
        "completedAt",
        "confirmedAt",
        "deployedAt",
        "endedAt",
        "updatedAt"
      )
        .where((x) => x.companyId.in([...companyIds]))
        .all(),
      db.orm.public.ExternalPlacementRequest.select(
        "companyId",
        "decidedAt",
        "submittedAt",
        "updatedAt"
      )
        .where((x) => x.companyId.in([...companyIds]))
        .all(),
    ]);

  for (const posting of postings) {
    bump(posting.companyId, [
      posting.createdAt,
      posting.updatedAt,
      posting.publishedAt,
      posting.closedAt,
    ]);
  }

  for (const application of applications) {
    bump(application.posting?.companyId ?? -1n, [
      application.appliedAt,
      application.decidedAt,
      application.updatedAt,
    ]);
  }

  for (const offer of offers) {
    bump(offer.application?.posting?.companyId ?? -1n, [
      offer.createdAt,
      offer.respondedAt,
      offer.updatedAt,
    ]);
  }

  for (const placement of placements) {
    bump(placement.companyId, [
      placement.confirmedAt,
      placement.deployedAt,
      placement.completedAt,
      placement.endedAt,
      placement.updatedAt,
    ]);
  }

  for (const request of externalRequests) {
    bump(request.companyId, [
      request.submittedAt,
      request.decidedAt,
      request.updatedAt,
    ]);
  }

  return activity;
};

const blockerFactsForCompany = async (
  db: DatabaseClient,
  company: LifecycleCompany
) => {
  const references = await db.orm.public.RegistrationVersion.select("reference")
    .where({ companyId: company.id })
    .distinct("reference")
    .all();

  const knownReferences = references.map((row) => row.reference);

  const [
    activePostingsResult,
    unresolvedApplicationsResult,
    unresolvedOffersResult,
    ongoingInternalPlacementsResult,
    ongoingExternalPlacementsResult,
    externalRequestsResult,
    activeRequests,
  ] = await Promise.all([
    db.orm.public.Posting.where({
      archivedAt: null,
      companyId: company.id,
      status: "published",
    }).aggregate((a) => ({ total: a.count() })),
    db.orm.public.Application.where((x) =>
      x.posting.some((posting) => posting.companyId.eq(company.id))
    )
      .where((x) =>
        or(
          x.status.in([...lifecycleUnresolvedApplicationStatuses]),
          and(x.placement.none(), x.status.eq("offer_accepted"))
        )
      )
      .aggregate((a) => ({ total: a.count() })),
    db.orm.public.Offer.where((x) =>
      x.application.some((application) =>
        application.posting.some((posting) => posting.companyId.eq(company.id))
      )
    )
      .where({ status: "pending" })
      .aggregate((a) => ({ total: a.count() })),
    db.orm.public.Placement.where({
      companyId: company.id,
      source: "internal",
    })
      .where((x) => x.status.in([...lifecycleOngoingPlacementStatuses]))
      .aggregate((a) => ({ total: a.count() })),
    db.orm.public.Placement.where({
      companyId: company.id,
      source: "external",
    })
      .where((x) => x.status.in([...lifecycleOngoingPlacementStatuses]))
      .aggregate((a) => ({ total: a.count() })),
    db.orm.public.ExternalPlacementRequest.where({
      companyId: company.id,
    })
      .where((x) => x.status.in([...lifecycleOngoingRequestStatuses]))
      .aggregate((a) => ({ total: a.count() })),
    db.orm.public.VerificationRequest.select("kind")
      .where({ completedAt: null })
      .where((x) =>
        or(
          ...(knownReferences.length === 0
            ? []
            : [x.reference.in(knownReferences)]),
          and(
            x.companyName.eq(company.registeredName),
            x.institutionId.eq(company.institutionId)
          )
        )
      )
      .where((x) => x.status.in([...lifecycleActiveRequestStatuses]))
      .all(),
  ]);

  const activePostings = activePostingsResult.total;
  const unresolvedApplications = unresolvedApplicationsResult.total;
  const unresolvedOffers = unresolvedOffersResult.total;
  const ongoingInternalPlacements = ongoingInternalPlacementsResult.total;

  const ongoingExternalPlacements =
    ongoingExternalPlacementsResult.total + externalRequestsResult.total;

  const pendingReplacementRequests = activeRequests.filter(
    (request) => request.kind === "replacement"
  ).length;

  const pendingVerificationRequests =
    activeRequests.filter((request) => request.kind !== "replacement").length +
    (company.status === "pending_verification" ? 1 : 0);

  return {
    activePostings,
    ongoingExternalPlacements,
    ongoingInternalPlacements,
    pendingReplacementRequests,
    pendingVerificationRequests,
    unresolvedApplications,
    unresolvedOffers,
  };
};

const evidenceRulesForCompany = async (
  db: DatabaseClient,
  company: LifecycleCompany,
  obligations: readonly {
    name: string;
  }[]
) => {
  const [rules, organizationType] = await Promise.all([
    db.orm.public.EvidenceRule.where({
      institutionId: company.institutionId,
    })
      .orderBy([(x) => x.name.asc(), (x) => x.version.desc()])
      .all(),
    organizationTypeForCompany(db, company.id),
  ]);

  const latestByName = new Map<string, (typeof rules)[number]>();

  for (const rule of rules) {
    if (!latestByName.has(rule.name)) {
      latestByName.set(rule.name, rule);
    }
  }

  const obligationNames = new Set(obligations.map((item) => item.name));

  return [...latestByName.values()].filter((rule) => {
    if (
      !companyRuleMatchesOrganization(rule.organizationTypes, organizationType)
    ) {
      return false;
    }

    return (
      rule.applicability === "existing_company" ||
      rule.applicability === "all" ||
      obligationNames.has(rule.name)
    );
  });
};

const restorationEvidenceState = async (
  db: DatabaseClient,
  company: LifecycleCompany,
  today: Date
) => {
  const rawObligations = await db.orm.public.EvidenceObligation.select(
    "corrections",
    "extensionStart",
    "expiry",
    "id",
    "name",
    "pending",
    "reference",
    "required",
    "ruleId",
    "submitted",
    "version"
  )
    .where({ companyId: company.id })
    .orderBy((x) => x.name.asc())
    .all();

  const obligations = rawObligations.map((obligation) => ({
    ...obligation,
    expiry: dateOrNull(obligation.expiry),
    extensionStart: dateOrNull(obligation.extensionStart),
    submitted: dateOrNull(obligation.submitted),
  }));

  const rules = await evidenceRulesForCompany(db, company, obligations);

  const gaps = restorationEvidenceGaps({
    obligations: obligations.map((obligation) => ({
      expiry: obligation.expiry,
      id: String(obligation.id),
      name: obligation.name,
      required: obligation.required,
      ruleId: String(obligation.ruleId),
      submitted: obligation.submitted,
    })),
    rules: rules.map((rule) => ({
      applicability: rule.applicability,
      id: String(rule.id),
      name: rule.name,
      organizationTypes: rule.organizationTypes,
      required: rule.required,
      trackExpiry: rule.trackExpiry,
      version: rule.version,
    })),
    today,
  });

  return {
    evidenceRestricted: companyEvidenceRestrictedAt(
      obligations.map((obligation) => ({
        corrections: obligation.corrections,
        extensionStart: obligation.extensionStart,
        expiry: obligation.expiry,
        pending: obligation.pending,
        required: obligation.required,
        submitted: obligation.submitted,
      })),
      evidenceToday(today)
    ),
    gaps,
    obligations,
    rules,
  };
};

type RestorationEvidenceState = Awaited<
  ReturnType<typeof restorationEvidenceState>
>;

const historyValueSchema = Schema.Struct({
  decision: Schema.optional(Schema.String),
  status: Schema.optional(Schema.String),
  toStatus: Schema.optional(Schema.String),
});

const historyValueOf = (value: Schema.Json) => {
  const parsed = Schema.decodeUnknownOption(historyValueSchema)(value);

  if (Option.isNone(parsed)) {
    return null;
  }

  return (
    parsed.value.toStatus ??
    parsed.value.status ??
    parsed.value.decision ??
    null
  );
};

const historyRowOf = (row: {
  action: string;
  actor: { name: string } | null;
  actorRole: string | null;
  createdAt: Date;
  id: bigint;
  newValues: Schema.Json;
  reason: string | null;
}) => ({
  action: row.action,
  actorName: row.actor?.name ?? null,
  actorRole: row.actorRole,
  createdAt: row.createdAt.toISOString(),
  id: String(row.id),
  reason: row.reason,
  value: historyValueOf(row.newValues),
});

const readCompanyLifecycle = async (
  db: DatabaseClient,
  input: {
    companyId: string;
    institutionId: string | null;
    today: Date;
  }
) => {
  const company = await db.orm.public.Company.with(
    lifecycleCompanyFragment(db, input.companyId, input.institutionId)
  )
    .select(...lifecycleCompanyFields)
    .first();

  if (company === null) {
    return null;
  }

  const [
    blockers,
    activity,
    evidence,
    archivedBy,
    history,
    postingTakedownsResult,
  ] = await Promise.all([
    blockerFactsForCompany(db, company).then(archiveBlockersFor),
    recruitmentActivityFor(db, [company.id]),
    restorationEvidenceState(db, company, input.today),
    company.archivedById === null
      ? Promise.resolve(null)
      : db.orm.public.User.select("name")
          .where({ id: company.archivedById })
          .first(),
    db.orm.public.AuditLog.select(
      "action",
      "actorRole",
      "createdAt",
      "id",
      "newValues",
      "reason"
    )
      .include("actor", (actor) => actor.select("name"))
      .where({ entityType: "company" })
      .where((x) =>
        or(x.entityId.eq(company.id), x.entitySlug.eq(company.slug))
      )
      .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
      .limit(100)
      .all(),
    db.orm.public.Posting.where({ companyId: company.id })
      .where((x) => x.takedownStatus.in([...activePostingTakedownStatuses]))
      .aggregate((a) => ({ total: a.count() })),
  ]);

  const lifecycleStatus = lifecycleStateOf({
    archivedAt: company.archivedAt,
    status: company.status,
  });

  const archived = lifecycleStatus === "archived";

  const previousStatus =
    company.archivedFromStatus ??
    (company.verifiedAt === null ? null : "verified");

  const restorationGaps =
    archived && previousStatus === "verified" ? evidence.gaps : [];

  return {
    archiveReason: company.archiveReason,
    archivedAt: company.archivedAt?.toISOString() ?? null,
    archivedByName: archivedBy?.name ?? null,
    archivedFromStatus: company.archivedFromStatus ?? previousStatus,
    blockers,
    evidenceGaps: restorationGaps,
    evidenceRestricted: evidence.evidenceRestricted,
    history: history.map(historyRowOf),
    id: company.slug,
    industry: company.industry,
    lastRecruitmentActivityAt: activity.get(company.id)?.toISOString() ?? null,
    name: company.registeredName,
    postingTakedowns: postingTakedownsResult.total,
    restorationPending: company.restorationPending,
    status: lifecycleStatus,
    statusReason: company.statusReason,
    suspended: company.suspendedAt !== null || company.status === "suspended",
    verifiedAt: company.verifiedAt?.toISOString() ?? null,
  };
};

const lockCompanyForLifecycle: (
  db: DatabaseClient,
  input: { companyId: string; institutionId: string | null }
) => Promise<Result.Result<LifecycleCompany, OrganizationsError>> = async (
  db,
  input
) => {
  const lookup = await db.orm.public.Company.with(
    lifecycleCompanyFragment(db, input.companyId, input.institutionId)
  )
    .select("id")
    .first();

  if (lookup === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  await db.orm.public.Company.where({ id: lookup.id }).forUpdate().first();

  const company = await db.orm.public.Company.select(...lifecycleCompanyFields)
    .where({ id: lookup.id })
    .first();

  if (company === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  return Result.succeed(company);
};

const restoreEvidenceRecipient = async (
  db: DatabaseClient,
  company: LifecycleCompany
) => {
  if (company.employerUserId !== null) {
    const owner = await db.orm.public.User.select("id")
      .where({
        archivedAt: null,
        banned: false,
        id: company.employerUserId,
        status: "active",
      })
      .first();

    if (owner !== null) {
      return owner.id;
    }
  }

  const representative = await db.orm.public.CompanyRepresentative.select(
    "userId"
  )
    .where({
      companyId: company.id,
      isAuthorizedRepresentative: true,
      status: "active",
    })
    .where((x) => x.userId.isNotNull())
    .orderBy((x) => x.createdAt.asc())
    .first();

  return representative?.userId ?? null;
};

const requestRestorationEvidence = async (
  db: DatabaseClient,
  company: LifecycleCompany,
  gaps: readonly RestorationEvidenceGap[],
  rules: readonly {
    alternatives: string;
    applicability: string;
    correctionInstructions: string;
    formats: string;
    id: bigint;
    instructions: string;
    maxKb: number;
    name: string;
    organizationTypes: string;
    required: boolean;
    trackExpiry: boolean;
    version: number;
  }[],
  obligations: readonly {
    expiry: Date | null;
    id: bigint;
    name: string;
    required: boolean;
    submitted: Date | null;
    version: number;
  }[],
  today: Date
) => {
  const recipient = await restoreEvidenceRecipient(db, company);

  const obligationByName = new Map(
    obligations.map((obligation) => [obligation.name, obligation])
  );

  const effectiveToday = evidenceToday(today);

  await Promise.all(
    gaps.map(async (gap) => {
      const rule = rules.find((item) => String(item.id) === gap.ruleId);

      if (rule === undefined) {
        return;
      }

      if (gap.obligationId === null) {
        await db.orm.public.EvidenceObligation.select("id").create({
          companyId: company.id,
          name: rule.name,
          required: rule.required,
          ruleId: rule.id,
        });
      } else if (gap.reason === "outdated") {
        const existing = obligationByName.get(gap.name);

        const keepExpired =
          existing?.expiry !== null &&
          existing?.expiry !== undefined &&
          existing.expiry.getTime() < effectiveToday.getTime();

        await db.orm.public.EvidenceObligation.where({
          id: BigInt(gap.obligationId),
        }).updateFirst((o, { fns }) => ({
          corrections: 0,
          extensionStart: null,
          expiry: dateStringOrNull(keepExpired ? existing?.expiry : null),
          feedback: null,
          pending: false,
          reference: null,
          required: rule.required,
          ruleId: rule.id,
          submitted: dateStringOrNull(keepExpired ? existing?.submitted : null),
          version: fns.raw`${o.version} + 1`.returns("pg/int4@1"),
        }));
      }

      if (recipient === null) {
        return;
      }

      const title =
        `Company evidence requested: ${rule.name} version ${rule.version}`.slice(
          0,
          200
        );

      const body = [
        rule.instructions,
        `Allowed formats: ${rule.formats}. Maximum size: ${rule.maxKb} KB.`,
        rule.correctionInstructions,
        `${gap.name}: ${gap.reason} evidence is needed after restoration.`,
      ].join("\n");

      const slug =
        `restore-evidence-${company.id}-${rule.id}-${recipient}`.slice(0, 160);

      await db.orm.public.Notification.upsert({
        create: {
          body,
          notificationType: "company_verification",
          recipientId: recipient,
          slug,
          subjectId: company.id,
          subjectSlug: company.slug,
          subjectType: "company",
          title,
        },
        update: { body, title },
        conflictOn: ["slug"],
      });
    })
  );
};

const archiveCompanyRecord: (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["archiveCompany"]>[0]
) => Promise<Result.Result<CompanyArchiveOutcome, OrganizationsError>> = async (
  db,
  input
) => {
  const companyResult = await lockCompanyForLifecycle(db, {
    companyId: input.companyId,
    institutionId: input.institutionId,
  });

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;

  if (company.archivedAt !== null || company.status === "archived") {
    return Result.fail(organizationsConflictError("company_already_archived"));
  }

  const blockers = archiveBlockersFor(
    await blockerFactsForCompany(db, company)
  );

  if (blockers.length > 0) {
    return Result.fail(organizationsConflictError("company_archival_blocked"));
  }

  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    return Result.fail(
      organizationsValidationError("reviewer_account_invalid")
    );
  }

  const updated = await db.orm.public.Company.where({
    archivedAt: null,
    id: company.id,
    recordVersion: company.recordVersion,
  })
    .where((x) => x.status.neq("archived"))
    .updateAndCount((c, { fns }) => ({
      archivedAt: input.now,
      archivedById: actorId,
      archivedFromStatus: company.status,
      archiveReason: input.reason,
      recordVersion: fns.raw`${c.recordVersion} + 1`.returns("pg/int4@1"),
      restorationPending: false,
      status: "archived",
    }));

  if (updated !== 1) {
    return Result.fail(organizationsConflictError("company_archival_blocked"));
  }

  const detail = await readCompanyLifecycle(db, {
    companyId: company.slug,
    institutionId: input.institutionId,
    today: input.today,
  });

  if (detail === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  const auditEvents: AuditInput[] = [
    {
      action: "company.archive",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        fromStatus: company.status,
        reason: input.reason,
        status: companyLifecycleStateLabels.archived,
        toStatus: "archived",
      },
      outcome: "done" as const,
      reason: input.reason,
      targetId: company.slug,
      targetType: "company" as const,
    },
  ];

  return Result.succeed({ auditEvents, company: detail });
};

const databaseStatusForLifecycle = (status: string) => {
  if (status === "verified") {
    return "verified" as const;
  }

  if (status === "needs_revision") {
    return "needs_revision" as const;
  }

  if (status === "rejected") {
    return "rejected" as const;
  }

  if (status === "suspended") {
    return "suspended" as const;
  }

  if (status === "archived") {
    return "archived" as const;
  }

  if (status === "draft") {
    return "draft" as const;
  }

  return "pending_verification" as const;
};

const restoreCompanyRecord: (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["restoreCompany"]>[0]
) => Promise<Result.Result<CompanyRestoreOutcome, OrganizationsError>> = async (
  db,
  input
) => {
  const companyResult = await lockCompanyForLifecycle(db, {
    companyId: input.companyId,
    institutionId: input.institutionId,
  });

  if (Result.isFailure(companyResult)) {
    return Result.fail(companyResult.failure);
  }

  const company = companyResult.success;

  if (company.archivedAt === null && company.status !== "archived") {
    return Result.fail(organizationsConflictError("company_not_archived"));
  }

  const previousStatus =
    company.archivedFromStatus ??
    (company.verifiedAt === null ? "rejected" : "verified");

  const evidence: RestorationEvidenceState =
    previousStatus === "verified"
      ? await restorationEvidenceState(db, company, input.today)
      : { evidenceRestricted: false, gaps: [], obligations: [], rules: [] };

  const plan = restorationPlanFor({
    evidenceGaps: evidence.gaps,
    previousStatus,
  });

  if (plan.outcome === "request_evidence") {
    await requestRestorationEvidence(
      db,
      company,
      evidence.gaps,
      evidence.rules,
      evidence.obligations,
      input.today
    );
  }

  const updated = await db.orm.public.Company.where({
    id: company.id,
    recordVersion: company.recordVersion,
  }).updateAndCount((c, { fns }) => ({
    archivedAt: null,
    archivedById: null,
    archivedFromStatus: null,
    archiveReason: null,
    recordVersion: fns.raw`${c.recordVersion} + 1`.returns("pg/int4@1"),
    restorationPending: plan.restorationPending,
    status: databaseStatusForLifecycle(plan.status),
  }));

  if (updated !== 1) {
    return Result.fail(organizationsConflictError("company_archival_blocked"));
  }

  const detail = await readCompanyLifecycle(db, {
    companyId: company.slug,
    institutionId: input.institutionId,
    today: input.today,
  });

  if (detail === null) {
    return Result.fail(organizationsNotFoundError("company"));
  }

  const auditEvents: AuditInput[] = [
    {
      action: "company.restore",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        approvalReused: plan.approvalReused,
        fromStatus: "archived",
        previousStatus,
        reason: input.reason,
        requestedEvidence: evidence.gaps.map((gap) => ({
          name: gap.name,
          reason: gap.reason,
        })),
        toStatus: plan.status,
      },
      outcome: "done" as const,
      reason: input.reason,
      targetId: company.slug,
      targetType: "company" as const,
    },
  ];

  return Result.succeed({
    approvalReused: plan.approvalReused,
    auditEvents,
    company: detail,
    requestedEvidence: evidence.gaps,
  });
};

const completeEvidenceRestorationRecord = async (
  db: DatabaseClient,
  input: Parameters<
    OrganizationsRepositoryPort["completeEvidenceRestoration"]
  >[0]
) => {
  const companyId = toBigIntId(input.companyId);

  if (companyId === null) {
    return { auditEvents: [], completed: false } satisfies {
      auditEvents: AuditInput[];
      completed: boolean;
    };
  }

  const company = await db.orm.public.Company.select(
    "id",
    "recordVersion",
    "restorationPending",
    "slug",
    "status"
  )
    .where({ id: companyId })
    .first();

  if (
    company === null ||
    !company.restorationPending ||
    company.status !== "needs_revision"
  ) {
    return { auditEvents: [], completed: false } satisfies {
      auditEvents: AuditInput[];
      completed: boolean;
    };
  }

  const updated = await db.orm.public.Company.where({
    id: company.id,
    recordVersion: company.recordVersion,
    restorationPending: true,
    status: "needs_revision",
  }).updateAndCount((c, { fns }) => ({
    recordVersion: fns.raw`${c.recordVersion} + 1`.returns("pg/int4@1"),
    restorationPending: false,
    status: "verified",
  }));

  if (updated !== 1) {
    return { auditEvents: [], completed: false } satisfies {
      auditEvents: AuditInput[];
      completed: boolean;
    };
  }

  return {
    auditEvents: [
      {
        action: "company.restore.complete",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: {
          approvalReused: true,
          companyId: String(company.id),
          status: "verified",
        },
        outcome: "done",
        previousValues: {
          restorationPending: true,
          status: "needs_revision",
        },
        reason: "Restoration evidence approved",
        targetId: company.slug,
        targetType: "company",
      },
    ] satisfies AuditInput[],
    completed: true,
  };
};

const lifecycleStatusCondition =
  (status: CompanyLifecycleState) =>
  (x: ModelAccessor<Contract, "Company", "public">) => {
    if (status === "archived") {
      return or(x.archivedAt.isNotNull(), x.status.eq("archived"));
    }

    if (status === "verified") {
      return and(x.archivedAt.isNull(), x.status.in(["verified", "suspended"]));
    }

    if (status === "pending_verification") {
      return and(x.archivedAt.isNull(), x.status.eq("pending_verification"));
    }

    return and(x.archivedAt.isNull(), x.status.eq(status));
  };

type CompanyLifecycleQuery = Pick<
  Parameters<OrganizationsRepositoryPort["listCompanyLifecycle"]>[0],
  "institutionId" | "search" | "status"
>;

const lifecycleCompanyBase = (
  db: DatabaseClient,
  input: CompanyLifecycleQuery
) => {
  const { institutionId, search, status } = input;
  const institution = institutionId === null ? null : toBigIntId(institutionId);
  const query = search.trim();

  return db.orm.public.Company.select(
    "archivedAt",
    "archiveReason",
    "id",
    "registeredName",
    "slug",
    "status",
    "statusReason",
    "verifiedAt"
  )
    .where((x) => x.status.neq("draft"))
    .with(
      (q) => status !== undefined && q.where(lifecycleStatusCondition(status))
    )
    .with((q) => {
      if (institutionId === null) {
        return q;
      }

      if (institution === null) {
        return q.where((x) =>
          x.institution.some((i) => i.slug.eq(institutionId))
        );
      }

      return q.where({ institutionId: institution });
    })
    .with(
      (q) =>
        query !== "" && q.where((x) => x.registeredName.ilike(`%${query}%`))
    );
};

const toCompanyDirectoryRow = (
  company: {
    archivedAt: Date | null;
    archiveReason: string | null;
    id: bigint;
    registeredName: string;
    slug: string;
    status: string;
    statusReason: string | null;
    verifiedAt: Date | null;
  },
  activity: Map<bigint, Date>
) =>
  ({
    archiveReason: company.archiveReason,
    archivedAt: company.archivedAt?.toISOString() ?? null,
    id: company.slug,
    lastRecruitmentActivityAt: activity.get(company.id)?.toISOString() ?? null,
    name: company.registeredName,
    status: lifecycleStateOf({
      archivedAt: company.archivedAt,
      status: company.status,
    }),
    statusReason: company.statusReason,
    verifiedAt: company.verifiedAt?.toISOString() ?? null,
  }) satisfies CompanyDirectoryRow;

const listCompanyLifecycleRows = async (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["listCompanyLifecycle"]>[0]
) => {
  const companies = await lifecycleCompanyBase(db, input)
    .orderBy((x) => x.registeredName.asc())
    .all();

  const activity = await recruitmentActivityFor(
    db,
    companies.map((company) => company.id)
  );

  return companies.map((company) => toCompanyDirectoryRow(company, activity));
};

const listCompanyLifecyclePageRows = async (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["listCompanyLifecyclePage"]>[0]
) => {
  const { page, size } = input;

  const { total } = await lifecycleCompanyBase(db, input).aggregate((a) => ({
    total: a.count(),
  }));

  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pageCount);

  const companies = await lifecycleCompanyBase(db, input)
    .orderBy((x) => x.registeredName.asc())
    .limit(size)
    .offset((current - 1) * size)
    .all();

  const activity = await recruitmentActivityFor(
    db,
    companies.map((company) => company.id)
  );

  return {
    page: current,
    pageCount,
    rows: companies.map((company) => toCompanyDirectoryRow(company, activity)),
    size,
    total,
  } satisfies PageRows<CompanyDirectoryRow>;
};

type CompanyProfileUpdateInput = Parameters<
  OrganizationsRepositoryPort["updateCompanyProfile"]
>[0];

interface ProfileUpdateData {
  contactEmail?: string;
  contactPhone?: string;
  description?: string | null;
  logoFileId?: bigint | null;
  website?: string | null;
}

interface CompanyProfileValues {
  contactEmail: string;
  contactPhone: string;
  description: string | null;
  logoFileId: string | null;
  website: string | null;
}

const profileValuesOf = (record: {
  contactEmail: string;
  contactPhone: string;
  description: string | null;
  logoFileId: bigint | null;
  website: string | null;
}) => ({
  contactEmail: record.contactEmail,
  contactPhone: record.contactPhone,
  description: record.description,
  logoFileId: record.logoFileId === null ? null : String(record.logoFileId),
  website: record.website,
});

const nextProfileValues = (
  previous: CompanyProfileValues,
  profile: CompanyProfileUpdateInput["profile"]
) => {
  const next = { ...previous };

  if (profile.contactEmail !== undefined) {
    next.contactEmail = profile.contactEmail;
  }

  if (profile.contactPhone !== undefined) {
    next.contactPhone = profile.contactPhone;
  }

  if (profile.description !== undefined) {
    next.description = profile.description;
  }

  if (profile.logoFileId !== undefined) {
    next.logoFileId = profile.logoFileId;
  }

  if (profile.website !== undefined) {
    next.website = profile.website;
  }

  return next;
};

const profileLogoId: (
  value: string | null | undefined
) => Effect.Effect<bigint | null | undefined, OrganizationsError> = (value) => {
  if (value === undefined) {
    return Effect.undefined;
  }

  if (value === null) {
    return Effect.succeed(null);
  }

  const parsed = toBigIntId(value);

  if (parsed === null) {
    return Effect.fail(organizationsValidationError("profile_invalid"));
  }

  return Effect.succeed(parsed);
};

const profileUpdateData = (
  profile: CompanyProfileUpdateInput["profile"],
  logoFileId: bigint | null | undefined
) => {
  const data: ProfileUpdateData = {};

  if (profile.contactEmail !== undefined) {
    data.contactEmail = profile.contactEmail;
  }

  if (profile.contactPhone !== undefined) {
    data.contactPhone = profile.contactPhone;
  }

  if (profile.description !== undefined) {
    data.description =
      profile.description.length === 0 ? null : profile.description;
  }

  if (logoFileId !== undefined) {
    data.logoFileId = logoFileId;
  }

  if (profile.website !== undefined) {
    data.website = profile.website.length === 0 ? null : profile.website;
  }

  return data;
};

type CompanyReportFiltersInput = Parameters<
  OrganizationsRepositoryPort["companyReportFacts"]
>[0];

const companyReportStatusValues: ReadonlySet<string> = new Set([
  "draft",
  "pending_verification",
  "needs_revision",
  "verified",
  "rejected",
  "suspended",
  "inactive",
  "archived",
]);

const isCompanyReportStatus = (value: string): value is DbCompanyStatus =>
  companyReportStatusValues.has(value);

const companyReportFiltersValid = (input: {
  status: string;
  presence: string;
}) =>
  (input.status === "" || isCompanyReportStatus(input.status)) &&
  (input.presence === "" ||
    input.presence === "with" ||
    input.presence === "without");

const companyReportInstitutionId = async (
  db: DatabaseClient,
  input: CompanyReportFiltersInput
) => {
  const id = toBigIntId(input.actorId);

  if (id === null) {
    return null;
  }

  const institution = toBigIntId(input.institution);

  const auditor = await db.orm.public.User.select("institutionId")
    .where({
      id,
      role: "auditor",
      status: "active",
      archivedAt: null,
    })
    .with((q) => {
      if (input.institution === null) {
        return q;
      }

      if (institution === null) {
        return q.where((x) =>
          x.institution.some((i) => i.slug.eq(input.institution))
        );
      }

      return q.where({ institutionId: institution });
    })
    .first();

  if (auditor === null || auditor.institutionId === null) {
    return null;
  }

  return auditor.institutionId;
};

const companyReportBase = (
  db: DatabaseClient,
  input: CompanyReportFiltersInput & { institutionId: bigint }
) => {
  const { today } = input;

  return db.orm.public.Company.select(
    "registeredName",
    "industry",
    "address",
    "source",
    "status"
  )
    .where({
      institutionId: input.institutionId,
      mergedIntoId: null,
    })
    .where((x) => x.status.neq("draft"))
    .with(
      (q) =>
        input.search !== "" &&
        q.where((x) => x.registeredName.ilike(`%${input.search}%`))
    )
    .with(
      (q) =>
        input.industry !== "" &&
        q.where((x) => x.industry.ilike(`%${input.industry}%`))
    )
    .with(
      (q) =>
        input.location !== "" &&
        q.where((x) => x.address.ilike(`%${input.location}%`))
    )
    .with((q) => {
      const { status } = input;

      if (status === "" || !isCompanyReportStatus(status)) {
        return q;
      }

      return q.where((x) => x.status.eq(status));
    })
    .with((q) => {
      if (input.presence === "") {
        return q;
      }

      if (input.presence === "with") {
        return q.where((x) =>
          x.companyRepresentatives.some((r) =>
            and(
              r.status.eq("active"),
              r.validFrom.lte(today),
              or(r.validTo.isNull(), r.validTo.gte(today))
            )
          )
        );
      }

      return q.where((x) =>
        x.companyRepresentatives.none((r) =>
          and(
            r.status.eq("active"),
            r.validFrom.lte(today),
            or(r.validTo.isNull(), r.validTo.gte(today))
          )
        )
      );
    });
};

const readCompanyReportFacts = async (
  db: DatabaseClient,
  input: CompanyReportFiltersInput & { institutionId: bigint },
  window?: { limit: number; offset: number }
) => {
  const { today } = input;

  const coverageDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(today);

  const ordered = companyReportBase(db, input)
    .include("companyRepresentatives", (representative) =>
      representative
        .where((r) =>
          and(
            r.status.eq("active"),
            r.validFrom.lte(today),
            or(r.validTo.isNull(), r.validTo.gte(today))
          )
        )
        .count()
    )
    .include("companyVerificationReviews", (review) =>
      review.select("decision")
    )
    .include("companyDocuments", (document) =>
      document.select("status").where((x) => x.status.neq("superseded"))
    )
    .include("postings", (posting) =>
      posting
        .select("status")
        .where((x) => x.status.neq("draft"))
        .include("applications", (application) => application.select("status"))
    )
    .include("moaSharedAgreements", (agreement) =>
      agreement.select("isActive", "coveredFrom", "coveredUntil", "notarized")
    )
    .orderBy([(x) => x.registeredName.asc(), (x) => x.id.asc()]);

  const rows =
    window === undefined
      ? await ordered.all()
      : await ordered.limit(window.limit).offset(window.offset).all();

  return rows.map((row) => {
    const applications = row.postings.flatMap((p) => p.applications);

    return {
      name: row.registeredName,
      industry: row.industry,
      location: row.address,
      source: row.source,
      status: row.status,
      representatives: row.companyRepresentatives,
      reviews: row.companyVerificationReviews.length,
      approved: row.companyVerificationReviews.filter(
        (r) => r.decision === "approved"
      ).length,
      postings: row.postings.length,
      published: row.postings.filter((p) => p.status === "published").length,
      applications: applications.length,
      accepted: applications.filter((r) => r.status === "offer_accepted")
        .length,
      documents: row.companyDocuments.length,
      compliant: row.companyDocuments.filter((d) => d.status === "accepted")
        .length,
      agreements: row.moaSharedAgreements.length,
      current: row.moaSharedAgreements.filter(
        (m) =>
          m.isActive &&
          m.notarized &&
          m.coveredFrom.slice(0, 10) <= coverageDate &&
          (m.coveredUntil === null ||
            m.coveredUntil.slice(0, 10) >= coverageDate)
      ).length,
    } satisfies CompanyReportFact;
  });
};

const companyReportFactsFor = async (
  db: DatabaseClient,
  input: CompanyReportFiltersInput
) => {
  const institutionId = await companyReportInstitutionId(db, input);

  if (institutionId === null) {
    return null;
  }

  if (!companyReportFiltersValid(input)) {
    return [];
  }

  return await readCompanyReportFacts(db, { ...input, institutionId });
};

const companyReportFactsPageFor = async (
  db: DatabaseClient,
  input: Parameters<OrganizationsRepositoryPort["companyReportFactsPage"]>[0]
) => {
  const institutionId = await companyReportInstitutionId(db, input);

  if (institutionId === null) {
    return null;
  }

  const { page, size } = input;

  if (!companyReportFiltersValid(input)) {
    return {
      page: 1,
      pageCount: 1,
      rows: [],
      size,
      total: 0,
    } satisfies PageRows<CompanyReportFact>;
  }

  const scoped = { ...input, institutionId };

  const { total } = await companyReportBase(db, scoped).aggregate((a) => ({
    total: a.count(),
  }));

  const pageCount = Math.max(1, Math.ceil(total / size));

  const current = Math.min(Math.max(1, page), pageCount);

  const rows = await readCompanyReportFacts(db, scoped, {
    limit: size,
    offset: (current - 1) * size,
  });

  return {
    page: current,
    pageCount,
    rows,
    size,
    total,
  } satisfies PageRows<CompanyReportFact>;
};

const createOrganizationsRepositoryFor = (db: DatabaseClient) =>
  ({
    actorIsActiveEmployer: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_account"),
        try: async () => {
          const userId = toBigIntId(input.userId);

          if (userId === null) {
            return false;
          }

          const user = await db.orm.public.User.select("id")
            .where({ id: userId })
            .first();

          return user !== null;
        },
      }),

    getRepresentativeCompanyProfile: (input) =>
      Effect.gen(function* getRepresentativeCompanyProfileEffect() {
        const userId = toBigIntId(input.actorId);

        if (userId === null) {
          return null;
        }

        const record = yield* Effect.tryPromise({
          catch: (cause) => asOrganizationsError(cause, "read_company"),
          try: async () =>
            await db.orm.public.Company.select(
              "contactEmail",
              "contactPhone",
              "description",
              "id",
              "registeredName",
              "slug",
              "website"
            )
              .include("logoFile", (file) => file.select("slug"))
              .where((x) =>
                and(
                  x.archivedAt.isNull(),
                  x.status.neq("draft"),
                  or(
                    x.employerUserId.eq(userId),
                    x.companyRepresentatives.some((representative) =>
                      and(
                        representative.isAuthorizedRepresentative.eq(true),
                        representative.status.eq("active"),
                        representative.userId.eq(userId)
                      )
                    )
                  )
                )
              )
              .first(),
        });

        return record === null
          ? null
          : {
              companyId: record.slug,
              contactEmail: record.contactEmail,
              contactPhone: record.contactPhone,
              description: record.description,
              logoFileSlug: record.logoFile?.slug ?? null,
              name: record.registeredName,
              website: record.website,
            };
      }),

    updateCompanyProfile: (input) =>
      Effect.gen(function* updateCompanyProfileEffect() {
        const userId = toBigIntId(input.actorId);

        if (userId === null) {
          return yield* organizationsValidationError(
            "employer_account_invalid"
          );
        }

        const numericId = toBigIntId(input.companyId);

        const record = yield* Effect.tryPromise({
          catch: (cause) =>
            asOrganizationsError(cause, "update_company_profile"),
          try: async () =>
            await db.orm.public.Company.with(companyFragment(db, false))
              .where((x) =>
                numericId === null
                  ? x.slug.eq(input.companyId)
                  : or(x.slug.eq(input.companyId), x.id.eq(numericId))
              )
              .where((x) =>
                and(
                  x.archivedAt.isNull(),
                  or(
                    x.employerUserId.eq(userId),
                    x.companyRepresentatives.some((representative) =>
                      and(
                        representative.isAuthorizedRepresentative.eq(true),
                        representative.status.eq("active"),
                        representative.userId.eq(userId)
                      )
                    )
                  )
                )
              )
              .first(),
        });

        if (record === null) {
          return yield* organizationsForbiddenError(
            "active_representative_required"
          );
        }

        const previousValues = profileValuesOf(record);
        const nextValues = nextProfileValues(previousValues, input.profile);
        const logoFileId = yield* profileLogoId(input.profile.logoFileId);

        const updated = yield* Effect.tryPromise({
          catch: (cause) =>
            asOrganizationsError(cause, "update_company_profile"),
          try: async () =>
            await db.orm.public.Company.with(companyFragment(db, false))
              .where({ id: record.id })
              .updateFirst((c, { fns }) => ({
                ...profileUpdateData(input.profile, logoFileId),
                recordVersion: fns.raw`${c.recordVersion} + 1`.returns(
                  "pg/int4@1"
                ),
              })),
        });

        const detail = yield* liftRowResult(toCompanyDetail(updated), (cause) =>
          asOrganizationsError(cause, "update_company_profile")
        );

        return {
          auditEvents: [
            {
              action: "company.profile.update",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: nextValues,
              outcome: "done" as const,
              previousValues,
              reason: null,
              targetId: record.slug,
              targetType: "company" as const,
            },
          ] satisfies AuditInput[],
          company: detail,
        };
      }),

    archiveCompany: (input) =>
      Effect.gen(function* archiveCompanyEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) => asOrganizationsError(cause, "archive_company"),
          try: async () => await archiveCompanyRecord(db, input),
        });

        if (Result.isFailure(result)) {
          return yield* result.failure;
        }

        return result.success;
      }),

    getCompanyLifecycle: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => await readCompanyLifecycle(db, input),
      }),

    companyReportFacts: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => await companyReportFactsFor(db, input),
      }),

    companyReportFactsPage: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => await companyReportFactsPageFor(db, input),
      }),
    listCompanyLifecycle: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => await listCompanyLifecycleRows(db, input),
      }),

    listCompanyLifecyclePage: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOrganizationsError(cause, "read_company_lifecycle"),
        try: async () => await listCompanyLifecyclePageRows(db, input),
      }),

    restoreCompany: (input) =>
      Effect.gen(function* restoreCompanyEffect() {
        const result = yield* Effect.tryPromise({
          catch: (cause) => asOrganizationsError(cause, "restore_company"),
          try: async () => await restoreCompanyRecord(db, input),
        });

        if (Result.isFailure(result)) {
          return yield* result.failure;
        }

        return result.success;
      }),

    completeEvidenceRestoration: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asOrganizationsError(cause, "complete_evidence_restoration"),
        try: async () => await completeEvidenceRestorationRecord(db, input),
      }),

    findCompaniesByAddress: (input) =>
      dbResultCall("read_companies", async () => {
        const rawRows = await db.orm.public.Company.select(
          "address",
          "registeredName",
          "slug"
        )
          .where({ archivedAt: null })
          .where((x) => x.address.ilike(`%${input.address}%`))
          .all();

        const rows = Result.all(
          rawRows.map((row) => decodeRowResult(addressCompanyRowSchema, row))
        );

        return pipe(
          rows,
          Result.map((values) =>
            values.map((row) => ({
              address: row.address,
              id: row.slug,
              name: row.registeredName,
            }))
          )
        );
      }),

    listCompanyPlacements: (input) =>
      dbResultCall("read_placements", async () => {
        const search = input.search.trim();

        const query = db.orm.public.Placement.where({
          source: "internal",
          externalRequestId: null,
        })
          .where((x) =>
            x.company.some((company) => company.slug.eq(input.companyId))
          )
          .with(
            (q) =>
              search !== "" &&
              q.where((x) =>
                x.student.some((student) =>
                  student.name.ilike(`%${escapedLikeValue(search)}%`)
                )
              )
          )
          .include("company", (company) => company.select("registeredName"))
          .include("enrollment", (enrollment) => enrollment.select("yearLevel"))
          .include("program", (program) => program.select("abbreviation"))
          .include("student", (student) => student.select("name"))
          .orderBy([
            (x) => x.confirmedAt.desc({ nulls: "last" }),
            (x) => x.id.desc(),
          ])
          .offset(input.offset);

        const rawRows = await (
          input.limit === null ? query : query.limit(input.limit)
        ).all();

        const rows = Result.all(
          rawRows.map((row) =>
            Schema.decodeUnknownResult(companyPlacementRowSchema)({
              ...row,
              officialCompletionDate: dateOrNull(row.officialCompletionDate),
              officialStartDate: dateOrNull(row.officialStartDate),
            })
          )
        );

        return pipe(
          rows,
          Result.map((values) =>
            values.map((row) => ({
              companyName: row.company.registeredName,
              endsAt: (
                row.officialCompletionDate ??
                row.completedAt ??
                row.endedAt ??
                row.confirmedAt
              ).toISOString(),
              id: row.slug,
              programCode: row.program.abbreviation,
              startedAt: (
                row.officialStartDate ?? row.confirmedAt
              ).toISOString(),
              status: row.status,
              studentName: row.student.name,
              supervisorName: row.supervisorName,
              yearLevel: row.enrollment?.yearLevel ?? 0,
            }))
          )
        );
      }),

    listOwnMemberships: (input) =>
      dbResultCall("read_memberships", async () => {
        const userId = toBigIntId(input.userId);

        if (userId === null) {
          return Result.succeed([]);
        }

        const rows = await db.orm.public.EmployerClaim.with(claimFragment(db))
          .where({ claimantId: userId })
          .orderBy((x) => x.createdAt.desc())
          .all();

        return Result.all(rows.map(toMembershipRow));
      }),

    membershipIsActive: (input) =>
      dbResultCall("read_membership", async () => {
        const userId = toBigIntId(input.userId);

        if (userId === null) {
          return Result.succeed(false);
        }

        const company = await db.orm.public.Company.select("employerUserId")
          .where({ slug: input.companyId })
          .first();

        if (company !== null) {
          const decoded = decodeRowResult(employerUserIdRowSchema, company);

          if (Result.isFailure(decoded)) {
            return Result.fail(decoded.failure);
          }

          if (decoded.success.employerUserId === userId) {
            return Result.succeed(true);
          }
        }

        const claim = await db.orm.public.EmployerClaim.select("id")
          .where({ claimantId: userId, status: "approved" })
          .where((x) => x.company.some((item) => item.slug.eq(input.companyId)))
          .first();

        return Result.succeed(claim !== null);
      }),

    requestMembership: (input) =>
      dbResultCall(
        "request_membership",
        async () =>
          await runWithClient(
            db,
            async (tx) => await requestMembershipInTransaction(tx, input)
          )
      ),

    decideMembership: (input) =>
      Effect.gen(function* decideMembershipEffect() {
        const result = yield* Effect.tryPromise({
          catch: membershipDecisionError,
          try: async () =>
            await runWithClient(
              db,
              async (tx) => await decideMembershipInTransaction(tx, input)
            ),
        });

        return yield* decode("decide_membership", result);
      }),

    getCompany: (id, viewer) =>
      dbResultCall("read_company", async () => {
        const record = await db.orm.public.Company.with(
          companyFragment(db, viewer.role === "company_representative")
        )
          .where(companyWhereFor(viewer))
          .where({ archivedAt: null, slug: id })
          .first();

        if (record === null) {
          return Result.succeed(null);
        }

        return toCompanyDetail(record);
      }),

    listCompanies: (query) =>
      dbResultCall("read_companies", async () => {
        const rows = await companyListBase(db, query)
          .with(companyListFragment(db, query.companyId !== undefined))
          .orderBy((x) => x.registeredName.asc())
          .all();

        return Result.all(rows.map((row) => toCompanyListRow(row)));
      }),

    listCompaniesPage: (query) =>
      dbResultCall("read_companies", async () => {
        const { page, size } = query;

        const { total } = await companyListBase(db, query).aggregate((a) => ({
          total: a.count(),
        }));

        const pageCount = Math.max(1, Math.ceil(total / size));
        const current = Math.min(Math.max(1, page), pageCount);

        const rows = await companyListBase(db, query)
          .with(companyListFragment(db, query.companyId !== undefined))
          .orderBy((x) => x.registeredName.asc())
          .limit(size)
          .offset((current - 1) * size)
          .all();

        return Result.map(
          Result.all(rows.map((row) => toCompanyListRow(row))),
          (values) =>
            ({
              page: current,
              pageCount,
              rows: values,
              size,
              total,
            }) satisfies PageRows<CompanyRow>
        );
      }),

    listMemberships: (query) =>
      dbResultCall("read_memberships", async () => {
        const { companyId } = query;

        const statuses =
          query.status === undefined
            ? null
            : membershipStatusToDatabase(query.status);

        const rows = await db.orm.public.EmployerClaim.with(claimFragment(db))
          .orderBy((x) => x.createdAt.desc())
          .with((q) =>
            companyId === undefined
              ? undefined
              : q.where((x) =>
                  x.company.some((company) => company.slug.eq(companyId))
                )
          )
          .with((q) =>
            statuses === null
              ? undefined
              : q.where((x) => x.status.in(statuses))
          )
          .all();

        const decoded = Result.all(rows.map((row) => toMembershipRow(row)));

        return pipe(
          decoded,
          Result.map((values) => {
            const search = query.search.trim().toLocaleLowerCase("en-PH");

            return values.filter(
              (row) =>
                search.length === 0 ||
                row.companyName.toLocaleLowerCase("en-PH").includes(search) ||
                row.userName.toLocaleLowerCase("en-PH").includes(search)
            );
          })
        );
      }),

    resubmitCompany: (input) =>
      dbResultCall(
        "resubmit_company",
        async () =>
          await runWithClient(db, async (tx) => {
            const company = await tx.orm.public.Company.with(
              companyFragment(tx, false)
            )
              .where({ archivedAt: null, slug: input.companyId })
              .first();

            if (company === null) {
              throw organizationsNotFoundError("company");
            }

            const decodedResult =
              Schema.decodeResult(companyRecordSchema8)(company);

            if (Result.isFailure(decodedResult)) {
              return Result.fail(decodedResult.failure);
            }

            const decodedCompany = decodedResult.success;

            if (
              resubmitTransition(
                companyStatusToDomain(decodedCompany.status)
              ) === null ||
              (await tx.orm.public.RegistrationVersion.select("id")
                .where({ companyId: decodedCompany.id })
                .first())
            ) {
              throw organizationsConflictError("company_not_rejected");
            }

            const updated = await tx.orm.public.Company.with(
              companyFragment(tx, false)
            )
              .where({ id: decodedCompany.id })
              .updateFirst({
                address: input.company.address,
                contactEmail: input.company.contactEmail,
                description: input.company.description,
                industry: input.company.industry,
                registeredName: input.company.name,
                status: "pending_verification",
                statusReason: null,
                website: input.company.website,
              });

            const auditEvents: AuditInput[] = [
              {
                action: "company.resubmit",
                actorId: input.actorId,
                actorRole: input.actorRole,
                outcome: "done",
                targetId: decodedCompany.slug,
                targetType: "company",
              },
            ];

            return Result.map(toCompanyDetail(updated), (detail) => ({
              auditEvents,
              company: detail,
            }));
          })
      ),

    signupEmployer: (input) =>
      dbResultCall(
        "create_company",
        async () =>
          await runWithClient(db, async (tx) => {
            const actorId = employerActorIdFor(input.actorId);

            const accountRow = await tx.orm.public.User.select("institutionId")
              .where({ id: actorId })
              .first();

            const institutionResult = await employerInstitutionFor(
              tx,
              accountRow
            );

            if (Result.isFailure(institutionResult)) {
              return Result.fail(institutionResult.failure);
            }

            const companyResult = decodeRowResult(
              idSlugRowSchema,
              await tx.orm.public.Company.select("id", "slug").create({
                address: input.company.address,
                contactEmail: input.company.contactEmail,
                contactPhone: "",
                description: input.company.description,
                employerUserId: actorId,
                industry: input.company.industry,
                institutionId: institutionResult.success,
                registeredName: input.company.name,
                slug: companySlug(input.company.name),
                source: "employer_registered",
                status: "draft",
                submittedById: actorId,
                website: input.company.website,
              })
            );

            if (Result.isFailure(companyResult)) {
              return Result.fail(companyResult.failure);
            }

            const company = companyResult.success;

            await tx.orm.public.CompanyRepresentative.create({
              companyId: company.id,
              email: input.company.contactEmail,
              fullName: input.company.contactName,
              slug: randomUUID(),
              userId: actorId,
            });

            return Result.succeed({
              auditEvents: [
                {
                  action: "company.signup",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  outcome: "done",
                  targetId: company.slug,
                  targetType: "company",
                },
              ] satisfies AuditInput[],
              companyId: company.slug,
              membershipId: company.slug,
            });
          })
      ),

    registerEmployer: (input) =>
      dbResultCall(
        "create_company",
        async () =>
          await runWithClient(db, async (tx) => {
            const actorId = employerActorIdFor(input.actorId);

            const accountRow = await tx.orm.public.User.select("institutionId")
              .where({ id: actorId })
              .where((x) => x.role.in(["student", "company_representative"]))
              .first();

            if (accountRow === null) {
              throw organizationsValidationError("employer_account_invalid");
            }

            const institutionResult = await employerInstitutionFor(
              tx,
              accountRow
            );

            if (Result.isFailure(institutionResult)) {
              return Result.fail(institutionResult.failure);
            }

            const companyResult = decodeRowResult(
              idSlugRowSchema,
              await tx.orm.public.Company.select("id", "slug").create({
                address: input.company.address,
                contactEmail: input.company.contactEmail,
                contactPhone: "",
                description: input.company.description,
                employerUserId: actorId,
                industry: input.company.industry,
                institutionId: institutionResult.success,
                registeredName: input.company.name,
                slug: companySlug(input.company.name),
                source: "employer_registered",
                status: "draft",
                submittedById: actorId,
                website: input.company.website,
              })
            );

            if (Result.isFailure(companyResult)) {
              return Result.fail(companyResult.failure);
            }

            const company = companyResult.success;

            await tx.orm.public.CompanyRepresentative.create({
              companyId: company.id,
              email: input.company.contactEmail,
              fullName: input.company.contactName,
              slug: randomUUID(),
              userId: actorId,
            });

            await tx.orm.public.User.where({ id: actorId }).updateFirst({
              role: DatabaseUserRole.company_representative,
              institutionId: institutionResult.success,
            });

            return Result.succeed({
              auditEvents: [
                {
                  action: "company.signup",
                  actorId: input.actorId,
                  actorRole: input.actorRole,
                  outcome: "done",
                  targetId: company.slug,
                  targetType: "company",
                },
              ] satisfies AuditInput[],
              companyId: company.slug,
              membershipId: company.slug,
            });
          })
      ),
  }) satisfies OrganizationsRepositoryPort;

const runOnRepository = <A, E>(
  use: (repository: OrganizationsRepositoryPort) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createOrganizationsRepositoryFor(db)));

export const createPrismaOrganizationsRepository = () => {
  const repository: OrganizationsRepositoryPort = {
    actorIsActiveEmployer: (input) =>
      runOnRepository((repo) => repo.actorIsActiveEmployer(input)),
    archiveCompany: (input) =>
      runOnRepository((repo) => repo.archiveCompany(input)),
    getRepresentativeCompanyProfile: (input) =>
      runOnRepository((repo) => repo.getRepresentativeCompanyProfile(input)),
    updateCompanyProfile: (input) =>
      runOnRepository((repo) => repo.updateCompanyProfile(input)),
    getCompanyLifecycle: (input) =>
      runOnRepository((repo) => repo.getCompanyLifecycle(input)),
    companyReportFacts: (input) =>
      runOnRepository((repo) => repo.companyReportFacts(input)),
    companyReportFactsPage: (input) =>
      runOnRepository((repo) => repo.companyReportFactsPage(input)),
    listCompanyLifecycle: (input) =>
      runOnRepository((repo) => repo.listCompanyLifecycle(input)),
    listCompanyLifecyclePage: (input) =>
      runOnRepository((repo) => repo.listCompanyLifecyclePage(input)),
    restoreCompany: (input) =>
      runOnRepository((repo) => repo.restoreCompany(input)),
    completeEvidenceRestoration: (input) =>
      runOnRepository((repo) => repo.completeEvidenceRestoration(input)),
    decideMembership: (input) =>
      runOnRepository((repo) => repo.decideMembership(input)),
    findCompaniesByAddress: (input) =>
      runOnRepository((repo) => repo.findCompaniesByAddress(input)),
    getCompany: (id, viewer) =>
      runOnRepository((repo) => repo.getCompany(id, viewer)),
    listCompanies: (query) =>
      runOnRepository((repo) => repo.listCompanies(query)),
    listCompaniesPage: (query) =>
      runOnRepository((repo) => repo.listCompaniesPage(query)),
    listCompanyPlacements: (input) =>
      runOnRepository((repo) => repo.listCompanyPlacements(input)),
    listMemberships: (query) =>
      runOnRepository((repo) => repo.listMemberships(query)),
    listOwnMemberships: (input) =>
      runOnRepository((repo) => repo.listOwnMemberships(input)),
    membershipIsActive: (input) =>
      runOnRepository((repo) => repo.membershipIsActive(input)),
    registerEmployer: (input) =>
      runOnRepository((repo) => repo.registerEmployer(input)),
    requestMembership: (input) =>
      runOnRepository((repo) => repo.requestMembership(input)),
    resubmitCompany: (input) =>
      runOnRepository((repo) => repo.resubmitCompany(input)),
    signupEmployer: (input) =>
      runOnRepository((repo) => repo.signupEmployer(input)),
  };

  return repository;
};
