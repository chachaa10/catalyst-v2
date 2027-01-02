import type { Database } from "@catalyst-v2/db";
import { AuditRepository } from "@core/modules/audit/audit.public";
import { DenialAuditWriter } from "@core/modules/identity/application/ports/denial-audit-writer";
import { TermsRepository } from "@core/modules/identity/application/ports/terms-repository";
import {
  acknowledgeTerms,
  termsAcknowledgement,
} from "@core/modules/identity/application/terms";
import {
  builtInPrivacyNotice,
  builtInTerms,
} from "@core/modules/identity/domain/built-in-copy";
import {
  builtInUpdated,
  builtInVersion,
  completeCopyWordCount,
  isCompleteCopy,
  stampCopy,
  termsHoldToken,
  termsToAccept,
  wordsIn,
} from "@core/modules/identity/domain/terms-policy";
import { createInMemoryTermsRepository } from "@core/modules/identity/persistence/in-memory-terms-repository";
import type { Actor } from "@core/shared/actor";
import { DatabaseService } from "@core/shared/database";
import type { DatabaseClient } from "@core/shared/transaction";
import { TransactionService } from "@core/shared/transaction";
import { Effect, Layer, Predicate, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

const isDatabase = Schema.declare<Database>(
  (value): value is Database =>
    Predicate.isObject(value) && "transaction" in value
);

const fakeDatabase = Schema.decodeUnknownSync(isDatabase)({
  transaction: async <A>(run: (client: DatabaseClient) => Promise<A>) =>
    await run(fakeDatabase),
});

const auditRow = {
  action: "identity.terms.accept",
  actorId: null,
  actorName: null,
  actorRole: "student",
  archivedAt: null,
  createdAt: new Date(0),
  id: "audit-1",
  metadata: null,
  outcome: "done",
  reason: null,
  requestId: null,
  targetId: null,
  targetType: "user",
} as const;

const auditRepository = AuditRepository.of({
  append: () => Effect.succeed(auditRow),
  appendMany: () => Effect.succeed([]),
  archiveBefore: () => Effect.succeed(0),
  forTarget: () => Effect.succeed([]),
  list: () => Effect.succeed({ rows: [], total: 0 }),
});

const termsLayer = (repository: TermsRepository["Service"]) =>
  Layer.mergeAll(
    Layer.succeed(AuditRepository, auditRepository),
    Layer.succeed(
      DenialAuditWriter,
      DenialAuditWriter.of({ append: () => Effect.void })
    ),
    Layer.succeed(TermsRepository, repository),
    Layer.succeed(DatabaseService, DatabaseService.of({ db: fakeDatabase })),
    Layer.succeed(
      TransactionService,
      TransactionService.of({ active: false, db: fakeDatabase })
    )
  );

const terms = (version: string, effectiveDay: number, publishedDay = 1) => ({
  effectiveAt: new Date(Date.UTC(2026, 10, effectiveDay)),
  publishedAt: new Date(Date.UTC(2026, 10, publishedDay)),
  version,
});

const material = terms("3", 12);
const current = terms("4", 15);

describe("Terms acceptance", () => {
  it("does not block access before the school publishes effective Terms", () => {
    expect(termsToAccept(null, null, null)).toBeNull();
  });

  it("asks a new account to accept the current effective version", () => {
    expect(termsToAccept(current, material, null)).toStrictEqual(current);
  });

  it("does not ask an account to accept a nonmaterial change again", () => {
    expect(termsToAccept(current, material, material)).toBeNull();
  });

  it("does not let a nonmaterial release hide a missed material release", () => {
    expect(termsToAccept(current, material, terms("2", 7))).toStrictEqual(
      current
    );
  });

  it("accepts a more recent version for accounts that joined after a material change", () => {
    expect(termsToAccept(current, material, current)).toBeNull();
  });

  it("uses publication time when versions share an effective date", () => {
    expect(termsToAccept(current, material, terms("2", 12, 2))).toBeNull();
  });

  it("uses the version when the dates and the publication time match", () => {
    expect(termsToAccept(current, material, terms("4", 12))).toBeNull();
    expect(termsToAccept(current, material, terms("2", 12))).toStrictEqual(
      current
    );
  });
});

const effectiveAt = new Date(Date.UTC(2026, 10, 27));
const publishedAt = new Date(Date.UTC(2026, 10, 1));
const oldAccepted = terms("6", 1);

const words = (count: number) => {
  const parts: string[] = [];

  for (let index = 0; index < count; index += 1) {
    parts.push(`word${index}`);
  }

  return parts.join(" ");
};

const completeBody = words(completeCopyWordCount);

const acceptedSnapshot = (version: string, acceptedVersion: string | null) => {
  if (acceptedVersion === null) {
    return null;
  }

  if (acceptedVersion === version) {
    return { effectiveAt, publishedAt, version };
  }

  return { ...terms(acceptedVersion, 1), publishedAt };
};

const snapshotWith = (
  version: string,
  body: string | null,
  acceptedVersion: string | null
) => ({
  accepted: acceptedSnapshot(version, acceptedVersion),
  effective: { body, effectiveAt, publishedAt, version },
});

const actor: Actor = {
  assignmentId: "assignment-1",
  role: "student",
  scopeId: null,
  scopeType: "program",
  userId: "42",
};

describe("Built-in copy", () => {
  it("carries no version or date fields", () => {
    expect(Object.keys(builtInTerms)).not.toContain("version");
    expect(Object.keys(builtInTerms)).not.toContain("updated");
    expect(Object.keys(builtInPrivacyNotice)).not.toContain("version");
    expect(Object.keys(builtInPrivacyNotice)).not.toContain("updated");
    expect(builtInTerms.sections.length).toBeGreaterThan(0);
  });

  it("counts words and accepts a complete body", () => {
    expect(completeCopyWordCount).toBe(120);
    expect(wordsIn(completeBody)).toBe(120);
    expect(wordsIn(`${completeBody} extra`)).toBe(121);
    expect(isCompleteCopy(completeBody)).toBeTruthy();
  });

  it("rejects short and absent copy", () => {
    expect(isCompleteCopy(words(119))).toBeFalsy();
    expect(isCompleteCopy(null)).toBeFalsy();
    expect(isCompleteCopy(undefined)).toBeFalsy();
  });

  it("stamps a copy with a version and a human-readable UTC date", () => {
    expect(stampCopy(builtInTerms, "7", effectiveAt)).toStrictEqual({
      body: null,
      sections: builtInTerms.sections,
      summary: builtInTerms.summary,
      title: builtInTerms.title,
      updated: "27 November 2026",
      version: "7",
    });
  });

  it("falls back to built-in sections when the inline body is incomplete", async () => {
    const result = await Effect.runPromise(
      termsAcknowledgement("42").pipe(
        Effect.provide(
          termsLayer(
            createInMemoryTermsRepository(snapshotWith("7", "too short", null))
          )
        )
      )
    );

    expect(result.copy.body).toBeNull();
    expect(result.copy.sections).toStrictEqual(builtInTerms.sections);
    expect(result.copy.version).toBe("7");
    expect(result.copy.updated).toBe("27 November 2026");
  });

  it("keeps a complete inline body", async () => {
    const result = await Effect.runPromise(
      termsAcknowledgement("42").pipe(
        Effect.provide(
          termsLayer(
            createInMemoryTermsRepository(snapshotWith("7", completeBody, "7"))
          )
        )
      )
    );

    expect(result.copy.body).toBe(completeBody);
    expect(result.passes).toBeTruthy();
    expect(result.hold).toBeNull();
  });

  it("holds a token for a pending version", async () => {
    const pending = await Effect.runPromise(
      termsAcknowledgement("42").pipe(
        Effect.provide(
          termsLayer(
            createInMemoryTermsRepository(
              snapshotWith("7", completeBody, oldAccepted.version)
            )
          )
        )
      )
    );

    expect(pending.passes).toBeFalsy();
    expect(pending.hold).not.toBeNull();
    expect(pending.hold?.version).toBe(pending.copy.version);
    expect(pending.hold?.token).toBe(termsHoldToken("42", "7", effectiveAt));
  });

  it("passes without a hold once the version is accepted", async () => {
    const accepted = await Effect.runPromise(
      termsAcknowledgement("42").pipe(
        Effect.provide(
          termsLayer(
            createInMemoryTermsRepository(snapshotWith("7", completeBody, "7"))
          )
        )
      )
    );

    expect(accepted.passes).toBeTruthy();
    expect(accepted.hold).toBeNull();
  });

  it("passes with built-in copy when there is no effective row", async () => {
    const results = await Promise.all(
      [null, "42"].map(
        async (userId) =>
          await Effect.runPromise(
            termsAcknowledgement(userId).pipe(
              Effect.provide(termsLayer(createInMemoryTermsRepository()))
            )
          )
      )
    );

    for (const result of results) {
      expect(result.passes).toBeTruthy();
      expect(result.hold).toBeNull();
      expect(result.copy.version).toBe(builtInVersion);
      expect(result.copy.updated).toBe(builtInUpdated);
      expect(result.copy.body).toBeNull();
    }
  });

  it("does not hold a token for an anonymous reader", async () => {
    const anonymous = await Effect.runPromise(
      termsAcknowledgement(null).pipe(
        Effect.provide(
          termsLayer(
            createInMemoryTermsRepository(
              snapshotWith("7", completeBody, oldAccepted.version)
            )
          )
        )
      )
    );

    expect(anonymous.passes).toBeTruthy();
    expect(anonymous.hold).toBeNull();
    expect(anonymous.copy.version).toBe("7");
  });

  it("rejects a stale token after the effective version changes", async () => {
    const token = termsHoldToken("42", "7", effectiveAt);

    const repository = createInMemoryTermsRepository(
      snapshotWith("8", completeBody, oldAccepted.version)
    );

    const failure = await Effect.runPromise(
      Effect.flip(
        acknowledgeTerms({ actor, requestId: "request-1", token }).pipe(
          Effect.provide(termsLayer(repository))
        )
      )
    );

    expect(failure._tag).toBe("IdentityConflictError");
    expect(failure.reason).toBe("terms_changed");
    expect(repository.acceptances()).toStrictEqual([]);
  });

  it("reflects the pending privacy notice in the copy and hold token", async () => {
    const privacyEffectiveAt = new Date(Date.UTC(2026, 10, 30));
    const privacyPublishedAt = new Date(Date.UTC(2026, 10, 20));

    const snapshot = {
      accepted: { effectiveAt, publishedAt, version: "7" },
      acceptedPrivacy: { effectiveAt, publishedAt, version: "7" },
      effective: { body: completeBody, effectiveAt, publishedAt, version: "7" },
      privacy: {
        body: completeBody,
        effectiveAt: privacyEffectiveAt,
        publishedAt: privacyPublishedAt,
        version: "8",
      },
    };

    const pending = await Effect.runPromise(
      termsAcknowledgement("42").pipe(
        Effect.provide(termsLayer(createInMemoryTermsRepository(snapshot)))
      )
    );

    expect({
      copyVersion: pending.copy.version,
      holdVersion: pending.hold?.version,
      passes: pending.passes,
    }).toStrictEqual({ copyVersion: "8", holdVersion: "8", passes: false });
    expect(pending.hold?.token).toBe(
      termsHoldToken("42", "8", privacyEffectiveAt)
    );
    expect(pending.copy.body).toBe(completeBody);

    const recorded = await Effect.runPromise(
      acknowledgeTerms({
        actor,
        requestId: "request-privacy",
        token: pending.hold?.token ?? "",
      }).pipe(
        Effect.provide(termsLayer(createInMemoryTermsRepository(snapshot)))
      )
    );

    expect(recorded).toStrictEqual({ version: "8" });
  });

  it("records the actor role and request id on acceptance", async () => {
    const repository = createInMemoryTermsRepository(
      snapshotWith("7", completeBody, oldAccepted.version)
    );

    const result = await Effect.runPromise(
      acknowledgeTerms({
        actor,
        requestId: "request-9",
        token: termsHoldToken("42", "7", effectiveAt),
      }).pipe(Effect.provide(termsLayer(repository)))
    );

    expect(result).toStrictEqual({ version: "7" });
    expect(repository.acceptances()).toStrictEqual([
      {
        actorRole: "student",
        requestId: "request-9",
        userId: "42",
        version: "7",
      },
    ]);
  });
});
