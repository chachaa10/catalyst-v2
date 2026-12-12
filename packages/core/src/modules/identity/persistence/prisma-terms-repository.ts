import type { Database } from "@catalyst-v2/db";
import type { PolicyType, Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type { TermsRepository } from "@core/modules/identity/application/ports/terms-repository";
import { termsToAccept } from "@core/modules/identity/domain/terms-policy";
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

const asTerms = (row: PublishedPolicy | null) =>
  row === null
    ? null
    : { body: row.body, effectiveAt: row.effectiveAt, version: row.version };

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

const loadTerms = async (client: TermsClient, userId: string | null) => {
  const currentRow = await currentPolicy(client, "terms_and_conditions");
  const current = currentRow === null ? null : toPublished(currentRow);

  if (current === null || userId === null) {
    return { current: asTerms(current), pending: null };
  }

  const userIdBigInt = toBigIntId(userId);

  if (userIdBigInt === null) {
    return { current: asTerms(current), pending: null };
  }

  const accepted = await latestAccepted(client, userIdBigInt);
  const pending = termsToAccept(current, current, accepted);

  return { current: asTerms(current), pending: asTerms(pending) };
};

const acceptedVersion = async (
  client: TermsClient,
  userId: string,
  version: string
) => {
  const userIdBigInt = toBigIntId(userId);

  if (userIdBigInt === null) {
    return false;
  }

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
    where: { termsPolicyId: document.id, userId: userIdBigInt },
  });

  return acceptance !== null;
};

const acceptTerms = async (
  client: AcceptClient,
  userId: string,
  version: string
) => {
  const { pending } = await loadTerms(client, userId);

  if (pending?.version !== version) {
    const existing = await acceptedVersion(client, userId, version);

    return pending === null && existing;
  }

  const termsRow = await currentPolicy(client, "terms_and_conditions");
  const privacyRow = await currentPolicy(client, "data_privacy_notice");
  const userIdBigInt = toBigIntId(userId);

  if (termsRow === null || privacyRow === null || userIdBigInt === null) {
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
      actorId: userId,
      actorRole: null,
      metadata: { version },
      outcome: "done",
      targetId: userId,
      targetType: "user",
    });
  }

  return true;
};

export const createPrismaTermsRepository = (db: Database) =>
  ({
    accept: (userId, version) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not record Terms acceptance."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const accepted = await acceptTerms(tx, userId, version);

            return accepted ? "accepted" : "changed";
          }),
      }),
    status: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the Terms."),
        try: async () => await loadTerms(db, userId),
      }),
  }) satisfies TermsRepositoryContract;
