import { and } from "@catalyst-v2/db";
import type { PolicyType } from "@catalyst-v2/db/enums";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { identityDatabaseError } from "@core/modules/identity/application/identity-errors";
import type { IdentityDatabaseReason } from "@core/modules/identity/application/identity-errors";
import type {
  TermsAcceptanceInput,
  TermsRepositoryContract,
} from "@core/modules/identity/application/ports/terms-repository";
import {
  compareTerms,
  pendingTermsPolicy,
} from "@core/modules/identity/domain/terms-policy";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import type { Schema } from "effect";
import { Effect, Result } from "effect";

import { policyRowSchema } from "./identity-row-schemas";

type TermsClient = Pick<DatabaseClient, "orm">;

type AcceptClient = Pick<DatabaseClient, "orm">;

const policySelect = [
  "contentUrl",
  "createdAt",
  "effectiveAt",
  "id",
  "inlineBody",
  "version",
] as const;

type PolicyRow = Schema.Schema.Type<typeof policyRowSchema>;

interface PublishedPolicy {
  readonly body: string;
  readonly effectiveAt: Date;
  readonly id: bigint;
  readonly publishedAt: Date;
  readonly version: string;
}

const decode = <A>(
  reason: IdentityDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => identityDatabaseError(reason, cause));

const dbResultCall = <A>(
  reason: IdentityDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => identityDatabaseError(reason, cause),
      try: run,
    });

    return yield* decode(reason, result);
  });

const toPublished = (rowInput: PolicyRow) =>
  Result.map(
    decodeRowResult(policyRowSchema, rowInput),
    (row) =>
      ({
        body: row.inlineBody ?? row.contentUrl ?? "",
        effectiveAt: row.effectiveAt,
        id: row.id,
        publishedAt: row.createdAt,
        version: row.version,
      }) satisfies PublishedPolicy
  );

const toEffective = (row: PublishedPolicy | null) =>
  row === null
    ? null
    : {
        body: row.body,
        effectiveAt: row.effectiveAt,
        publishedAt: row.publishedAt,
        version: row.version,
      };

const toAccepted = (row: PublishedPolicy | null) =>
  row === null
    ? null
    : {
        effectiveAt: row.effectiveAt,
        publishedAt: row.publishedAt,
        version: row.version,
      };

const currentPolicy = async (client: TermsClient, policyType: PolicyType) => {
  const row = await client.orm.public.PolicyDocument.select(...policySelect)
    .where((x) =>
      and(
        x.archivedAt.isNull(),
        x.effectiveAt.lte(new Date()),
        x.isCurrent.eq(true),
        x.policyType.eq(policyType)
      )
    )
    .orderBy([
      (x) => x.effectiveAt.desc(),
      (x) => x.createdAt.desc(),
      (x) => x.version.desc(),
    ])
    .first();

  if (row === null) {
    return Result.succeed(null);
  }

  return decodeRowResult(policyRowSchema, row);
};

const currentPolicies = async (client: TermsClient) => {
  const [termsRow, privacyRow] = await Promise.all([
    currentPolicy(client, "terms_and_conditions"),
    currentPolicy(client, "data_privacy_notice"),
  ]);

  if (Result.isFailure(termsRow)) {
    return Result.fail(termsRow.failure);
  }

  if (Result.isFailure(privacyRow)) {
    return Result.fail(privacyRow.failure);
  }

  return Result.all({
    privacy:
      privacyRow.success === null
        ? Result.succeed(null)
        : toPublished(privacyRow.success),
    terms:
      termsRow.success === null
        ? Result.succeed(null)
        : toPublished(termsRow.success),
  });
};

interface AcceptedPair {
  readonly privacy: PublishedPolicy;
  readonly terms: PublishedPolicy;
}

const newerPair = (current: AcceptedPair | null, candidate: AcceptedPair) => {
  if (current === null) {
    return true;
  }

  const byTerms = compareTerms(candidate.terms, current.terms);

  return (
    byTerms > 0 ||
    (byTerms === 0 && compareTerms(candidate.privacy, current.privacy) > 0)
  );
};

const acceptedPolicies = async (client: TermsClient, userId: bigint) => {
  const rows = await client.orm.public.PolicyAcceptance.include(
    "privacyPolicy",
    (p) => p.select(...policySelect)
  )
    .include("termsPolicy", (p) => p.select(...policySelect))
    .where({ userId })
    .all();

  let best: AcceptedPair | null = null;

  for (const row of rows) {
    const decoded = Result.all({
      privacyPolicy: decodeRowResult(policyRowSchema, row.privacyPolicy),
      termsPolicy: decodeRowResult(policyRowSchema, row.termsPolicy),
    });

    if (Result.isFailure(decoded)) {
      return Result.fail(decoded.failure);
    }

    const published = Result.all({
      privacyPolicy: toPublished(decoded.success.privacyPolicy),
      termsPolicy: toPublished(decoded.success.termsPolicy),
    });

    if (Result.isFailure(published)) {
      return Result.fail(published.failure);
    }

    const pair: AcceptedPair = {
      privacy: published.success.privacyPolicy,
      terms: published.success.termsPolicy,
    };

    if (newerPair(best, pair)) {
      best = pair;
    }
  }

  return Result.succeed(best ?? { privacy: null, terms: null });
};

const snapshotOf = (
  current: {
    readonly privacy: PublishedPolicy | null;
    readonly terms: PublishedPolicy | null;
  },
  accepted: {
    readonly privacy: PublishedPolicy | null;
    readonly terms: PublishedPolicy | null;
  }
) => ({
  accepted: toAccepted(accepted.terms),
  acceptedPrivacy: toAccepted(accepted.privacy),
  effective: toEffective(current.terms),
  privacy: toEffective(current.privacy),
});

const loadSnapshot = async (client: TermsClient, userId: string | null) => {
  const currentResult = await currentPolicies(client);

  if (Result.isFailure(currentResult)) {
    return Result.fail(currentResult.failure);
  }

  const userIdBigInt = userId === null ? null : toBigIntId(userId);

  if (userIdBigInt === null) {
    return Result.succeed(
      snapshotOf(currentResult.success, { privacy: null, terms: null })
    );
  }

  const accepted = await acceptedPolicies(client, userIdBigInt);

  if (Result.isFailure(accepted)) {
    return Result.fail(accepted.failure);
  }

  return Result.succeed(snapshotOf(currentResult.success, accepted.success));
};

const acceptedOutcome = (
  accepted: boolean,
  auditEvents: readonly AuditInput[] = []
) => ({ accepted, auditEvents });

const existingPair = async (
  client: AcceptClient,
  userId: bigint,
  termsPolicyId: bigint,
  privacyPolicyId: bigint
) => {
  const row = await client.orm.public.PolicyAcceptance.select("id")
    .where({
      privacyPolicyId,
      termsPolicyId,
      userId,
    })
    .first();

  return Result.succeed(row !== null);
};

const acceptTerms = async (
  client: AcceptClient,
  input: TermsAcceptanceInput
) => {
  const userIdBigInt = toBigIntId(input.userId);

  if (userIdBigInt === null) {
    return Result.succeed(acceptedOutcome(false));
  }

  const currentResult = await currentPolicies(client);

  if (Result.isFailure(currentResult)) {
    return Result.fail(currentResult.failure);
  }

  const { privacy, terms } = currentResult.success;

  if (privacy === null || terms === null) {
    return Result.succeed(acceptedOutcome(false));
  }

  const acceptedResult = await acceptedPolicies(client, userIdBigInt);

  if (Result.isFailure(acceptedResult)) {
    return Result.fail(acceptedResult.failure);
  }

  const pending = pendingTermsPolicy(
    snapshotOf(currentResult.success, acceptedResult.success)
  );

  if (pending === null || pending.version !== input.version) {
    return Result.succeed(acceptedOutcome(false));
  }

  const already = await existingPair(
    client,
    userIdBigInt,
    terms.id,
    privacy.id
  );

  if (Result.isFailure(already)) {
    return Result.fail(already.failure);
  }

  if (already.success) {
    return Result.succeed(acceptedOutcome(true));
  }

  const count = await client.orm.public.PolicyAcceptance.createAndCount(
    [
      {
        privacyPolicyId: privacy.id,
        termsPolicyId: terms.id,
        userId: userIdBigInt,
      },
    ],
    { onConflict: "skip" }
  );

  const auditEvents: AuditInput[] =
    count > 0
      ? [
          {
            action: "identity.terms.accept",
            actorId: input.userId,
            actorRole: input.actorRole,
            metadata: {
              privacyVersion: privacy.version,
              version: input.version,
            },
            outcome: "done",
            requestId: input.requestId,
            targetId: input.userId,
            targetType: "user",
          },
        ]
      : [];

  if (count > 0) {
    await client.orm.public.User.where({ id: userIdBigInt }).updateFirst({
      termsPolicyId: terms.id,
    });
  }

  return Result.succeed(acceptedOutcome(true, auditEvents));
};

const createTermsRepositoryFor = (db: DatabaseClient) =>
  ({
    accept: (input) =>
      dbResultCall(
        "could_not_record_terms_acceptance",
        async () => await acceptTerms(db, input)
      ),
    load: (userId) =>
      dbResultCall(
        "could_not_read_the_terms",
        async () => await loadSnapshot(db, userId)
      ),
  }) satisfies TermsRepositoryContract;

const runOnRepository = <A, E>(
  use: (repository: TermsRepositoryContract) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createTermsRepositoryFor(db)));

export const createPrismaTermsRepository = () => {
  const repository: TermsRepositoryContract = {
    accept: (input) => runOnRepository((repo) => repo.accept(input)),
    load: (userId) => runOnRepository((repo) => repo.load(userId)),
  };

  return repository;
};
