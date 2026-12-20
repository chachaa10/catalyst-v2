import {
  acknowledgeTerms,
  builtInTerms,
  builtInUpdated,
  builtInVersion,
  completeCopyWordCount,
  termsAcknowledgement,
  termsHoldToken,
  identityDatabaseError,
} from "@catalyst-v2/core/identity";
import { TransactionService } from "@catalyst-v2/core/transaction";
import type { Database } from "@catalyst-v2/db";
import { TermsRepository } from "@core/modules/identity/application/ports/terms-repository";
import { createInMemoryTermsRepository } from "@core/modules/identity/persistence/in-memory-terms-repository";
import { Effect, Predicate, Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { mapModuleFailure } from "@/lib/server/module-error-mapping.server";

import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
  failureSummary,
} from "./harness";

const requestId = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

const outcomeOf = Effect.fn("test.termsOutcomeOf")(function* outcomeOf<A, E, R>(
  effect: Effect.Effect<A, E, R>
) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: failureSummary,
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});

const completeBody = Array.from(
  { length: completeCopyWordCount },
  (_, index) => `word${index}`
).join(" ");

interface SeedOptions {
  readonly body?: string;
  readonly createdAt?: Date;
  readonly effectiveAt?: Date;
  readonly version?: string;
}

interface PolicyFixture {
  readonly privacy: { readonly id: bigint };
  readonly terms: {
    readonly effectiveAt: Date;
    readonly id: bigint;
    readonly version: string;
  };
}

const seedPolicies = async (
  db: Database,
  options: SeedOptions = {}
): Promise<PolicyFixture> => {
  const body = options.body ?? completeBody;
  const createdAt = options.createdAt ?? new Date("2020-01-01T00:00:00.000Z");

  const effectiveAt =
    options.effectiveAt ?? new Date("2020-01-02T00:00:00.000Z");

  const version = options.version ?? "7";
  const slugKey = `${version}-${createdAt.getTime()}`;

  const terms = await db.policyDocument.create({
    data: {
      createdAt,
      effectiveAt,
      inlineBody: body,
      isCurrent: true,
      policyType: "terms_and_conditions",
      slug: `terms-${slugKey}`,
      title: `Terms ${version}`,
      version,
    },
  });

  const privacy = await db.policyDocument.create({
    data: {
      createdAt,
      effectiveAt,
      inlineBody: body,
      isCurrent: true,
      policyType: "data_privacy_notice",
      slug: `privacy-${slugKey}`,
      title: `Privacy ${version}`,
      version,
    },
  });

  return { privacy, terms };
};

describe("Terms acknowledgement and acceptance through the identity facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("passes with built-in copy when no policy document is effective", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const result = await run(termsAcknowledgement(actor.userId));

      expect({
        body: result.copy.body,
        hold: result.hold,
        passes: result.passes,
        updated: result.copy.updated,
        version: result.copy.version,
      }).toStrictEqual({
        body: null,
        hold: null,
        passes: true,
        updated: builtInUpdated,
        version: builtInVersion,
      });
      expect(result.copy.sections).toStrictEqual(builtInTerms.sections);
    });
  });

  it("does not hold a token for an absent actor", async () => {
    await withTestDatabase(async ({ db, run }) => {
      await seedPolicies(db, { body: "too short" });

      const anonymous = await run(termsAcknowledgement(null));

      expect({
        body: anonymous.copy.body,
        hold: anonymous.hold,
        passes: anonymous.passes,
        sections: anonymous.copy.sections,
        version: anonymous.copy.version,
      }).toStrictEqual({
        body: null,
        hold: null,
        passes: true,
        sections: builtInTerms.sections,
        version: "7",
      });
    });
  });

  it("holds a token for a verified user on the effective version", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const { terms } = await seedPolicies(db);

      const result = await run(termsAcknowledgement(actor.userId));

      expect({
        body: result.copy.body,
        holdVersion: result.hold?.version,
        passes: result.passes,
        version: result.copy.version,
      }).toStrictEqual({
        body: completeBody,
        holdVersion: terms.version,
        passes: false,
        version: terms.version,
      });
      expect(result.hold?.token).toBe(
        termsHoldToken(actor.userId, terms.version, terms.effectiveAt)
      );
      expect((result.hold?.token ?? "").length).toBeGreaterThan(0);
    });
  });

  it("records the acceptance, the user link and the actor role and request id on the audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const { privacy, terms } = await seedPolicies(db);

      const pending = await run(termsAcknowledgement(actor.userId));
      const token = pending.hold?.token;

      expect(token).toBeTruthy();

      const result = await run(
        acknowledgeTerms({ actor, requestId, token: token ?? "" })
      );

      expect(result).toStrictEqual({ version: terms.version });

      const acceptance = await db.policyAcceptance.findFirst({
        where: {
          termsPolicyId: terms.id,
          userId: BigInt(actor.userId),
        },
      });

      expect(acceptance).not.toBeNull();
      expect(acceptance?.privacyPolicyId).toBe(privacy.id);

      const storedUser = await db.user.findUniqueOrThrow({
        select: { termsPolicyId: true },
        where: { id: BigInt(actor.userId) },
      });

      expect(storedUser.termsPolicyId).toBe(terms.id);

      const audit = await db.auditLog.findMany({
        where: {
          action: "identity.terms.accept",
          actorId: BigInt(actor.userId),
        },
      });

      expect(audit).toHaveLength(1);
      expect({
        action: audit[0]?.action,
        actorRole: audit[0]?.actorRole,
        outcome: (audit[0]?.newValues as { outcome?: string } | null)?.outcome,
        requestId: audit[0]?.requestId,
        targetId:
          audit[0]?.entityId === null || audit[0]?.entityId === undefined
            ? null
            : String(audit[0].entityId),
      }).toStrictEqual({
        action: "identity.terms.accept",
        actorRole: actor.role,
        outcome: "done",
        requestId,
        targetId: actor.userId,
      });

      const after = await run(termsAcknowledgement(actor.userId));

      expect({ hold: after.hold, passes: after.passes }).toStrictEqual({
        hold: null,
        passes: true,
      });
    });
  });

  it("rejects a stale or invented token when a newer version is effective", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const first = await seedPolicies(db, {
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-02T00:00:00.000Z"),
        version: "7",
      });

      const pending = await run(termsAcknowledgement(actor.userId));
      const staleToken = pending.hold?.token;

      expect(staleToken).toBeTruthy();

      await seedPolicies(db, {
        createdAt: new Date("2020-02-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-02-02T00:00:00.000Z"),
        version: "8",
      });
      await db.policyDocument.update({
        data: { isCurrent: false },
        where: { id: first.terms.id },
      });
      await db.policyDocument.update({
        data: { isCurrent: false },
        where: { id: first.privacy.id },
      });

      const stale = await run(
        outcomeOf(
          acknowledgeTerms({ actor, requestId, token: staleToken ?? "" })
        )
      );

      const invented = await run(
        outcomeOf(acknowledgeTerms({ actor, requestId, token: "made-up" }))
      );

      expect([stale, invented]).toStrictEqual([
        {
          code: "CONFLICT",
          message: "The Terms changed. Read the current Terms.",
        },
        {
          code: "CONFLICT",
          message: "The Terms changed. Read the current Terms.",
        },
      ]);
      await expect(
        db.policyAcceptance.count({
          where: { userId: BigInt(actor.userId) },
        })
      ).resolves.toBe(0);
      await expect(
        db.auditLog.count({ where: { action: "identity.terms.accept" } })
      ).resolves.toBe(0);
    });
  });

  it("selects the effective row with the existing effectiveAt, createdAt, version comparator", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await seedPolicies(db, {
        createdAt: new Date("2020-01-02T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-03T00:00:00.000Z"),
        version: "old-date",
      });
      await seedPolicies(db, {
        createdAt: new Date("2020-02-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-06-01T00:00:00.000Z"),
        version: "old-created",
      });
      await seedPolicies(db, {
        createdAt: new Date("2020-03-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-06-01T00:00:00.000Z"),
        version: "a3",
      });
      await seedPolicies(db, {
        createdAt: new Date("2020-03-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-06-01T00:00:00.000Z"),
        version: "z4",
      });

      const result = await run(termsAcknowledgement(actor.userId));

      expect({
        holdVersion: result.hold?.version,
        version: result.copy.version,
      }).toStrictEqual({ holdVersion: "z4", version: "z4" });
    });
  });

  it("fails with a typed IdentityError when the repository fails", async () => {
    const repository = createInMemoryTermsRepository();
    repository.failWith(identityDatabaseError("could_not_read_the_terms"));

    const error = await Effect.runPromise(
      Effect.flip(
        termsAcknowledgement("42").pipe(
          Effect.provideService(TermsRepository, repository),
          Effect.provideService(
            TransactionService,
            TransactionService.of({
              active: false,
              db: Schema.decodeUnknownSync(
                Schema.declare<Database>((value): value is Database =>
                  Predicate.isObject(value)
                )
              )({}),
            })
          )
        )
      )
    );

    expect(error._tag).toBe("IdentityDatabaseError");
    expect(mapModuleFailure(error)).toStrictEqual({
      code: "DATABASE",
      logCause: error,
      message: "Could not read the Terms.",
    });
  });
});
