import { readFileSync } from "node:fs";

import { createAppLayer } from "@catalyst-v2/core/layers";
import { createExternalRegistrationService } from "@catalyst-v2/core/placements";
import {
  submitVerification,
  enqueueProposal,
  proposalHistory,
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
import { Effect, ManagedRuntime, Option, Schema } from "effect";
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

  it("verifies only the business and keeps the proposal private after claim", async () => {
    const { applicant, first, user } = await fixture("external-host");
    const studentId = BigInt(applicant.userId);

    const company = await db.company.create({
      data: {
        slug: "external-host",
        registeredName: "Cedar Works",
        source: "student_submitted",
        submittedById: studentId,
        institutionId: BigInt(first.scopeId),
        industry: "Design",
        address: "11 Road",
        contactEmail: "cedar@example.org",
        contactPhone: "12345",
        status: "pending_verification",
      },
    });

    const file = await db.file.create({
      data: {
        slug: "acceptance",
        storageKey: "acceptance",
        originalFilename: "proof.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 20n,
        uploadedById: studentId,
      },
    });

    const reference = "private-host";
    await db.externalPlacementRequest.create({
      data: {
        slug: reference,
        studentId,
        companyId: company.id,
        proofOfAcceptanceFileId: file.id,
        positionTitle: "Designer",
        status: "submitted",
        companyReviewStatus: "pending",
      },
    });

    const enqueue = async (business: string) =>
      await db.$transaction(
        async (tx) =>
          await enqueueProposal(tx, applicant, reference, company.id, business)
      );

    await enqueue(fields.business);
    await expect(
      run(updateVerification(first, { reference, action: "claim" }))
    ).resolves.toBeTruthy();

    const decision = {
      reference,
      revision: 1,
      confirmed: true,
      action: "approve" as const,
      feedback: {},
    };

    await expect(
      (async () => [
        await run(decideRegistration(first, decision)),
        await run(
          decideRegistration(first, { ...decision, notes: "Checked registry" })
        ),
        await run(
          decideRegistration(first, {
            ...decision,
            source: "https://registry.gov.ph/123",
          })
        ),
      ])()
    ).resolves.toStrictEqual([false, false, false]);
    await expect(
      run(
        decideRegistration(first, {
          ...decision,
          action: "revision",
          feedback: { business: "Replace image" },
          notes: "Image unclear",
        })
      )
    ).resolves.toBeTruthy();
    await db.externalPlacementRequest.update({
      where: { slug: reference },
      data: { status: "submitted", companyReviewStatus: "pending" },
    });
    await db.company.update({
      where: { id: company.id },
      data: { status: "pending_verification" },
    });
    await enqueue(image(2));
    await run(
      decideRegistration(first, {
        ...decision,
        revision: 2,
        source: "https://registry.gov.ph/123",
        notes: "Checked registry",
        evidence: image(2),
      })
    );

    await expect(
      db.externalPlacementRequest.findUnique({
        where: { slug: reference },
        include: { placement: true },
      })
    ).resolves.toMatchObject({
      companyReviewStatus: "approved",
      status: "submitted",
      reviewedByAdviserId: null,
      placement: null,
    });
    const rep = await user("claimant", "company_representative");
    await db.company.update({
      where: { id: company.id },
      data: { employerUserId: BigInt(rep.userId) },
    });

    const preview = await run(
      registrationPreview(rep, reference, 2, "business")
    );

    const review = await run(registrationReview(rep, reference));

    const versions = await db.registrationVersion.count({
      where: { reference },
    });

    const storedVersions = await db.registrationVersion.findMany({
      where: { reference },
      orderBy: { revision: "asc" },
    });

    const reviews = await db.proposalReview.findMany({
      where: { reference },
      orderBy: { revision: "asc" },
    });

    const notices = await db.notification.findMany({
      where: { recipientId: studentId, subjectSlug: reference },
    });

    const feedback = await run(proposalHistory(applicant, reference));
    const denied = await run(proposalHistory(rep, reference));
    const peer = await user("peer", "student");
    const unrelated = await run(proposalHistory(peer, reference));

    const representatives = await db.companyRepresentative.count({
      where: { companyId: company.id },
    });

    const storedBusiness = storedVersions.map((version) => {
      const decoded = Schema.decodeOption(
        Schema.fromJsonString(Schema.Struct({ business: Schema.String }))
      )(version.payload);

      return Option.isSome(decoded) ? decoded.value.business : "";
    });

    const feedbackText = JSON.stringify(feedback);
    const noticeText = notices.map((notice) => notice.body).join("\n");

    expect({
      preview,
      review,
      versions,
      feedback,
      denied,
      unrelated,
      representatives,
      reviews: reviews.map((row) => ({
        evidenceMatchesOriginal: row.evidence === image(2),
        hasEvidence: row.evidence.length > 0,
        notes: row.notes,
        revision: row.revision,
        source: row.source,
      })),
      storedBusiness,
      feedbackLeaks:
        feedbackText.includes("Checked registry") ||
        feedbackText.includes("registry.gov.ph") ||
        feedbackText.includes("Image unclear"),
      noticeCount: notices.length,
      noticeLeaks:
        noticeText.includes("Checked registry") ||
        noticeText.includes("registry.gov.ph"),
    }).toStrictEqual({
      preview: null,
      review: null,
      versions: 2,
      feedback: [
        "Host submitted",
        "Correct these items and resubmit.\nBusiness evidence: Replace image",
        "Corrections submitted",
        "Host verified. Adviser review is separate.",
      ],
      denied: [],
      unrelated: [],
      representatives: 0,
      reviews: [
        {
          evidenceMatchesOriginal: false,
          hasEvidence: false,
          notes: "Image unclear",
          revision: 1,
          source: "",
        },
        {
          evidenceMatchesOriginal: false,
          hasEvidence: true,
          notes: "Checked registry",
          revision: 2,
          source: "https://registry.gov.ph/123",
        },
      ],
      storedBusiness: [fields.business, image(2)],
      feedbackLeaks: false,
      noticeCount: 2,
      noticeLeaks: false,
    });
  });

  it("reuses a verified company without creating a host verification request", async () => {
    const { applicant, first } = await fixture("verified-host");
    const studentId = BigInt(applicant.userId);

    const company = await db.company.create({
      data: {
        slug: "verified-host",
        registeredName: "Cedar Works",
        source: "employer_registered",
        institutionId: BigInt(first.scopeId),
        industry: "Design",
        address: "11 Road",
        contactEmail: "cedar@example.org",
        contactPhone: "12345",
        status: "verified",
      },
    });

    const file = await db.file.create({
      data: {
        slug: "verified-proof",
        storageKey: "verified-proof",
        originalFilename: "proof.pdf",
        mimeType: "application/pdf",
        sizeBytes: 20n,
        scanStatus: "clean",
        uploadedById: studentId,
      },
    });

    const reference = "verified-proposal";

    await db.externalPlacementRequest.create({
      data: {
        slug: reference,
        studentId,
        companyId: company.id,
        proofOfAcceptanceFileId: file.id,
        positionTitle: "Designer",
        responsibilities: "Design",
        workLocation: "Manila",
        schedule: "Weekdays",
        supervisorName: "Ana Yu",
        supervisorContact: "ana@example.org",
        studentNotes: `ext-meta: ${JSON.stringify({ companyMode: "verified", evidenceVersion: "1", evidenceType: "acceptance_letter", supervisorPosition: "Director" })}`,
        status: "draft",
      },
    });

    const service = createExternalRegistrationService();

    const result = await run(
      service.submitRequest({
        actor: applicant,
        requestId: reference,
        business: "",
      })
    );

    const request = await db.externalPlacementRequest.findUniqueOrThrow({
      where: { slug: reference },
    });

    const verificationCount = await db.verificationRequest.count({
      where: { reference },
    });

    const storedCompany = await db.company.findUniqueOrThrow({
      where: { id: company.id },
    });

    expect({
      companyReviewStatus: request.companyReviewStatus,
      companyStatus: storedCompany.status,
      requestSlug: result.requestSlug,
      status: request.status,
      verificationCount,
    }).toStrictEqual({
      companyReviewStatus: "not_required",
      companyStatus: "verified",
      requestSlug: reference,
      status: "submitted",
      verificationCount: 0,
    });
  });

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
