import type { PolicyType, Prisma } from "@catalyst-v2/db/generated";
import type { AuditInput } from "@core/modules/audit/audit.public";
import { identityDatabaseError } from "@core/modules/identity/application/identity-errors";
import type { IdentityDatabaseReason } from "@core/modules/identity/application/identity-errors";
import type {
  TermsAcceptanceInput,
  TermsRepositoryContract,
} from "@core/modules/identity/application/ports/terms-repository";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, pipe, Result } from "effect";

import {
  acceptedPolicyRowSchema,
  idRowSchema,
  policyRowSchema,
} from "./identity-row-schemas";

type TermsClient = Pick<DatabaseClient, "policyAcceptance" | "policyDocument">;

type AcceptClient = Pick<
  DatabaseClient,
  "auditLog" | "policyAcceptance" | "policyDocument" | "user"
>;

const policySelect = {
  contentUrl: true,
  createdAt: true,
  effectiveAt: true,
  id: true,
  inlineBody: true,
  version: true,
} as const;

type PolicyRow = Prisma.PolicyDocumentGetPayload<{
  select: typeof policySelect;
}>;

interface PublishedPolicy {
  readonly body: string;
  readonly effectiveAt: Date;
  readonly id: bigint;
  readonly publishedAt: Date;
  readonly version: string;
}

const orderBy = [
  { effectiveAt: "desc" },
  { createdAt: "desc" },
  { version: "desc" },
] as const;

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
  const row = await client.policyDocument.findFirst({
    orderBy: [...orderBy],
    select: policySelect,
    where: {
      archivedAt: null,
      effectiveAt: { lte: new Date() },
      isCurrent: true,
      policyType,
    },
  });

  if (row === null) {
    return Result.succeed(null);
  }

  return decodeRowResult(policyRowSchema, row);
};

const latestAccepted: (
  client: TermsClient,
  userId: bigint
) => Promise<Result.Result<PublishedPolicy | null, RowDecodeError>> = async (
  client,
  userId
) => {
  const acceptance = await client.policyAcceptance.findFirst({
    orderBy: { acceptedAt: "desc" },
    select: { termsPolicy: { select: policySelect } },
    where: { userId },
  });

  if (acceptance === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(acceptedPolicyRowSchema, acceptance);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return toPublished(decoded.success.termsPolicy);
};

const loadSnapshot = async (client: TermsClient, userId: string | null) => {
  const currentResult = await currentPolicy(client, "terms_and_conditions");

  if (Result.isFailure(currentResult)) {
    return Result.fail(currentResult.failure);
  }

  const currentRow = currentResult.success;

  const current =
    currentRow === null ? Result.succeed(null) : toPublished(currentRow);

  if (Result.isFailure(current)) {
    return Result.fail(current.failure);
  }

  const effective = current.success;

  if (effective === null || userId === null) {
    return Result.succeed({
      accepted: null,
      effective: toEffective(effective),
    });
  }

  const userIdBigInt = toBigIntId(userId);

  if (userIdBigInt === null) {
    return Result.succeed({
      accepted: null,
      effective: toEffective(effective),
    });
  }

  const accepted = await latestAccepted(client, userIdBigInt);

  return pipe(
    accepted,
    Result.map((value) => ({
      accepted: toAccepted(value),
      effective: toEffective(effective),
    }))
  );
};

const acceptedVersion = async (
  client: TermsClient,
  userId: bigint,
  version: string
) => {
  const documentRow = await client.policyDocument.findFirst({
    select: { id: true },
    where: {
      archivedAt: null,
      policyType: "terms_and_conditions",
      version,
    },
  });

  if (documentRow === null) {
    return Result.succeed(false);
  }

  const document = decodeRowResult(idRowSchema, documentRow);

  if (Result.isFailure(document)) {
    return Result.fail(document.failure);
  }

  const acceptance = await client.policyAcceptance.findFirst({
    select: { id: true },
    where: { termsPolicyId: document.success.id, userId },
  });

  return Result.succeed(acceptance !== null);
};

const acceptedOutcome = (
  accepted: boolean,
  auditEvents: readonly AuditInput[] = []
) => ({ accepted, auditEvents });

const acceptTerms = async (
  client: AcceptClient,
  input: TermsAcceptanceInput
) => {
  const userIdBigInt = toBigIntId(input.userId);

  if (userIdBigInt === null) {
    return Result.succeed(acceptedOutcome(false));
  }

  const termsResult = await currentPolicy(client, "terms_and_conditions");

  if (Result.isFailure(termsResult)) {
    return Result.fail(termsResult.failure);
  }

  const termsRow = termsResult.success;

  if (termsRow === null || termsRow.version !== input.version) {
    return Result.map(
      await acceptedVersion(client, userIdBigInt, input.version),
      (accepted) => acceptedOutcome(accepted)
    );
  }

  const acceptedResult = await acceptedVersion(
    client,
    userIdBigInt,
    input.version
  );

  if (Result.isFailure(acceptedResult)) {
    return Result.fail(acceptedResult.failure);
  }

  if (acceptedResult.success) {
    return Result.succeed(acceptedOutcome(true));
  }

  const privacyResult = await currentPolicy(client, "data_privacy_notice");

  if (Result.isFailure(privacyResult)) {
    return Result.fail(privacyResult.failure);
  }

  const privacyRow = privacyResult.success;

  if (privacyRow === null) {
    return Result.succeed(acceptedOutcome(false));
  }

  const { count } = await client.policyAcceptance.createMany({
    data: {
      privacyPolicyId: privacyRow.id,
      termsPolicyId: termsRow.id,
      userId: userIdBigInt,
    },
    skipDuplicates: true,
  });

  const auditEvents: AuditInput[] =
    count > 0
      ? [
          {
            action: "identity.terms.accept",
            actorId: input.userId,
            actorRole: input.actorRole,
            metadata: { version: input.version },
            outcome: "done",
            requestId: input.requestId,
            targetId: input.userId,
            targetType: "user",
          },
        ]
      : [];

  if (count > 0) {
    await client.user.update({
      data: { termsPolicyId: termsRow.id },
      where: { id: userIdBigInt },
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
