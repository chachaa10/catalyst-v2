import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import { databaseError } from "../../../shared/errors";
import type {
  EffectiveTerms,
  TermsRepositoryShape,
  TermsStatus,
} from "../application/ports/terms-repository";
import { termsToAccept } from "../domain/terms-policy";

type TermsClient = Pick<Database, "termsVersion">;

const orderBy = [
  { effectiveAt: "desc" },
  { publishedAt: "desc" },
  { version: "desc" },
] as const;

const select = {
  body: true,
  effectiveAt: true,
  publishedAt: true,
  version: true,
} as const;

const asTerms = (row: EffectiveTerms | null): EffectiveTerms | null =>
  row === null
    ? null
    : { body: row.body, effectiveAt: row.effectiveAt, version: row.version };

const loadTerms = async (
  client: TermsClient,
  userId: string | null
): Promise<TermsStatus> => {
  const now = new Date();
  const effective = { effectiveAt: { lte: now }, publishedAt: { lte: now } };
  const current = await client.termsVersion.findFirst({
    orderBy: [...orderBy],
    select,
    where: effective,
  });

  if (current === null || userId === null) {
    return { current: asTerms(current), pending: null };
  }

  const [material, accepted] = await Promise.all([
    client.termsVersion.findFirst({
      orderBy: [...orderBy],
      select,
      where: { ...effective, needsAcceptance: true },
    }),
    client.termsVersion.findFirst({
      orderBy: [...orderBy],
      select,
      where: { ...effective, acceptances: { some: { userId } } },
    }),
  ]);

  return {
    current: asTerms(current),
    pending: asTerms(termsToAccept(current, material, accepted)),
  };
};

export const createPrismaTermsRepository = (
  db: Database
): TermsRepositoryShape => ({
  accept: (userId, version) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not record Terms acceptance."),
      try: () =>
        db.$transaction(async (tx) => {
          const { pending } = await loadTerms(tx, userId);
          if (pending?.version !== version) {
            const existing = await tx.termsAcceptance.findUnique({
              select: { version: true },
              where: { userId_version: { userId, version } },
            });
            return pending === null && existing !== null
              ? "accepted"
              : "changed";
          }

          const { count } = await tx.termsAcceptance.createMany({
            data: { userId, version },
            skipDuplicates: true,
          });

          if (count > 0) {
            await tx.auditEvent.create({
              data: {
                action: "identity.terms.accept",
                actorId: userId,
                metadata: { version },
                outcome: "success",
                targetId: userId,
                targetType: "user",
              },
            });
          }

          return "accepted";
        }),
    }),
  status: (userId) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the Terms."),
      try: () => loadTerms(db, userId),
    }),
});
