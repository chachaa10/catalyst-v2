import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  submitVerification,
  verificationQueue,
  updateVerification,
  sweepVerification,
} from "@catalyst-v2/core/verification";
import { createPrismaClient } from "@db/index";
import { Effect, ManagedRuntime } from "effect";
import { it, describe, expect, afterAll } from "vite-plus/test";

import { testDatabaseUrl } from "./env";

const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
const runtime = ManagedRuntime.make(createAppLayer(db));
const run = runtime.runPromise;

const kinds = [
  "registration",
  "proposal",
  "claim",
  "replacement",
  "change",
  "renewal",
] as const;

const fixture = async (prefix: string) => {
  const institution = await db.institution.create({
    data: { slug: prefix, name: prefix },
  });

  const institutionId = String(institution.id);

  const user = async <R extends "auditor" | "student" | "admin">(
    key: string,
    role: R
  ) => {
    const slug = `${prefix}-${key}`;

    const row = await db.user.create({
      data: {
        slug,
        email: `${slug}@example.org`,
        name: slug,
        givenName: slug,
        surname: slug,
        institutionId: institution.id,
        status: "active",
        role,
      },
    });

    return {
      role,
      userId: String(row.id),
      assignmentId: slug,
      scopeId: institutionId,
      scopeType: "institution" as const,
    };
  };

  const first = await user("one", "auditor");
  const second = await user("two", "auditor");
  const applicant = await user("applicant", "student");
  const admin = await user("admin", "admin");

  await run(
    Effect.all(
      kinds.map((kind) =>
        submitVerification({
          institutionId,
          applicantId: applicant.userId,
          reference: `${prefix}-${kind}`,
          kind,
          companyName: "Example",
          city: "City",
          province: "Province",
          industry: "Tech",
          organizationType: "Private",
          required: ["identity"],
          provided: [],
          duplicates: [],
        })
      )
    )
  );
  const reference = `${prefix}-registration`;

  const queue = async (filters: Record<string, string> = {}) =>
    await run(verificationQueue(first, filters));

  const act = async (
    actor: typeof first | typeof applicant | typeof admin,
    action: Parameters<typeof updateVerification>[1]["action"]
  ) =>
    await run(
      updateVerification(actor, {
        reference,
        action,
        text: "Check identity",
        target: second.userId,
      })
    );

  const age = async (days: number) =>
    await db.verificationRequest.update({
      where: { reference },
      data: { activityAt: new Date(Date.now() - days * 86_400_000) },
    });

  return { first, second, applicant, admin, queue, reference, act, age };
};

describe("verification queue", () => {
  afterAll(async () => {
    await runtime.dispose();
    await db.$disconnect();
  });

  it("orders six sources without applicant data", async () => {
    const { queue, applicant } = await fixture("sources");
    const result = await queue();
    expect(result.view).toBe("unassigned");
    expect(result.rows.map((r) => r.kind)).toStrictEqual(kinds);
    expect(JSON.stringify(result)).not.toContain("applicantId");
    const denied = await run(verificationQueue(applicant, { view: "all" }));
    expect(denied.rows).toHaveLength(0);
    const filtered = await queue({ view: "all", date: "2020-01-01" });
    expect(filtered.rows).toHaveLength(0);
  });

  it("serializes claims and revokes the previous owner on reassignment", async () => {
    const { act, first, second, admin, queue } = await fixture("claims");

    const claims = await Promise.all([
      act(first, "claim"),
      act(second, "claim"),
    ]);

    expect(claims.filter(Boolean)).toHaveLength(1);
    const owner = claims[0] ? first : second;
    const result = await run(verificationQueue(owner, {}));
    expect(result.view).toBe("mine");
    await act(admin, "reassign");
    await expect(act(first, "approve")).resolves.toBeFalsy();
    await act(second, "approve");
    const completed = await queue({ view: "completed" });
    expect(completed.rows).toHaveLength(1);
  });

  it("pauses reminders and routes resubmission to the original reviewer", async () => {
    const { act, age, first, applicant, queue, reference } =
      await fixture("revision");

    await act(first, "claim");
    await act(first, "revision");
    await age(6);
    await run(sweepVerification());
    const paused = await queue({ view: "revision" });
    expect(paused.rows).toHaveLength(1);
    await expect(
      db.verificationEvent.count({ where: { reference, action: "reminder" } })
    ).resolves.toBe(0);
    await expect(act(applicant, "resubmit")).resolves.toBeTruthy();
    await run(sweepVerification());

    const result = await queue({
      view: "resubmitted",
      kind: "registration",
      status: "resubmitted",
      assigned: first.userId,
    });

    expect(result.rows).toHaveLength(1);
  });

  it("returns a revision to the pool when its owner is no longer active", async () => {
    const { act, first, applicant, queue, reference } =
      await fixture("inactive");

    await act(first, "claim");
    await act(first, "revision");
    await db.user.update({
      where: { id: BigInt(first.userId) },
      data: { banned: true },
    });
    await act(applicant, "resubmit");

    const row = await db.verificationRequest.findUniqueOrThrow({
      where: { reference },
    });

    expect(row.ownerId).toBeNull();
    expect(row.status).toBe("resubmitted");
    const denied = await queue({ view: "all" });

    expect(denied.rows).toHaveLength(0);
  });

  it("resets activity on notes and rejects an expired decision racing release", async () => {
    const { act, age, first, reference } = await fixture("clock");

    await act(first, "claim");
    await age(4);
    await act(first, "note");
    await run(sweepVerification());
    await expect(
      db.verificationEvent.count({ where: { reference, action: "reminder" } })
    ).resolves.toBe(0);
    await age(5);

    const [decision] = await Promise.all([
      act(first, "approve"),
      run(sweepVerification()),
    ]);

    expect(decision).toBeFalsy();
    await expect(
      db.verificationRequest.findUniqueOrThrow({ where: { reference } })
    ).resolves.toMatchObject({ ownerId: null, completedAt: null });
  });

  it("reminds once despite viewing and releases without deciding", async () => {
    const { act, age, first, queue, reference } = await fixture("expiry");
    await act(first, "claim");
    await age(4);
    await queue();
    await run(sweepVerification());
    await run(sweepVerification());
    await expect(
      db.verificationEvent.count({ where: { reference, action: "reminder" } })
    ).resolves.toBe(1);
    await age(5);
    await run(sweepVerification());

    const results = await Promise.all([
      act(first, "note"),
      act(first, "approve"),
      act(first, "clarify"),
    ]);

    expect(results).toStrictEqual([false, false, false]);
    const result = await queue();
    expect(result.rows).toHaveLength(6);
    await expect(
      db.notification.count({ where: { subjectSlug: reference } })
    ).resolves.toBe(3);
  });
});
