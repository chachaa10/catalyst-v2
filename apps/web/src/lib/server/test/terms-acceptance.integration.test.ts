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
import type { AppServices } from "@catalyst-v2/core/layers";
import { TransactionService } from "@catalyst-v2/core/transaction";
import type { Database } from "@catalyst-v2/db";
import { TermsRepository } from "@core/modules/identity/application/ports/terms-repository";
import { createInMemoryTermsRepository } from "@core/modules/identity/persistence/in-memory-terms-repository";
import {
  closeTestDatabase,
  moduleFailureOf,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { Effect, Option, Predicate, Schema } from "effect";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

type ServerRun = <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;

const harness = vi.hoisted<{ run: ServerRun | undefined }>(() => ({
  run: undefined,
}));

vi.mock(import("#lib/server/effect-result.server.ts"), () => ({
  runServerEffect: async <A, E>(effect: Effect.Effect<A, E, AppServices>) => {
    const { run } = harness;

    if (run === undefined) {
      throw new Error("Server effect harness is not configured");
    }

    const [outcome] = await Promise.allSettled([run(effect)]);

    if (outcome.status === "fulfilled") {
      return { ok: true as const, value: outcome.value };
    }

    const error: unknown = outcome.reason;

    return { error, ok: false as const };
  },
}));

const { evaluateTermsGate } = await import("@/lib/server/terms-gate.server.ts");

const allowResponse = async () => {
  await Promise.resolve();

  return new Response("allowed");
};

const requestId = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

const words: string[] = [];

for (let index = 0; index < completeCopyWordCount; index += 1) {
  words.push(`word${index}`);
}

const completeBody = words.join(" ");

interface SeedOptions {
  readonly body?: string;
  readonly createdAt?: Date;
  readonly effectiveAt?: Date;
  readonly version?: string;
}

const seedPolicies = async (db: Database, options: SeedOptions = {}) => {
  const body = options.body ?? completeBody;
  const createdAt = options.createdAt ?? new Date("2020-01-01T00:00:00.000Z");

  const effectiveAt =
    options.effectiveAt ?? new Date("2020-01-02T00:00:00.000Z");

  const version = options.version ?? "7";
  const slugKey = `${version}-${createdAt.getTime()}`;

  const terms = await db.orm.public.PolicyDocument.create({
    createdAt,
    effectiveAt,
    inlineBody: body,
    isCurrent: true,
    policyType: "terms_and_conditions",
    slug: `terms-${slugKey}`,
    title: `Terms ${version}`,
    version,
  });

  const privacy = await db.orm.public.PolicyDocument.create({
    createdAt,
    effectiveAt,
    inlineBody: body,
    isCurrent: true,
    policyType: "data_privacy_notice",
    slug: `privacy-${slugKey}`,
    title: `Privacy ${version}`,
    version,
  });

  return { privacy, terms };
};

describe("Terms acknowledgement and acceptance through the identity facade", () => {
  afterAll(async () => {
    harness.run = undefined;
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

      const acceptance = await db.orm.public.PolicyAcceptance.where({
        termsPolicyId: terms.id,
        userId: BigInt(actor.userId),
      }).first();

      const storedUser = await db.orm.public.User.select("termsPolicyId")
        .where({ id: BigInt(actor.userId) })
        .firstOrThrow();

      const audit = await db.orm.public.AuditLog.where({
        action: "identity.terms.accept",
        actorId: BigInt(actor.userId),
      }).all();

      const after = await run(termsAcknowledgement(actor.userId));

      const decodedAudit = Schema.decodeUnknownOption(
        Schema.Struct({ outcome: Schema.optional(Schema.String) })
      )(audit[0]?.newValues);

      expect({
        acceptancePrivacyPolicyId: acceptance?.privacyPolicyId ?? null,
        auditCount: audit.length,
        audit: {
          action: audit[0]?.action,
          actorRole: audit[0]?.actorRole,
          outcome: Option.isSome(decodedAudit)
            ? (decodedAudit.value.outcome ?? null)
            : null,
          requestId: audit[0]?.requestId,
          targetId:
            audit[0]?.entityId === null || audit[0]?.entityId === undefined
              ? null
              : String(audit[0].entityId),
        },
        after: { hold: after.hold, passes: after.passes },
        result,
        storedTermsPolicyId: storedUser.termsPolicyId,
      }).toStrictEqual({
        acceptancePrivacyPolicyId: privacy.id,
        auditCount: 1,
        audit: {
          action: "identity.terms.accept",
          actorRole: actor.role,
          outcome: "done",
          requestId,
          targetId: actor.userId,
        },
        after: { hold: null, passes: true },
        result: { version: terms.version },
        storedTermsPolicyId: terms.id,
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
      await db.orm.public.PolicyDocument.where({
        id: first.terms.id,
      }).updateFirst({ isCurrent: false });
      await db.orm.public.PolicyDocument.where({
        id: first.privacy.id,
      }).updateFirst({ isCurrent: false });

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
        db.orm.public.PolicyAcceptance.where({
          userId: BigInt(actor.userId),
        }).aggregate((a) => ({ total: a.count() }))
      ).resolves.toStrictEqual({ total: 0 });
      await expect(
        db.orm.public.AuditLog.where({
          action: "identity.terms.accept",
        }).aggregate((a) => ({ total: a.count() }))
      ).resolves.toStrictEqual({ total: 0 });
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

  it("holds and records both current versions when only the privacy notice is updated", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const first = await seedPolicies(db, {
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-02T00:00:00.000Z"),
        version: "7",
      });

      const initial = await run(termsAcknowledgement(actor.userId));

      const firstAck = await run(
        acknowledgeTerms({
          actor,
          requestId,
          token: initial.hold?.token ?? "",
        })
      );

      expect(firstAck).toStrictEqual({ version: first.terms.version });

      const privacy2 = await db.orm.public.PolicyDocument.create({
        createdAt: new Date("2020-02-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-02-02T00:00:00.000Z"),
        inlineBody: completeBody,
        isCurrent: true,
        policyType: "data_privacy_notice",
        slug: "privacy-8",
        title: "Privacy 8",
        version: "8",
      });

      await db.orm.public.PolicyDocument.where({
        id: first.privacy.id,
      }).updateFirst({ isCurrent: false });

      const pending = await run(termsAcknowledgement(actor.userId));

      expect({
        holdVersion: pending.hold?.version,
        passes: pending.passes,
        token: pending.hold?.token,
        version: pending.copy.version,
      }).toStrictEqual({
        holdVersion: "8",
        passes: false,
        token: termsHoldToken(
          actor.userId,
          privacy2.version,
          privacy2.effectiveAt
        ),
        version: "8",
      });

      const stale = await run(
        outcomeOf(
          acknowledgeTerms({
            actor,
            requestId,
            token: initial.hold?.token ?? "",
          })
        )
      );

      expect(stale).toStrictEqual({
        code: "CONFLICT",
        message: "The Terms changed. Read the current Terms.",
      });

      const accepted = await run(
        acknowledgeTerms({
          actor,
          requestId,
          token: pending.hold?.token ?? "",
        })
      );

      const acceptances = await db.orm.public.PolicyAcceptance.where({
        userId: BigInt(actor.userId),
      })
        .orderBy((x) => x.id.asc())
        .all();

      expect({
        accepted,
        rows: acceptances.map((row) => ({
          privacyPolicyId: row.privacyPolicyId,
          termsPolicyId: row.termsPolicyId,
        })),
      }).toStrictEqual({
        accepted: { version: privacy2.version },
        rows: [
          {
            privacyPolicyId: first.privacy.id,
            termsPolicyId: first.terms.id,
          },
          {
            privacyPolicyId: privacy2.id,
            termsPolicyId: first.terms.id,
          },
        ],
      });

      const after = await run(termsAcknowledgement(actor.userId));

      expect({ hold: after.hold, passes: after.passes }).toStrictEqual({
        hold: null,
        passes: true,
      });
    });
  });

  it("does not hold when a backfilled acceptance of a newer policy has an older acceptedAt", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const first = await seedPolicies(db, {
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-02T00:00:00.000Z"),
        version: "7",
      });

      const second = await seedPolicies(db, {
        createdAt: new Date("2020-02-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-02-02T00:00:00.000Z"),
        version: "8",
      });

      await db.orm.public.PolicyDocument.where({
        id: first.terms.id,
      }).updateFirst({ isCurrent: false });
      await db.orm.public.PolicyDocument.where({
        id: first.privacy.id,
      }).updateFirst({ isCurrent: false });

      await db.orm.public.PolicyAcceptance.createAll([
        {
          acceptedAt: new Date("2020-03-01T00:00:00.000Z"),
          privacyPolicyId: second.privacy.id,
          termsPolicyId: second.terms.id,
          userId: BigInt(actor.userId),
        },
        {
          acceptedAt: new Date("2020-04-01T00:00:00.000Z"),
          privacyPolicyId: first.privacy.id,
          termsPolicyId: first.terms.id,
          userId: BigInt(actor.userId),
        },
      ]);

      const result = await run(termsAcknowledgement(actor.userId));

      expect({ hold: result.hold, passes: result.passes }).toStrictEqual({
        hold: null,
        passes: true,
      });
    });
  });

  it("does not hold when two accepted policy versions share an acceptedAt", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const first = await seedPolicies(db, {
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-02T00:00:00.000Z"),
        version: "7",
      });

      const second = await seedPolicies(db, {
        createdAt: new Date("2020-02-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-02-02T00:00:00.000Z"),
        version: "8",
      });

      await db.orm.public.PolicyDocument.where({
        id: first.terms.id,
      }).updateFirst({ isCurrent: false });
      await db.orm.public.PolicyDocument.where({
        id: first.privacy.id,
      }).updateFirst({ isCurrent: false });

      await db.orm.public.PolicyAcceptance.createAll([
        {
          acceptedAt: new Date("2020-03-01T00:00:00.000Z"),
          privacyPolicyId: first.privacy.id,
          termsPolicyId: first.terms.id,
          userId: BigInt(actor.userId),
        },
        {
          acceptedAt: new Date("2020-03-01T00:00:00.000Z"),
          privacyPolicyId: second.privacy.id,
          termsPolicyId: second.terms.id,
          userId: BigInt(actor.userId),
        },
      ]);

      const result = await run(termsAcknowledgement(actor.userId));

      expect({ hold: result.hold, passes: result.passes }).toStrictEqual({
        hold: null,
        passes: true,
      });
    });
  });

  it("holds a student on private routes until the newer policy is accepted", async () => {
    await withTestDatabase(async ({ db, run }) => {
      harness.run = run;

      const { institutionId } = await seedAdmin(db);

      const student = await db.orm.public.User.create({
        birthday: "2003-04-05",
        email: "policy.student@test.local",
        gender: "Female",
        givenName: "Mika",
        institutionId: BigInt(institutionId),
        name: "Mika Records",
        phoneNumber: "09171234567",
        role: "student",
        slug: "policy-student",
        status: "active",
        surname: "Records",
      });

      await db.orm.public.StudentProfile.create({
        studentId: "20260092",
        userId: student.id,
      });

      const actor = {
        assignmentId: student.slug,
        role: "student",
        scopeId: "main",
        scopeType: "institution",
        userId: String(student.id),
      } as const;

      const first = await seedPolicies(db, {
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-02T00:00:00.000Z"),
        version: "7",
      });

      const pending = await run(termsAcknowledgement(actor.userId));

      await run(
        acknowledgeTerms({
          actor,
          requestId,
          token: pending.hold?.token ?? "",
        })
      );

      const second = await seedPolicies(db, {
        createdAt: new Date("2020-02-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-02-02T00:00:00.000Z"),
        version: "8",
      });

      await db.orm.public.PolicyDocument.where((x) =>
        x.id.in([first.terms.id, first.privacy.id])
      ).updateAll({ isCurrent: false });

      const session = {
        user: {
          birthday: new Date("2003-04-05"),
          emailVerified: true,
          gender: "Female",
          id: actor.userId,
          phoneNumber: "09171234567",
        },
      };

      const holds: App.TermsHoldState[] = [];

      const gateInput = {
        onHold: (state: App.TermsHoldState) => {
          holds.push(state);
        },
        request: new Request("http://localhost/student/profile"),
        resolve: allowResponse,
        routeId: "/(student)/student/profile",
        session,
      };

      const held = await evaluateTermsGate(gateInput);

      await expect(held.text()).resolves.toBe("allowed");
      expect(holds.map((state) => state.hold.version)).toStrictEqual([
        second.terms.version,
      ]);

      const blockedAction = await evaluateTermsGate({
        ...gateInput,
        request: new Request("http://localhost/student/profile", {
          method: "POST",
        }),
      });

      expect({
        location: blockedAction.headers.get("location"),
        status: blockedAction.status,
      }).toStrictEqual({
        location: "/terms-and-conditions",
        status: 303,
      });

      await expect(
        run(
          outcomeOf(
            acknowledgeTerms({
              actor,
              requestId,
              token: pending.hold?.token ?? "",
            })
          )
        )
      ).resolves.toStrictEqual({
        code: "CONFLICT",
        message: "The Terms changed. Read the current Terms.",
      });

      const newer = await run(termsAcknowledgement(actor.userId));

      await run(
        acknowledgeTerms({
          actor,
          requestId,
          token: newer.hold?.token ?? "",
        })
      );

      const allowed = await evaluateTermsGate(gateInput);

      expect({
        allowed: await allowed.text(),
        version: newer.hold?.version,
      }).toStrictEqual({ allowed: "allowed", version: second.terms.version });
    });
  });

  it("holds a student without identity fields on the onboarding route", async () => {
    await withTestDatabase(async ({ db, run }) => {
      harness.run = run;

      const { institutionId } = await seedAdmin(db);

      const student = await db.orm.public.User.create({
        email: "new.student@test.local",
        givenName: "Mika",
        institutionId: BigInt(institutionId),
        name: "Mika Records",
        role: "student",
        slug: "new-student",
        status: "active",
        surname: "Records",
      });

      await db.orm.public.StudentProfile.create({
        studentId: "20260093",
        userId: student.id,
      });

      const session = {
        user: {
          birthday: null,
          emailVerified: true,
          gender: null,
          id: String(student.id),
          phoneNumber: null,
        },
      };

      const gateInput = {
        request: new Request("http://localhost/student/profile"),
        resolve: allowResponse,
        routeId: "/(student)/student/profile",
        session,
      };

      const held = await evaluateTermsGate(gateInput);

      expect({
        location: held.headers.get("location"),
        status: held.status,
      }).toStrictEqual({
        location: "/student/onboarding",
        status: 303,
      });

      await db.orm.public.User.where({ id: student.id }).updateFirst({
        birthday: "2003-04-05",
        gender: "Female",
        phoneNumber: "09171234567",
      });

      const refreshed = await evaluateTermsGate({
        ...gateInput,
        session: {
          user: {
            ...session.user,
            birthday: new Date("2003-04-05"),
            gender: "Female",
            phoneNumber: "09171234567",
          },
        },
      });

      await expect(refreshed.text()).resolves.toBe("allowed");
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
    expect(moduleFailureOf(error)).toStrictEqual({
      code: "DATABASE",
      logCause: error,
      message: "Could not read the Terms.",
    });
  });
});
