import { readFileSync } from "node:fs";

import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  submitVerification,
  registrationDesk,
  saveRegistration,
  decideRegistration,
  registrationReview,
  registrationPreview,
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

  const user = async <
    R extends "auditor" | "student" | "admin" | "company_representative",
  >(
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

  return { first, second, applicant, admin, queue, reference, act, age, user };
};

const image = (index: number) =>
  readFileSync(
    new URL(`../registration-${index}.jpg`, import.meta.url)
  ).toString("base64");

describe("company registration", () => {
  it("keeps private preparation out of review and rejects incomplete packages", async () => {
    const { user, first, queue } = await fixture("register");
    const rep = await user("rep", "company_representative");
    const before = await queue();
    await expect(
      run(
        saveRegistration(rep, {
          draft: true,
          fields: { companyName: "Private" },
        })
      )
    ).resolves.toBeTruthy();
    const desk = await run(registrationDesk(rep, "Private"));
    expect(desk?.draft["companyName"]).toBe("Private");
    await expect(run(registrationDesk(first, "Private"))).resolves.toBeNull();
    await expect(
      run(saveRegistration(rep, { fields: { companyName: "Private" } }))
    ).resolves.toBeNull();
    await expect(queue()).resolves.toStrictEqual(before);
  });

  const fields = {
    companyName: "Cedar Works",
    registrationNumber: "CW123",
    industry: "Design",
    organizationType: "Corporation",
    city: "Manila",
    province: "Metro Manila",
    address: "11 Road",
    contactPhone: "12345",
    contactEmail: "cedar@example.org",
    fullName: "Jo Yu",
    jobTitle: "Director",
    branches: "East\nWest",
    business: image(1),
    authority: image(1),
  };

  const registration = async (prefix: string) => {
    const { user, first, second } = await fixture(prefix);
    const rep = await user("rep", "company_representative");
    const input = { search: "Cedar", declared: true, fields };
    await expect(run(saveRegistration(rep, input))).resolves.toBeNull();
    await run(registrationDesk(rep, "Cedar"));
    const reference = (await run(saveRegistration(rep, input))) ?? "";
    await expect(run(registrationReview(first, reference))).resolves.toBeNull();
    await expect(
      run(updateVerification(first, { reference, action: "claim" }))
    ).resolves.toBeTruthy();
    await expect(
      run(registrationReview(second, reference))
    ).resolves.toBeNull();
    await expect(
      run(updateVerification(first, { reference, action: "approve" }))
    ).resolves.toBeFalsy();

    return { first, second, rep, user, reference, input };
  };

  it("refuses an incomplete approval and an Auditor acting as an applicant", async () => {
    const { first, reference, input } = await registration("incomplete");
    expect(reference).toMatch(/^REG-/u);
    await expect(run(saveRegistration(first, input))).resolves.toBeNull();
    await db.verificationRequest.update({
      where: { reference },
      data: { missing: ["authority"] },
    });
    await expect(
      run(
        decideRegistration(first, {
          reference,
          action: "approve",
          confirmed: true,
          revision: 1,
          feedback: {},
        })
      )
    ).resolves.toBeFalsy();
    await expect(
      db.company.count({
        where: { status: "verified", institutionId: BigInt(first.scopeId) },
      })
    ).resolves.toBe(0);
  });

  it("does not disclose notes in the applicant history or decision notices", async () => {
    const { first, rep, reference } = await registration("notices");
    await run(
      updateVerification(first, {
        reference,
        action: "note",
        text: "Internal discussion",
      })
    );
    await run(
      decideRegistration(first, {
        reference,
        action: "revision",
        confirmed: true,
        revision: 1,
        feedback: { authority: "Sign the letter" },
      })
    );
    const desk = await run(registrationDesk(rep));

    const notices = await db.notification.findMany({
      where: { recipientId: BigInt(rep.userId), subjectSlug: reference },
    });

    expect(notices).toHaveLength(1);
    expect(notices[0]?.body).toContain("Authority evidence: Sign the letter");
    expect(notices[0]?.body).not.toContain("Internal discussion");
    expect(desk?.request?.history).toHaveLength(1);
    expect(desk?.submitted).not.toHaveProperty("authority");
  });

  it("previews a rendition only for the current owner and never serves original bytes", async () => {
    const { first, second, reference } = await registration("preview");

    const rendition = await run(
      registrationPreview(first, reference, 1, "business")
    );

    expect(rendition).toBeTruthy();
    expect(rendition).not.toBe(fields.business);
    await expect(
      run(registrationPreview(second, reference, 1, "business"))
    ).resolves.toBeNull();
    await expect(
      run(registrationPreview(first, reference, 1, "original"))
    ).resolves.toBeNull();
    await db.verificationRequest.update({
      where: { reference },
      data: { activityAt: new Date(0) },
    });
    await expect(
      run(registrationPreview(first, reference, 1, "authority"))
    ).resolves.toBeNull();
  });

  const correct = async (
    { first, rep, reference }: Awaited<ReturnType<typeof registration>>,
    revision: number
  ) => {
    const command = {
      reference,
      revision,
      confirmed: true,
      action: "revision" as const,
      feedback: {},
    };

    await expect(run(decideRegistration(first, command))).resolves.toBeFalsy();
    await expect(
      run(
        decideRegistration(first, {
          ...command,
          feedback: { authority: "Replace the letter" },
        })
      )
    ).resolves.toBeTruthy();
    await expect(run(registrationReview(first, reference))).resolves.toBeNull();
    await expect(
      run(
        saveRegistration(rep, {
          reference,
          revision,
          declared: true,
          fields: { authority: image(revision + 1) },
        })
      )
    ).resolves.toBe(reference);
  };

  it("preserves accepted evidence through repeated corrections", async () => {
    const setup = await registration("corrections");
    const { first, reference, rep, input } = setup;

    const original = await run(
      registrationPreview(first, reference, 1, "business")
    );

    const initial = await run(registrationReview(first, reference));
    expect(initial?.missing).toStrictEqual([]);
    await expect(run(saveRegistration(rep, input))).resolves.toBeNull();
    await correct(setup, 1);
    await correct(setup, 2);
    const corrected = await run(registrationReview(first, reference));

    const retained = await run(
      registrationPreview(first, reference, 3, "business")
    );

    expect(retained).toBe(original);
    expect(corrected?.history).toHaveLength(2);
    await expect(
      db.registrationVersion.count({ where: { reference } })
    ).resolves.toBe(3);
  });

  it("approves authority together with all branches", async () => {
    const { first, rep, reference } = await registration("combined");

    const approve = {
      reference,
      revision: 1,
      confirmed: true,
      action: "approve" as const,
      feedback: {},
    };

    await expect(
      run(decideRegistration(first, { ...approve, confirmed: false }))
    ).resolves.toBeFalsy();
    await expect(run(decideRegistration(first, approve))).resolves.toBeTruthy();

    const row = await db.company.findFirstOrThrow({
      where: { employerUserId: BigInt(rep.userId) },
      include: { companyRepresentatives: true },
    });

    expect(row.status).toBe("verified");
    expect(
      row.companyRepresentatives[0]?.isAuthorizedRepresentative
    ).toBeTruthy();
    await expect(
      db.companyBranch.count({ where: { companyId: row.id } })
    ).resolves.toBe(2);
  });

  it("shows minimal matches and accepts a separate subsidiary", async () => {
    const { first, reference, user, input } = await registration("subsidiary");
    await run(
      decideRegistration(first, {
        reference,
        revision: 1,
        action: "approve",
        confirmed: true,
        feedback: {},
      })
    );
    const other = await user("other", "company_representative");
    const desk = await run(registrationDesk(other, "Cedar"));
    expect(desk?.candidates).toStrictEqual([
      { registeredName: fields.companyName, address: fields.address },
    ]);
    await expect(
      run(
        saveRegistration(other, {
          ...input,
          fields: {
            ...fields,
            companyName: "Cedar Subsidiary",
            registrationNumber: "CW124",
          },
        })
      )
    ).resolves.toMatch(/^REG-/u);
  });

  it.each(["Suspected fraud", "Invalid authority"])(
    "checks retries after %s",
    async (category) => {
      const { first, rep, reference, input } = await registration(
        category.split(" ")[0] ?? "invalid"
      );

      const reject = {
        reference,
        revision: 1,
        confirmed: true,
        action: "reject" as const,
        feedback: {},
        category,
      };

      await expect(run(decideRegistration(first, reject))).resolves.toBeFalsy();
      await expect(
        run(
          decideRegistration(first, { ...reject, summary: "Check authority" })
        )
      ).resolves.toBeTruthy();
      expect(Boolean(await run(saveRegistration(rep, input)))).toBe(
        category === "Invalid authority"
      );
    }
  );
});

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
