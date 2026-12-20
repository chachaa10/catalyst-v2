import type { PolicyType, Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import { identityDatabaseError } from "@core/modules/identity/application/identity-errors";
import type {
  TermsAcceptanceInput,
  TermsRepository,
  TermsSnapshot,
} from "@core/modules/identity/application/ports/terms-repository";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import type {
  DatabaseClient,
  TransactionService,
} from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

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

type TermsRepositoryContract = TermsRepository["Service"];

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

const toPublished = (rowInput: PolicyRow) => {
  const row = decodeRow(policyRowSchema, rowInput);

  return {
    body: row.inlineBody ?? row.contentUrl ?? "",
    effectiveAt: row.effectiveAt,
    id: row.id,
    publishedAt: row.createdAt,
    version: row.version,
  };
};

const toEffective = (row: PublishedPolicy | null): TermsSnapshot["effective"] =>
  row === null
    ? null
    : {
        body: row.body,
        effectiveAt: row.effectiveAt,
        publishedAt: row.publishedAt,
        version: row.version,
      };

const toAccepted = (row: PublishedPolicy | null): TermsSnapshot["accepted"] =>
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

  return row === null ? null : decodeRow(policyRowSchema, row);
};

const latestAccepted = async (client: TermsClient, userId: bigint) => {
  const acceptance = await client.policyAcceptance.findFirst({
    orderBy: { acceptedAt: "desc" },
    select: { termsPolicy: { select: policySelect } },
    where: { userId },
  });

  return acceptance === null
    ? null
    : toPublished(decodeRow(acceptedPolicyRowSchema, acceptance).termsPolicy);
};

const loadSnapshot = async (
  client: TermsClient,
  userId: string | null
): Promise<TermsSnapshot> => {
  const currentRow = await currentPolicy(client, "terms_and_conditions");
  const current = currentRow === null ? null : toPublished(currentRow);

  if (current === null || userId === null) {
    return { accepted: null, effective: toEffective(current) };
  }

  const userIdBigInt = toBigIntId(userId);

  if (userIdBigInt === null) {
    return { accepted: null, effective: toEffective(current) };
  }

  const accepted = await latestAccepted(client, userIdBigInt);

  return { accepted: toAccepted(accepted), effective: toEffective(current) };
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
    return false;
  }

  const document = decodeRow(idRowSchema, documentRow);

  const acceptance = await client.policyAcceptance.findFirst({
    select: { id: true },
    where: { termsPolicyId: document.id, userId },
  });

  return acceptance !== null;
};

const acceptTerms = async (
  client: AcceptClient,
  input: TermsAcceptanceInput
) => {
  const userIdBigInt = toBigIntId(input.userId);

  if (userIdBigInt === null) {
    return false;
  }

  const termsRow = await currentPolicy(client, "terms_and_conditions");

  if (termsRow === null || termsRow.version !== input.version) {
    return await acceptedVersion(client, userIdBigInt, input.version);
  }

  if (await acceptedVersion(client, userIdBigInt, input.version)) {
    return true;
  }

  const privacyRow = await currentPolicy(client, "data_privacy_notice");

  if (privacyRow === null) {
    return false;
  }

  const { count } = await client.policyAcceptance.createMany({
    data: {
      privacyPolicyId: privacyRow.id,
      termsPolicyId: termsRow.id,
      userId: userIdBigInt,
    },
    skipDuplicates: true,
  });

  if (count > 0) {
    await client.user.update({
      data: { termsPolicyId: termsRow.id },
      where: { id: userIdBigInt },
    });
    await appendAuditRow(client, {
      action: "identity.terms.accept",
      actorId: input.userId,
      actorRole: input.actorRole,
      metadata: { version: input.version },
      outcome: "done",
      requestId: input.requestId,
      targetId: input.userId,
      targetType: "user",
    });
  }

  return true;
};

const createTermsRepositoryFor = (db: DatabaseClient) =>
  ({
    accept: (input) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_record_terms_acceptance"),
        try: async () => await acceptTerms(db, input),
      }),
    load: (userId) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_terms"),
        try: async () => await loadSnapshot(db, userId),
      }),
  }) satisfies TermsRepositoryContract;

const runOnRepository = <A, E>(
  use: (
    repository: TermsRepositoryContract
  ) => Effect.Effect<A, E, TransactionService>
) => withActiveDatabase((db) => use(createTermsRepositoryFor(db)));

export const createPrismaTermsRepository = (): TermsRepositoryContract => ({
  accept: (input) => runOnRepository((repo) => repo.accept(input)),
  load: (userId) => runOnRepository((repo) => repo.load(userId)),
});
