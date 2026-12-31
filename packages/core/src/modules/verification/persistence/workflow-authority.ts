import { createHash, randomUUID } from "node:crypto";

import { and } from "@catalyst-v2/db";
import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  AuthorityAccountWorkflowContract,
  AuthorityAccountIdentity,
  AuthorityAccountContact,
} from "@core/modules/identity/identity.public";
import { AuthorityAccountWorkflow } from "@core/modules/identity/identity.public";
import type {
  AuthorityCompanyHost,
  AuthorityCompanySummary,
  AuthorityCompanyWorkflowContract,
} from "@core/modules/organizations/organizations.public";
import { AuthorityCompanyWorkflow } from "@core/modules/organizations/organizations.public";
import { jpegRendition } from "@core/modules/verification/application/image-preview";
import type {
  AuthorityDeskHost,
  AuthorityReviewView,
  VerificationEmailEvent,
  VerificationNoticeEvent,
  WorkflowResult,
} from "@core/modules/verification/application/ports/verification-workflow-repository";
import {
  isVerificationError,
  verificationDatabaseError,
} from "@core/modules/verification/application/verification-errors";
import type { VerificationDatabaseReason } from "@core/modules/verification/application/verification-errors";
import {
  authorityFieldValues,
  authorityValueLimitFor,
} from "@core/modules/verification/domain/authority-policy";
import type { AuthorityField } from "@core/modules/verification/domain/authority-policy";
import {
  isVerificationRejectionCategory,
  rejectionRequiresClearance,
} from "@core/modules/verification/domain/rejection-policy";
import type { AuthorityRequestInput } from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Option, Schema } from "effect";

const day = 86_400_000;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const changeFields: ReadonlySet<AuthorityField> = new Set([
  "address",
  "registeredName",
  "fullName",
  "jobTitle",
]);

const snapshotSchema = Schema.fromJsonString(
  Schema.Struct({
    applicant: Schema.String,
    company: Schema.String,
    evidence: Schema.String,
    field: Schema.Literals(authorityFieldValues),
    from: Schema.optional(Schema.String),
    previous: Schema.String,
    reason: Schema.String,
    value: Schema.String,
    version: Schema.Finite,
  })
);

const payloadRecordSchema = Schema.fromJsonString(
  Schema.Record(Schema.String, Schema.String)
);

const asVerificationError =
  (reason: VerificationDatabaseReason) => (cause: unknown) =>
    isVerificationError(cause)
      ? cause
      : verificationDatabaseError(reason, cause);

const dbCall = <A>(
  reason: VerificationDatabaseReason,
  work: (db: DatabaseClient) => Promise<A>
) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: asVerificationError(reason),
      try: async () => await work(db),
    })
  );

const ownerCall = <A, E, R>(
  reason: VerificationDatabaseReason,
  effect: Effect.Effect<A, E, R>
) => effect.pipe(Effect.mapError(asVerificationError(reason)));

const emptyResult = <A>(value: A) =>
  ({
    auditEvents: [],
    noticeEvents: [],
    value,
  }) satisfies WorkflowResult<A>;

const offsetDate = (date: Date, milliseconds: number) =>
  new Date(date.getTime() + milliseconds);

const ownerText = (id: bigint | null) => (id === null ? null : String(id));

const emailKey = (id: string) => `authority-email:${id}`;

const digest = (email: string, proof: string) =>
  createHash("sha256")
    .update(JSON.stringify([email, proof]))
    .digest("hex");

interface Applicant {
  readonly email: string;
  readonly id: string;
  readonly institutionId: string;
  readonly name: string;
  readonly own: AuthorityCompanySummary | null;
  readonly role: "company_representative" | "student";
}

const buildApplicantContext = (
  actor: Actor,
  accounts: AuthorityAccountWorkflowContract,
  companies: AuthorityCompanyWorkflowContract,
  reason: VerificationDatabaseReason
) =>
  Effect.gen(function* buildApplicantContextEffect() {
    if (actor.role !== "student" && actor.role !== "company_representative") {
      return null;
    }

    const account = yield* ownerCall(
      reason,
      accounts.findActiveAuthorityAccount({
        role: actor.role,
        userId: actor.userId,
      })
    );

    if (account === null) {
      return null;
    }

    const own =
      actor.role === "company_representative"
        ? yield* ownerCall(
            reason,
            companies.findOwnedCompany({
              institutionId: account.institutionId,
              userId: account.id,
            })
          )
        : null;

    const institutionId = account.institutionId ?? own?.institutionId ?? null;

    if (institutionId === null) {
      return null;
    }

    return {
      email: account.email,
      id: account.id,
      institutionId,
      name: account.name,
      own,
      role: actor.role,
    } satisfies Applicant;
  });

const applicantContext = (actor: Actor, reason: VerificationDatabaseReason) =>
  Effect.gen(function* applicantContextEffect() {
    const accounts = yield* AuthorityAccountWorkflow;
    const companies = yield* AuthorityCompanyWorkflow;

    return yield* buildApplicantContext(actor, accounts, companies, reason);
  });

const toDeskHost = (host: AuthorityCompanyHost, actorId: string) =>
  ({
    address: host.address,
    own: host.employerUserId === actorId,
    registeredName: host.registeredName,
    represented: host.employerUserId !== null,
    slug: host.slug,
  }) satisfies AuthorityDeskHost;

export const authorityDesk = (actor: Actor, search?: string) =>
  Effect.gen(function* authorityDeskWorkflow() {
    const reason = "could_not_read_the_requests";
    const context = yield* applicantContext(actor, reason);

    if (context === null) {
      return null;
    }

    const companies = yield* AuthorityCompanyWorkflow;
    const query = (search ?? "").trim().slice(0, 255);
    const ownCompany = context.own;

    if (
      context.role === "company_representative" &&
      ownCompany !== null &&
      ownCompany.status !== "draft"
    ) {
      if (ownCompany.status !== "verified") {
        return [];
      }

      const host = yield* ownerCall(
        reason,
        companies.findVerifiedHostById({
          companyId: ownCompany.id,
          institutionId: context.institutionId,
        })
      );

      return host === null ? [] : [toDeskHost(host, context.id)];
    }

    if (query.length < 2) {
      return [];
    }

    const hosts = yield* ownerCall(
      reason,
      companies.searchVerifiedHosts({
        institutionId: context.institutionId,
        query,
        unrepresentedOnly: context.role === "student",
      })
    );

    return hosts.map((host) => toDeskHost(host, context.id));
  });

const noticeFor = (
  recipient: AuthorityAccountContact,
  row: { companyName: string; id: bigint; reference: string },
  title: string,
  detail = ""
) => {
  const body = [
    `${row.companyName}: ${title}.`,
    `Reference ${row.reference}.`,
    detail.trim(),
  ]
    .filter(Boolean)
    .join(" ");

  return {
    body,
    dedupeKey: `verification-notice-${String(row.id)}-${title.slice(0, 80)}-${recipient.id}`,
    recipient: {
      email: recipient.email,
      id: recipient.id,
      role: recipient.role,
    },
    relatedId: row.reference,
    relatedType: "verification_request",
    title,
  } satisfies VerificationNoticeEvent;
};

export const issueAuthorityEmail = (input: {
  actor: Actor;
  address: string;
  now: Date;
}) =>
  Effect.gen(function* issueAuthorityEmailWorkflow() {
    const empty = emptyResult<string | null>(null);
    const email = input.address.trim().toLowerCase();

    if (
      input.actor.role !== "company_representative" ||
      email.length > 254 ||
      !emailPattern.test(email)
    ) {
      return empty;
    }

    const reason = "could_not_complete_the_action";
    const context = yield* applicantContext(input.actor, reason);

    if (
      context === null ||
      context.own === null ||
      context.own.status !== "verified" ||
      email === context.email.trim().toLowerCase()
    ) {
      return empty;
    }

    const accounts = yield* AuthorityAccountWorkflow;

    const taken = yield* ownerCall(
      reason,
      accounts.isEmailTaken({
        email,
        excludeUserId: context.id,
      })
    );

    if (taken) {
      return empty;
    }

    const proof = randomUUID();
    const { now } = input;

    const issued = yield* ownerCall(
      reason,
      accounts.issueAuthorityEmailProof({
        expiresAt: offsetDate(now, 900_000),
        identifier: emailKey(context.id),
        now,
        recentSince: offsetDate(now, -60_000),
        userId: context.id,
        value: digest(email, proof),
      })
    );

    if (!issued) {
      return empty;
    }

    const expiresAt = offsetDate(now, 900_000).toISOString();

    const auditEvents: AuditInput[] = [
      {
        action: "verification.authority.issue_email_code",
        actorId: context.id,
        actorRole: input.actor.role,
        metadata: { email, expiresAt },
        outcome: "done",
        previousValues: {},
        reason: null,
        targetId: context.own.id,
        targetType: "company",
      },
    ];

    const emailEvents: VerificationEmailEvent[] = [
      {
        idempotencyKey: `authority-email:${context.id}:${proof}`,
        subject: "Verify your Catalyst account email",
        subjectType: "authority_email_verification",
        text: `Enter this code in your company change request within 15 minutes: ${proof}`,
        to: email,
        userId: context.id,
      },
    ];

    return {
      auditEvents,
      emailEvents,
      noticeEvents: [],
      value: proof,
    } satisfies WorkflowResult<string | null>;
  });

const allowedChangeRequest = (
  actor: Actor,
  context: Applicant,
  input: { field: AuthorityField; reason: string; value: string },
  previous: string | null
) => {
  if (input.reason.length === 0 || input.value.length === 0) {
    return false;
  }

  if (actor.role === "student") {
    const supported =
      input.field === "address" || input.field === "registeredName";

    return previous === null && supported;
  }

  if (actor.role !== "company_representative" || previous !== context.id) {
    return false;
  }

  if (input.field === "email") {
    return (
      emailPattern.test(input.value) &&
      input.value.toLowerCase() !== context.email.trim().toLowerCase()
    );
  }

  return changeFields.has(input.field);
};

const allowedAuthorityRequest = (input: {
  readonly actor: Actor;
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly context: Applicant;
  readonly previous: string | null;
  readonly reason: string;
}) =>
  Effect.gen(function* allowedAuthorityRequestEffect() {
    const { actor, companies, context, previous, reason } = input;

    if (actor.role !== "company_representative" || previous === context.id) {
      return false;
    }

    if (previous !== null && reason.length === 0) {
      return false;
    }

    if (context.own !== null && context.own.status !== "draft") {
      return false;
    }

    const authorized = yield* ownerCall(
      "could_not_complete_the_action",
      companies.findActiveAuthorizedRepresentativeForUser({
        userId: context.id,
      })
    );

    if (authorized) {
      return false;
    }

    const applicantId = BigInt(context.id);

    const blocked = yield* dbCall(
      "could_not_complete_the_action",
      async (db) =>
        await db.orm.public.RegistrationDesk.select("blocked")
          .where({ applicantId })
          .first()
    );

    if (blocked?.blocked === true) {
      return false;
    }

    const pending = yield* dbCall(
      "could_not_complete_the_action",
      async (db) =>
        await db.orm.public.VerificationRequest.select("id")
          .where((x) =>
            and(
              x.applicantId.eq(applicantId),
              x.completedAt.isNull(),
              x.kind.in(["claim", "registration", "replacement"])
            )
          )
          .first()
    );

    return pending === null;
  });

const allowedRequest = (input: {
  readonly actor: Actor;
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly context: Applicant;
  readonly field: AuthorityField;
  readonly previous: string | null;
  readonly reason: string;
  readonly value: string;
}) =>
  input.field === "authority"
    ? allowedAuthorityRequest({
        actor: input.actor,
        companies: input.companies,
        context: input.context,
        previous: input.previous,
        reason: input.reason,
      })
    : Effect.succeed(
        allowedChangeRequest(
          input.actor,
          input.context,
          {
            field: input.field,
            reason: input.reason,
            value: input.value,
          },
          input.previous
        )
      );

const currentValueFor = (input: {
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly context: Applicant;
  readonly field: AuthorityField;
  readonly host: AuthorityCompanyHost;
}) =>
  Effect.gen(function* currentValueForEffect() {
    const { companies, context, field, host } = input;

    if (field === "address") {
      return host.address;
    }

    if (field === "registeredName") {
      return host.registeredName;
    }

    if (field === "email") {
      return context.email;
    }

    const representative = yield* ownerCall(
      "could_not_complete_the_action",
      companies.findAuthorityRepresentative({
        companyId: host.id,
        userId: context.id,
      })
    );

    if (field === "fullName") {
      return representative?.fullName ?? "";
    }

    return field === "jobTitle" ? (representative?.jobTitle ?? "") : "";
  });

const kindFor = (field: AuthorityField, previous: string | null) => {
  if (field !== "authority") {
    return "change";
  }

  return previous === null ? "claim" : "replacement";
};

const locationOfAddress = (address: string) => {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  return {
    city: parts.at(-1) ?? "",
    province: parts.length >= 2 ? (parts.at(-2) ?? "") : "",
  };
};

const queueDetailsForCompany = async (
  db: DatabaseClient,
  host: AuthorityCompanyHost
) => {
  const version = await db.orm.public.RegistrationVersion.select("payload")
    .where({ companyId: BigInt(host.id) })
    .orderBy((x) => x.revision.desc())
    .first();

  let organizationType = "Not provided";
  let city = "";
  let province = "";

  if (version !== null) {
    const decoded = Schema.decodeOption(payloadRecordSchema)(version.payload);

    if (Option.isSome(decoded)) {
      const type = decoded.value["organizationType"]?.trim();
      organizationType =
        type !== undefined && type.length > 0 ? type : "Not provided";
      city = decoded.value["city"]?.trim() ?? "";
      province = decoded.value["province"]?.trim() ?? "";
    }
  }

  const derived = locationOfAddress(host.address);

  return {
    city: city.length > 0 ? city : derived.city,
    organizationType,
    province: province.length > 0 ? province : derived.province,
  };
};

const submitActionFor = (kind: string) => {
  if (kind === "claim") {
    return "verification.claim.submit";
  }

  if (kind === "replacement") {
    return "verification.replacement.submit";
  }

  return "verification.change.submit";
};

const authoritySubmitAudit = (input: {
  readonly actor: Actor;
  readonly actorId: string;
  readonly companyId: string;
  readonly field: AuthorityField;
  readonly from: string;
  readonly kind: string;
  readonly previous: string | null;
  readonly reason: string;
  readonly reference: string;
  readonly value: string;
}) =>
  ({
    action: submitActionFor(input.kind),
    actorId: input.actorId,
    actorRole: input.actor.role,
    metadata: {
      companyId: input.companyId,
      field: input.field,
      kind: input.kind,
      reason: input.reason,
      reference: input.reference,
      status: "submitted",
      value: input.field === "authority" ? null : input.value,
    },
    outcome: "done",
    previousValues: {
      employerUserId: input.previous,
      field: input.field,
      value: input.from.length > 0 ? input.from : null,
    },
    reason: input.reason.length > 0 ? input.reason : null,
    targetId: input.companyId,
    targetType: "company",
  }) satisfies AuditInput;

const prepareAuthorityRequest = (input: {
  readonly actor: Actor;
  readonly now: Date;
  readonly request: AuthorityRequestInput;
  readonly values: {
    readonly evidence: string;
    readonly proof: string;
    readonly reason: string;
    readonly value: string;
  };
}) =>
  Effect.gen(function* prepareAuthorityRequestEffect() {
    const reason = "could_not_complete_the_action";
    const { actor, request, values } = input;
    const context = yield* applicantContext(actor, reason);

    if (context === null) {
      return null;
    }

    const companies = yield* AuthorityCompanyWorkflow;
    const accounts = yield* AuthorityAccountWorkflow;

    const host = yield* ownerCall(
      reason,
      companies.lockVerifiedHostBySlug({
        institutionId: context.institutionId,
        slug: request.company,
      })
    );

    if (host === null) {
      return null;
    }

    const previous = host.employerUserId;

    const allowed = yield* allowedRequest({
      actor,
      companies,
      context,
      field: request.field,
      previous,
      reason: values.reason,
      value: values.value,
    });

    if (!allowed) {
      return null;
    }

    if (request.field === "email") {
      const consumed = yield* ownerCall(
        reason,
        accounts.consumeAuthorityEmailProof({
          identifier: emailKey(context.id),
          now: input.now,
          value: digest(values.value, values.proof),
        })
      );

      if (!consumed) {
        return null;
      }
    }

    const kind: "claim" | "replacement" | "change" = kindFor(
      request.field,
      previous
    );

    const reference = randomUUID();

    const from =
      request.field === "authority"
        ? ""
        : yield* currentValueFor({
            companies,
            context,
            field: request.field,
            host,
          });

    return {
      accounts,
      actor,
      context,
      from,
      host,
      kind,
      previous,
      reference,
      request,
      values,
    };
  });

const requestNoticeEvents = (input: {
  readonly accounts: AuthorityAccountWorkflowContract;
  readonly kind: string;
  readonly previous: string | null;
  readonly row: { companyName: string; id: bigint; reference: string };
}) =>
  Effect.gen(function* requestNoticeEventsEffect() {
    if (input.kind !== "replacement" || input.previous === null) {
      return [];
    }

    const contact = yield* ownerCall(
      "could_not_complete_the_action",
      input.accounts.findAccountContact({ userId: input.previous })
    );

    if (contact === null) {
      return [];
    }

    return [
      noticeFor(
        contact,
        input.row,
        "Replacement requested. You retain access until approval"
      ),
    ];
  });

const createAuthorityRequest = (input: {
  readonly actor: Actor;
  readonly now: Date;
  readonly request: AuthorityRequestInput;
  readonly values: {
    readonly evidence: string;
    readonly proof: string;
    readonly reason: string;
    readonly value: string;
  };
}) =>
  Effect.gen(function* createAuthorityRequestEffect() {
    const empty = emptyResult<string | null>(null);
    const prepared = yield* prepareAuthorityRequest(input);

    if (prepared === null) {
      return empty;
    }

    const reason = "could_not_complete_the_action";

    const queueDetails = yield* dbCall(
      reason,
      async (db) => await queueDetailsForCompany(db, prepared.host)
    );

    const row = yield* dbCall(reason, async (db) => {
      const created = await db.orm.public.VerificationRequest.select(
        "companyName",
        "id",
        "reference"
      ).create({
        applicantId: BigInt(prepared.context.id),
        city: queueDetails.city,
        companyName: prepared.host.registeredName,
        duplicates: [],
        events: (e) =>
          e.create({
            action: "submit",
            actorId: BigInt(prepared.context.id),
            newValues: {
              field: prepared.request.field,
              kind: prepared.kind,
              status: "submitted",
            },
            previousValues: {
              employerUserId: prepared.previous,
              value: prepared.from.length > 0 ? prepared.from : null,
            },
            reference: prepared.reference,
          }),
        industry: prepared.host.industry,
        institutionId: BigInt(prepared.context.institutionId),
        kind: prepared.kind,
        missing: [],
        organizationType: queueDetails.organizationType,
        province: queueDetails.province,
        reference: prepared.reference,
      });

      await db.orm.public.RegistrationVersion.create({
        companyId: BigInt(prepared.host.id),
        payload: JSON.stringify({
          ...prepared.request,
          applicant: prepared.context.name,
          evidence: prepared.values.evidence,
          field: prepared.request.field,
          from: prepared.from,
          previous: prepared.previous ?? "",
          reason: prepared.values.reason,
          value: prepared.values.value,
          version: prepared.host.recordVersion,
        }),
        reference: prepared.reference,
        revision: 1,
      });

      return created;
    });

    const noticeEvents = yield* requestNoticeEvents({
      accounts: prepared.accounts,
      kind: prepared.kind,
      previous: prepared.previous,
      row,
    });

    const auditEvents: AuditInput[] = [
      authoritySubmitAudit({
        actor: prepared.actor,
        actorId: prepared.context.id,
        companyId: prepared.host.id,
        field: prepared.request.field,
        from: prepared.from,
        kind: prepared.kind,
        previous: prepared.previous,
        reason: prepared.values.reason,
        reference: prepared.reference,
        value: prepared.values.value,
      }),
    ];

    return {
      auditEvents,
      noticeEvents,
      value: prepared.reference,
    } satisfies WorkflowResult<string | null>;
  });

export const requestAuthority = (input: {
  actor: Actor;
  input: AuthorityRequestInput;
  now: Date;
}) =>
  Effect.gen(function* requestAuthorityWorkflow() {
    const empty = emptyResult<string | null>(null);
    const raw = input.input;
    const reason = raw.reason.trim();
    const rawValue = raw.value.trim();
    const value = raw.field === "email" ? rawValue.toLowerCase() : rawValue;

    if (
      raw.evidence.length > 1_600_000 ||
      reason.length > 1000 ||
      value.length > authorityValueLimitFor(raw.field) ||
      (raw.field !== "authority" && value.length === 0)
    ) {
      return empty;
    }

    const evidence = yield* jpegRendition(raw.evidence);

    if (evidence.length === 0) {
      return empty;
    }

    return yield* createAuthorityRequest({
      actor: input.actor,
      now: input.now,
      request: raw,
      values: {
        evidence,
        proof: raw.proof ?? "",
        reason,
        value,
      },
    });
  });

const ownedRow = (input: {
  readonly actorId: string;
  readonly institutionId: string;
  readonly now: Date;
  readonly reference: string;
}) =>
  dbCall("could_not_read_the_request", async (db) => {
    const row = await db.orm.public.VerificationRequest.where((x) =>
      and(
        x.completedAt.isNull(),
        x.institutionId.eq(BigInt(input.institutionId)),
        x.kind.in(["claim", "replacement", "change"]),
        x.ownerId.eq(BigInt(input.actorId)),
        x.reference.eq(input.reference)
      )
    ).first();

    if (
      row === null ||
      row.status === "revision" ||
      row.ownerId === null ||
      row.activityAt === null
    ) {
      return null;
    }

    if (input.now.getTime() - row.activityAt.getTime() >= 5 * day) {
      return null;
    }

    return row;
  });

interface AuthoritySnapshot {
  readonly applicant: string;
  readonly company: string;
  readonly evidence: string;
  readonly field: AuthorityField;
  readonly from?: string | undefined;
  readonly previous: string;
  readonly reason: string;
  readonly value: string;
  readonly version: number;
}

interface AuthorityRequestRow {
  readonly applicantId: bigint;
  readonly companyName: string;
  readonly id: bigint;
  readonly institutionId: bigint;
  readonly kind: string;
  readonly ownerId: bigint | null;
  readonly reference: string;
  readonly status: string;
  readonly version: number;
}

interface ReviewContext {
  readonly companyId: bigint;
  readonly input: AuthoritySnapshot;
  readonly row: AuthorityRequestRow;
}

const reviewContextFor = (input: {
  readonly actor: Actor;
  readonly now: Date;
  readonly reference: string;
}) =>
  Effect.gen(function* reviewContextForEffect() {
    if (input.actor.role !== "auditor") {
      return null;
    }

    const accounts = yield* AuthorityAccountWorkflow;

    const user = yield* ownerCall(
      "could_not_read_the_request",
      accounts.findActiveAuthorityAccount({
        role: input.actor.role,
        userId: input.actor.userId,
      })
    );

    if (user === null || user.institutionId === null) {
      return null;
    }

    const row = yield* ownedRow({
      actorId: user.id,
      institutionId: user.institutionId,
      now: input.now,
      reference: input.reference,
    });

    if (row === null) {
      return null;
    }

    const version = yield* dbCall(
      "could_not_read_the_request",
      async (db) =>
        await db.orm.public.RegistrationVersion.where({
          reference: input.reference,
          revision: 1,
        }).first()
    );

    if (version === null) {
      return null;
    }

    const parsed = Schema.decodeOption(snapshotSchema)(version.payload);

    if (Option.isNone(parsed)) {
      return null;
    }

    return {
      companyId: version.companyId,
      input: parsed.value,
      row: {
        applicantId: row.applicantId,
        companyName: row.companyName,
        id: row.id,
        institutionId: row.institutionId,
        kind: row.kind,
        ownerId: row.ownerId,
        reference: row.reference,
        status: row.status,
        version: row.version,
      },
    } satisfies ReviewContext;
  });

export const authorityReview = (input: {
  actor: Actor;
  now: Date;
  reference: string;
}) =>
  Effect.gen(function* authorityReviewWorkflow() {
    const context = yield* reviewContextFor(input);

    if (context === null) {
      return null;
    }

    const { input: review, row } = context;

    return {
      applicant: review.applicant,
      company: row.companyName,
      evidence: review.evidence,
      field: review.field,
      from: review.from ?? "",
      kind: row.kind,
      reason: review.reason,
      value: review.field === "authority" ? "" : review.value,
    } satisfies AuthorityReviewView;
  });

const successorEligible = (input: {
  readonly applicantIdText: string;
  readonly host: AuthorityCompanyHost;
  readonly institutionId: bigint;
  readonly user: AuthorityAccountIdentity;
}) => {
  const { applicantIdText, host, institutionId, user } = input;

  if (user.role !== "company_representative") {
    return false;
  }

  if (
    user.institutionId !== null &&
    user.institutionId !== String(institutionId)
  ) {
    return false;
  }

  return host.employerUserId !== applicantIdText;
};

const successorConflict = (input: {
  readonly applicantId: bigint;
  readonly applicantIdText: string;
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly companyId: string;
}) =>
  Effect.gen(function* successorConflictEffect() {
    const reason = "could_not_complete_the_action";

    const pendingRegistration = yield* dbCall(
      reason,
      async (db) =>
        await db.orm.public.VerificationRequest.select("id")
          .where((x) =>
            and(
              x.applicantId.eq(input.applicantId),
              x.completedAt.isNull(),
              x.kind.eq("registration")
            )
          )
          .first()
    );

    if (pendingRegistration !== null) {
      return true;
    }

    const otherCompany = yield* ownerCall(
      reason,
      input.companies.hasOtherEmployerCompany({
        companyIdExcluding: input.companyId,
        userId: input.applicantIdText,
      })
    );

    if (otherCompany) {
      return true;
    }

    return yield* ownerCall(
      reason,
      input.companies.hasAuthorizedRepresentativeElsewhere({
        companyIdExcluding: input.companyId,
        userId: input.applicantIdText,
      })
    );
  });

const applySuccessor = (input: {
  readonly context: ReviewContext;
  readonly host: AuthorityCompanyHost;
  readonly now: Date;
  readonly user: AuthorityAccountIdentity;
}) =>
  Effect.gen(function* applySuccessorEffect() {
    const { context, host, now, user } = input;
    const reason = "could_not_complete_the_action";
    const { applicantId } = context.row;
    const applicantIdText = String(applicantId);
    const companyId = String(context.companyId);
    const previous = host.employerUserId;

    if (
      !successorEligible({
        applicantIdText,
        host,
        institutionId: context.row.institutionId,
        user,
      })
    ) {
      return false;
    }

    const companies = yield* AuthorityCompanyWorkflow;
    const accounts = yield* AuthorityAccountWorkflow;

    const conflict = yield* successorConflict({
      applicantId,
      applicantIdText,
      companies,
      companyId,
    });

    if (conflict) {
      return false;
    }

    const replaced = yield* ownerCall(
      reason,
      companies.replaceCompanyRepresentative({
        applicantEmail: user.email,
        applicantId: applicantIdText,
        applicantName: user.name,
        companyId,
        now,
        previousUserId: previous,
      })
    );

    if (!replaced) {
      return false;
    }

    if (previous !== null) {
      yield* ownerCall(
        reason,
        accounts.revokeAccountSessions({ userId: previous })
      );
    }

    return yield* ownerCall(
      reason,
      companies.assignCompanyEmployer({
        companyId,
        userId: applicantIdText,
      })
    );
  });

const changeAllowed = (input: {
  readonly applicantIdText: string;
  readonly field: AuthorityField;
  readonly host: AuthorityCompanyHost;
  readonly institutionId: bigint;
  readonly user: AuthorityAccountIdentity;
}) => {
  const { applicantIdText, field, host, institutionId, user } = input;

  if (field === "address" || field === "registeredName") {
    if (host.employerUserId === null) {
      return (
        user.role === "student" && user.institutionId === String(institutionId)
      );
    }

    return (
      user.role === "company_representative" &&
      host.employerUserId === applicantIdText
    );
  }

  if (host.employerUserId === null || user.role !== "company_representative") {
    return false;
  }

  return host.employerUserId === applicantIdText;
};

const applyEmailChange = (input: {
  readonly accounts: AuthorityAccountWorkflowContract;
  readonly applicantIdText: string;
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly companyId: string;
  readonly value: string;
}) =>
  Effect.gen(function* applyEmailChangeEffect() {
    const reason = "could_not_complete_the_action";

    if (!emailPattern.test(input.value)) {
      return false;
    }

    const taken = yield* ownerCall(
      reason,
      input.accounts.isEmailTaken({
        email: input.value,
        excludeUserId: input.applicantIdText,
      })
    );

    if (taken) {
      return false;
    }

    yield* ownerCall(
      reason,
      input.accounts.updateAccountEmail({
        email: input.value,
        userId: input.applicantIdText,
      })
    );
    yield* ownerCall(
      reason,
      input.companies.changeRepresentativeEmail({
        companyId: input.companyId,
        email: input.value,
        userId: input.applicantIdText,
      })
    );
    yield* ownerCall(
      reason,
      input.accounts.revokeAccountSessions({ userId: input.applicantIdText })
    );

    return true;
  });

const applyFullNameChange = (input: {
  readonly accounts: AuthorityAccountWorkflowContract;
  readonly applicantIdText: string;
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly companyId: string;
  readonly value: string;
}) =>
  Effect.gen(function* applyFullNameChangeEffect() {
    const reason = "could_not_complete_the_action";

    const updated = yield* ownerCall(
      reason,
      input.companies.changeRepresentativeFullName({
        companyId: input.companyId,
        fullName: input.value,
        userId: input.applicantIdText,
      })
    );

    if (!updated) {
      return false;
    }

    yield* ownerCall(
      reason,
      input.accounts.updateAccountName({
        name: input.value,
        userId: input.applicantIdText,
      })
    );

    return true;
  });

const applyJobTitleChange = (input: {
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly applicantIdText: string;
  readonly companyId: string;
  readonly value: string;
}) =>
  ownerCall(
    "could_not_complete_the_action",
    input.companies.changeRepresentativeJobTitle({
      companyId: input.companyId,
      jobTitle: input.value,
      userId: input.applicantIdText,
    })
  );

const applyFieldMutation = (input: {
  readonly accounts: AuthorityAccountWorkflowContract;
  readonly applicantIdText: string;
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly companyId: string;
  readonly field: AuthorityField;
  readonly value: string;
}) =>
  Effect.gen(function* applyFieldMutationEffect() {
    if (input.field === "email") {
      return yield* applyEmailChange(input);
    }

    if (input.field === "fullName") {
      return yield* applyFullNameChange(input);
    }

    if (input.field === "jobTitle") {
      return yield* applyJobTitleChange(input);
    }

    return input.field === "address" || input.field === "registeredName";
  });

const completeChangedCompanyField = (input: {
  readonly companies: AuthorityCompanyWorkflowContract;
  readonly companyId: string;
  readonly field: AuthorityField;
  readonly value: string;
}) =>
  Effect.gen(function* completeChangedCompanyFieldEffect() {
    const reason = "could_not_complete_the_action";

    if (input.field === "address") {
      return yield* ownerCall(
        reason,
        input.companies.completeCompanyAuthorityChange({
          address: input.value,
          companyId: input.companyId,
        })
      );
    }

    if (input.field === "registeredName") {
      return yield* ownerCall(
        reason,
        input.companies.completeCompanyAuthorityChange({
          companyId: input.companyId,
          registeredName: input.value,
        })
      );
    }

    return yield* ownerCall(
      reason,
      input.companies.completeCompanyAuthorityChange({
        companyId: input.companyId,
      })
    );
  });

const applyChange = (input: {
  readonly context: ReviewContext;
  readonly host: AuthorityCompanyHost;
  readonly user: AuthorityAccountIdentity;
}) =>
  Effect.gen(function* applyChangeEffect() {
    const { context, host, user } = input;
    const applicantIdText = String(context.row.applicantId);
    const companyId = String(context.companyId);
    const { field } = context.input;
    const companies = yield* AuthorityCompanyWorkflow;
    const accounts = yield* AuthorityAccountWorkflow;

    const allowed = changeAllowed({
      applicantIdText,
      field,
      host,
      institutionId: context.row.institutionId,
      user,
    });

    if (!allowed) {
      return false;
    }

    const mutated = yield* applyFieldMutation({
      accounts,
      applicantIdText,
      companies,
      companyId,
      field,
      value: context.input.value,
    });

    if (!mutated) {
      return false;
    }

    return yield* completeChangedCompanyField({
      companies,
      companyId,
      field,
      value: context.input.value,
    });
  });

const applyApproval = (input: {
  readonly context: ReviewContext;
  readonly now: Date;
}) =>
  Effect.gen(function* applyApprovalEffect() {
    const { context, now } = input;
    const reason = "could_not_complete_the_action";
    const companies = yield* AuthorityCompanyWorkflow;
    const accounts = yield* AuthorityAccountWorkflow;
    const { row } = context;

    const host = yield* ownerCall(
      reason,
      companies.lockVerifiedHostById({
        companyId: String(context.companyId),
        institutionId: String(row.institutionId),
      })
    );

    if (
      host === null ||
      host.recordVersion !== context.input.version ||
      (host.employerUserId ?? "") !== context.input.previous
    ) {
      return false;
    }

    const user = yield* ownerCall(
      reason,
      accounts.lockActiveAuthorityAccount({
        institutionId: String(row.institutionId),
        userId: String(row.applicantId),
      })
    );

    if (user === null) {
      return false;
    }

    if (context.input.field === "authority") {
      return yield* applySuccessor({
        context,
        host,
        now,
        user,
      });
    }

    return yield* applyChange({ context, host, user });
  });

const decisionTitle = (kind: string, status: string) => {
  if (kind === "claim") {
    return `Company claim ${status}`;
  }

  if (kind === "replacement") {
    return `Replacement ${status}`;
  }

  return `Protected change ${status}`;
};

const decisionValid = (
  action: string,
  category: string | undefined,
  reason: string
) => {
  if (
    reason.length === 0 ||
    reason.length > 1000 ||
    !(action === "approve" || action === "reject")
  ) {
    return false;
  }

  return action !== "reject" || isVerificationRejectionCategory(category);
};

const decisionDetail = (
  action: string,
  category: string | undefined,
  reason: string
) => (action === "reject" ? `Category: ${category ?? ""}. ${reason}` : reason);

const decisionToValue = (
  action: string,
  field: AuthorityField,
  applicantId: bigint,
  value: string
) => {
  if (action !== "approve") {
    return null;
  }

  return field === "authority" ? String(applicantId) : value;
};

const decisionAudit = (input: {
  readonly action: string;
  readonly actor: Actor;
  readonly actorId: bigint;
  readonly category: string | undefined;
  readonly context: ReviewContext;
  readonly detail: string;
  readonly reason: string;
  readonly status: string;
}) =>
  ({
    action: `verification.authority.${input.action}`,
    actorId: String(input.actorId),
    actorRole: input.actor.role,
    metadata: {
      category: input.action === "reject" ? (input.category ?? null) : null,
      companyId: String(input.context.companyId),
      decision: input.action,
      field: input.context.input.field,
      from:
        input.context.input.field === "authority"
          ? input.context.input.previous
          : (input.context.input.from ?? ""),
      kind: input.context.row.kind,
      ownerId: ownerText(input.context.row.ownerId),
      reason: input.reason,
      reference: input.context.row.reference,
      status: input.status,
      to: decisionToValue(
        input.action,
        input.context.input.field,
        input.context.row.applicantId,
        input.context.input.value
      ),
    },
    outcome: "done",
    previousValues: {
      employerUserId:
        input.context.input.previous.length > 0
          ? input.context.input.previous
          : null,
      field: input.context.input.field,
      from:
        input.context.input.field === "authority"
          ? input.context.input.previous
          : (input.context.input.from ?? ""),
      ownerId: ownerText(input.context.row.ownerId),
      status: input.context.row.status,
    },
    reason: input.detail,
    targetId: String(input.context.companyId),
    targetType: "company",
  }) satisfies AuditInput;

const decisionNoticeEvents = (input: {
  readonly accounts: AuthorityAccountWorkflowContract;
  readonly context: ReviewContext;
  readonly detail: string;
  readonly title: string;
}) =>
  Effect.gen(function* decisionNoticeEventsEffect() {
    const { accounts, context, detail, title } = input;
    const events: VerificationNoticeEvent[] = [];
    const reason = "could_not_complete_the_action";
    const { row } = context;

    const applicantContact = yield* ownerCall(
      reason,
      accounts.findAccountContact({ userId: String(row.applicantId) })
    );

    if (applicantContact !== null) {
      events.push(noticeFor(applicantContact, row, title, detail));
    }

    if (row.kind !== "replacement" || context.input.previous.length === 0) {
      return events;
    }

    const outgoingId = context.input.previous;

    if (outgoingId === String(row.applicantId)) {
      return events;
    }

    const outgoingContact = yield* ownerCall(
      reason,
      accounts.findAccountContact({ userId: outgoingId })
    );

    if (outgoingContact !== null) {
      events.push(noticeFor(outgoingContact, row, title, detail));
    }

    return events;
  });

const recordAuthorityDecisionEvent = (input: {
  readonly action: string;
  readonly actorId: bigint;
  readonly category: string | undefined;
  readonly context: ReviewContext;
  readonly detail: string;
  readonly status: string;
}) =>
  dbCall("could_not_complete_the_action", async (db) => {
    const { context } = input;

    await db.orm.public.VerificationEvent.create({
      action: input.action,
      actorId: input.actorId,
      newValues: {
        category: input.action === "reject" ? (input.category ?? null) : null,
        field: context.input.field,
        ownerId: ownerText(context.row.ownerId),
        status: input.status,
        to: decisionToValue(
          input.action,
          context.input.field,
          context.row.applicantId,
          context.input.value
        ),
      },
      ownerId: context.row.ownerId,
      previousOwner: context.row.ownerId,
      previousValues: {
        field: context.input.field,
        from:
          context.input.field === "authority"
            ? context.input.previous
            : (context.input.from ?? ""),
        ownerId: ownerText(context.row.ownerId),
        status: context.row.status,
      },
      reason: input.detail,
      reference: context.row.reference,
      text: input.detail,
    });

    return true;
  });

const blockFraudulentApplicant = (input: {
  readonly action: string;
  readonly applicantId: bigint;
  readonly category: string | undefined;
}) => {
  if (
    input.action !== "reject" ||
    !rejectionRequiresClearance(input.category)
  ) {
    return Effect.succeed(false);
  }

  return dbCall("could_not_complete_the_action", async (db) => {
    await db.orm.public.RegistrationDesk.upsert({
      create: { applicantId: input.applicantId, blocked: true },
      update: { blocked: true },
      conflictOn: ["applicantId"],
    });

    return true;
  });
};

export const decideAuthority = (input: {
  action: "approve" | "reject";
  actor: Actor;
  category?: string | undefined;
  now: Date;
  reason: string;
  reference: string;
}) =>
  Effect.gen(function* decideAuthorityWorkflow() {
    const empty = emptyResult(false);
    const reason = input.reason.trim();

    if (!decisionValid(input.action, input.category, reason)) {
      return empty;
    }

    yield* dbCall("could_not_complete_the_action", async (db) => {
      await db.orm.public.VerificationRequest.where({
        reference: input.reference,
      })
        .forUpdate()
        .first();

      return true;
    });

    const context = yield* reviewContextFor({
      actor: input.actor,
      now: input.now,
      reference: input.reference,
    });

    if (context === null) {
      return empty;
    }

    if (input.action === "approve") {
      const applied = yield* applyApproval({
        context,
        now: input.now,
      });

      if (!applied) {
        return empty;
      }
    }

    const status = input.action === "approve" ? "approved" : "rejected";

    const updated = yield* dbCall(
      "could_not_complete_the_action",
      async (db) =>
        await db.orm.public.VerificationRequest.where({
          completedAt: null,
          id: context.row.id,
          version: context.row.version,
        }).updateAndCount((x, { fns }) => ({
          completedAt: input.now,
          status,
          version: fns.raw`${x.version} + 1`.returns("pg/int4@1"),
        }))
    );

    if (updated === 0) {
      return empty;
    }

    yield* blockFraudulentApplicant({
      action: input.action,
      applicantId: context.row.applicantId,
      category: input.category,
    });

    const actorId = BigInt(input.actor.userId);
    const detail = decisionDetail(input.action, input.category, reason);

    yield* recordAuthorityDecisionEvent({
      action: input.action,
      actorId,
      category: input.category,
      context,
      detail,
      status,
    });

    const accounts = yield* AuthorityAccountWorkflow;
    const title = decisionTitle(context.row.kind, status);

    const noticeEvents = yield* decisionNoticeEvents({
      accounts,
      context,
      detail,
      title,
    });

    const auditEvents: AuditInput[] = [
      decisionAudit({
        action: input.action,
        actor: input.actor,
        actorId,
        category: input.category,
        context,
        detail,
        reason,
        status,
      }),
    ];

    return {
      auditEvents,
      noticeEvents,
      value: true,
    } satisfies WorkflowResult<boolean>;
  });
