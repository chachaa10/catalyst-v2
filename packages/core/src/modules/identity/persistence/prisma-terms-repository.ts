import type { Database } from "@catalyst-v2/db";
import type { PolicyType, Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  TermsAcceptanceInput,
  TermsRepository,
  TermsSnapshot,
} from "@core/modules/identity/application/ports/terms-repository";
import { databaseError } from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type TermsClient = Pick<Database, "policyAcceptance" | "policyDocument">;

type AcceptClient = Pick<
  Database,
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

const toPublished = (row: PolicyRow) => ({
  body: row.inlineBody ?? row.contentUrl ?? "",
  effectiveAt: row.effectiveAt,
  id: row.id,
  publishedAt: row.createdAt,
  version: row.version,
});

const toEffective = (
  row: PublishedPolicy | null
): TermsSnapshot["effective"] =>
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

const currentPolicy = async (client: TermsClient, policyType: PolicyType) =>
  await client.policyDocument.findFirst({
    orderBy: [...orderBy],
    select: policySelect,
    where: {
      archivedAt: null,
      effectiveAt: { lte: new Date() },
      isCurrent: true,
      policyType,
    },
  });

const latestAccepted = async (client: TermsClient, userId: bigint) => {
  const acceptance = await client.policyAcceptance.findFirst({
    orderBy: { acceptedAt: "desc" },
    select: { termsPolicy: { select: policySelect } },
    where: { userId },
  });

  return acceptance === null ? null : toPublished(acceptance.termsPolicy);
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
  const document = await client.policyDocument.findFirst({
    select: { id: true },
    where: {
      archivedAt: null,
      policyType: "terms_and_conditions",
      version,
    },
  });

  if (document === null) {
    return false;
  }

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

export const createPrismaTermsRepository = (db: Database) =>
  ({
    accept: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not record Terms acceptance."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const accepted = await acceptTerms(tx, input);

            return accepted;
          }),
      }),
    load: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the Terms."),
        try: async () => await loadSnapshot(db, userId),
      }),
  }) satisfies TermsRepositoryContract;
