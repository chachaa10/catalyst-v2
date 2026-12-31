import { readFileSync } from "node:fs";

import {
  getApplication,
  listApplications,
} from "@catalyst-v2/core/applications";
import {
  checkStoredFileAccess,
  openPrivateFile,
} from "@catalyst-v2/core/documents";
import { getActor } from "@catalyst-v2/core/identity";
import { getPosting, listPostings } from "@catalyst-v2/core/internships";
import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  getCompany,
  listCompanies,
  listCompanyPlacements,
} from "@catalyst-v2/core/organizations";
import {
  createExternalRegistrationService,
  getPlacement,
  listPlacements,
} from "@catalyst-v2/core/placements";
import { readReport } from "@catalyst-v2/core/reporting";
import {
  submitVerification,
  checkRecruitmentGate,
  enqueueProposal,
  proposalHistory,
  requestAuthority,
  issueAuthorityEmail,
  decideAuthority,
  authorityDesk,
  authorityReview,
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
import { outcomeOf } from "./harness";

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
  const institution = await db.orm.public.Institution.create({
    slug: prefix,
    name: prefix,
  });

  const institutionId = String(institution.id);

  const user = async <
    R extends "auditor" | "student" | "admin" | "company_representative",
  >(
    key: string,
    role: R
  ) => {
    const slug = `${prefix}-${key}`;

    const row = await db.orm.public.User.create({
      slug,
      email: `${slug}@example.org`,
      name: slug,
      givenName: slug,
      surname: slug,
      institutionId: institution.id,
      status: "active",
      role,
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
    await db.orm.public.VerificationRequest.where({ reference }).updateFirst({
      activityAt: new Date(Date.now() - days * 86_400_000),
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

  it("hides signup drafts and requires the applicant's own recorded search", async () => {
    const { user, queue } = await fixture("private-signup");
    const owner = await user("owner", "company_representative");
    const other = await user("other", "company_representative");
    await db.orm.public.Company.create({
      slug: "private-cedar",
      institutionId: BigInt(owner.scopeId),
      employerUserId: BigInt(owner.userId),
      registeredName: fields.companyName,
      industry: fields.industry,
      address: fields.address,
      contactEmail: fields.contactEmail,
      contactPhone: fields.contactPhone,
      source: "employer_registered",
      status: "draft",
    });
    const before = await queue();
    const matches = await run(registrationDesk(other, "Cedar"));
    expect(matches?.candidates).toStrictEqual([]);
    await run(saveRegistration(owner, { draft: true, fields }));
    await expect(
      run(saveRegistration(owner, { search: "Cedar", declared: true, fields }))
    ).resolves.toBeNull();
    await expect(queue()).resolves.toStrictEqual(before);
  });

  it("transfers authority from a private signup draft and permits only one successor", async () => {
    const { first, second, admin, user } = await fixture("transfer");
    const outgoing = await user("old", "company_representative");
    const incoming = await user("new", "company_representative");
    const rival = await user("rival", "company_representative");

    const company = {
      institutionId: BigInt(first.scopeId),
      registeredName: fields.companyName,
      industry: fields.industry,
      address: fields.address,
      contactEmail: fields.contactEmail,
      contactPhone: fields.contactPhone,
      source: "employer_registered" as const,
    };

    const host = await db.orm.public.Company.create({
      ...company,
      slug: "transfer-host",
      status: "verified",
      employerUserId: BigInt(outgoing.userId),
    });

    await db.orm.public.Company.create({
      ...company,
      slug: "transfer-private",
      employerUserId: BigInt(incoming.userId),
    });

    const input = {
      company: host.slug,
      evidence: fields.authority,
      reason: "New director",
      field: "authority" as const,
      value: "",
    };

    await expect(
      run(requestAuthority(incoming, { ...input, reason: "" }))
    ).resolves.toBeNull();

    const refs = await Promise.all(
      [incoming, rival].map(
        async (actor) => (await run(requestAuthority(actor, input))) ?? ""
      )
    );

    await Promise.all(
      refs.map(async (reference) => {
        await expect(
          run(updateVerification(first, { reference, action: "claim" }))
        ).resolves.toBeTruthy();
        await expect(
          run(authorityReview(second, reference))
        ).resolves.toBeNull();
        await expect(
          run(authorityReview(first, reference))
        ).resolves.toMatchObject({
          reason: input.reason,
        });
        await expect(
          run(updateVerification(first, { reference, action: "approve" }))
        ).resolves.toBeFalsy();
        await expect(
          run(decideAuthority(admin, reference, "approve", "Checked"))
        ).resolves.toBeFalsy();
      })
    );

    const current = async () => {
      const row = await db.orm.public.Company.where({
        id: host.id,
      }).firstOrThrow();

      return row.employerUserId;
    };

    await expect(current()).resolves.toBe(BigInt(outgoing.userId));

    const results = await Promise.all(
      refs.map(
        async (reference) =>
          await run(decideAuthority(first, reference, "approve", "Checked"))
      )
    );

    expect(results.filter(Boolean)).toHaveLength(1);
    await expect(current()).resolves.toBe(
      BigInt(results[0] === true ? incoming.userId : rival.userId)
    );
  });

  it("binds account email proof to the applicant and proposed address before review", async () => {
    const { first, user } = await fixture("account-proof");
    const actor = await user("rep", "company_representative");
    const applicantId = BigInt(actor.userId);

    const host = await db.orm.public.Company.create({
      slug: "account-proof-host",
      institutionId: BigInt(first.scopeId),
      registeredName: fields.companyName,
      industry: fields.industry,
      address: fields.address,
      contactEmail: fields.contactEmail,
      contactPhone: fields.contactPhone,
      source: "employer_registered",
      status: "verified",
      employerUserId: applicantId,
    });

    const input = {
      company: host.slug,
      field: "email",
      value: "new-account@example.org",
      reason: "New mailbox",
      evidence: fields.authority,
    };

    await expect(run(requestAuthority(actor, input))).resolves.toBeNull();
    const code = await run(issueAuthorityEmail(actor, input.value));
    const proof = code ?? "";
    await expect(
      run(
        requestAuthority(actor, { ...input, value: "other@example.org", proof })
      )
    ).resolves.toBeNull();

    const reference =
      (await run(requestAuthority(actor, { ...input, proof }))) ?? "";

    await expect(
      run(requestAuthority(actor, { ...input, proof }))
    ).resolves.toBeNull();

    const account = async () =>
      await db.orm.public.User.where({ id: applicantId }).firstOrThrow();

    await expect(account()).resolves.toMatchObject({
      email: "account-proof-rep@example.org",
    });
    await run(updateVerification(first, { reference, action: "claim" }));
    await run(decideAuthority(first, reference, "approve", "Verified"));
    await expect(account()).resolves.toMatchObject({
      email: input.value,
      emailVerified: true,
    });
  });

  it("verifies only the business and keeps the proposal private after claim", async () => {
    const { applicant, first, user } = await fixture("external-host");
    const studentId = BigInt(applicant.userId);

    const company = await db.orm.public.Company.create({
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
    });

    const file = await db.orm.public.File.create({
      slug: "acceptance",
      storageKey: "acceptance",
      originalFilename: "proof.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 20n,
      uploadedById: studentId,
    });

    const reference = "private-host";
    await db.orm.public.ExternalPlacementRequest.create({
      slug: reference,
      studentId,
      companyId: company.id,
      proofOfAcceptanceFileId: file.id,
      positionTitle: "Designer",
      status: "submitted",
      companyReviewStatus: "pending",
    });

    const enqueue = async (business: string) =>
      await run(enqueueProposal(applicant, reference, company.id, business));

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
    await db.orm.public.ExternalPlacementRequest.where({
      slug: reference,
    }).updateFirst({ status: "submitted", companyReviewStatus: "pending" });
    await db.orm.public.Company.where({ id: company.id }).updateFirst({
      status: "pending_verification",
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
      db.orm.public.ExternalPlacementRequest.where({ slug: reference })
        .include("placement")
        .first()
    ).resolves.toMatchObject({
      companyReviewStatus: "approved",
      status: "submitted",
      reviewedByAdviserId: null,
      placement: null,
    });
    const rep = await user("claimant", "company_representative");
    await db.orm.public.Company.where({ id: company.id }).updateFirst({
      employerUserId: BigInt(rep.userId),
    });

    const preview = await run(
      registrationPreview(rep, reference, 2, "business")
    );

    const review = await run(registrationReview(rep, reference));

    const versions = await db.orm.public.RegistrationVersion.where({
      reference,
    })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    const storedVersions = await db.orm.public.RegistrationVersion.where({
      reference,
    })
      .orderBy((x) => x.revision.asc())
      .all();

    const reviews = await db.orm.public.ProposalReview.where({ reference })
      .orderBy((x) => x.revision.asc())
      .all();

    const notices = await db.orm.public.Notification.where({
      recipientId: studentId,
      subjectSlug: reference,
    }).all();

    const feedback = await run(proposalHistory(applicant, reference));
    const denied = await run(proposalHistory(rep, reference));
    const peer = await user("peer", "student");
    const unrelated = await run(proposalHistory(peer, reference));

    const representatives = await db.orm.public.CompanyRepresentative.where({
      companyId: company.id,
    })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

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

    const company = await db.orm.public.Company.create({
      slug: "verified-host",
      registeredName: "Cedar Works",
      source: "employer_registered",
      institutionId: BigInt(first.scopeId),
      industry: "Design",
      address: "11 Road",
      contactEmail: "cedar@example.org",
      contactPhone: "12345",
      status: "verified",
    });

    const file = await db.orm.public.File.create({
      slug: "verified-proof",
      storageKey: "verified-proof",
      originalFilename: "proof.pdf",
      mimeType: "application/pdf",
      sizeBytes: 20n,
      scanStatus: "clean",
      uploadedById: studentId,
    });

    const reference = "verified-proposal";

    await db.orm.public.ExternalPlacementRequest.create({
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
    });

    const service = createExternalRegistrationService();

    const result = await run(
      service.submitRequest({
        actor: applicant,
        requestId: reference,
        business: "",
      })
    );

    const request = await db.orm.public.ExternalPlacementRequest.where({
      slug: reference,
    }).firstOrThrow();

    const verificationCount = await db.orm.public.VerificationRequest.where({
      reference,
    })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    const storedCompany = await db.orm.public.Company.where({
      id: company.id,
    }).firstOrThrow();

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
    await db.orm.public.VerificationRequest.where({ reference }).updateFirst({
      missing: ["authority"],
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
      db.orm.public.Company.where({
        status: "verified",
        institutionId: BigInt(first.scopeId),
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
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

    const notices = await db.orm.public.Notification.where({
      recipientId: BigInt(rep.userId),
      subjectSlug: reference,
    }).all();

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
    await db.orm.public.VerificationRequest.where({ reference }).updateFirst({
      activityAt: new Date(0),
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
      db.orm.public.RegistrationVersion.where({ reference })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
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

    const row = await db.orm.public.Company.where({
      employerUserId: BigInt(rep.userId),
    })
      .include("companyRepresentatives")
      .firstOrThrow();

    expect(row.status).toBe("verified");
    expect(
      row.companyRepresentatives[0]?.isAuthorizedRepresentative
    ).toBeTruthy();
    await expect(
      db.orm.public.CompanyBranch.where({ companyId: row.id })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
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

const authorityEvidence = image(1);

interface HostOverrides {
  address?: string;
  employerUserId?: bigint | null;
  registeredName?: string;
  slug?: string;
  status?: "draft" | "verified";
}

const createHost = async (
  prefix: string,
  institutionId: bigint,
  overrides: HostOverrides = {}
) =>
  await db.orm.public.Company.create({
    address: overrides.address ?? "Old Address",
    contactEmail: `${prefix}-host@example.org`,
    contactPhone: "12345",
    employerUserId: overrides.employerUserId ?? null,
    industry: "Retail",
    institutionId,
    registeredName: overrides.registeredName ?? "Host Company",
    slug: overrides.slug ?? `${prefix}-host`,
    source: "employer_registered",
    status: overrides.status ?? "verified",
  });

const addRepresentative = async (input: {
  authorized?: boolean;
  companyId: bigint;
  email: string;
  fullName: string;
  key: string;
  userId: bigint;
}) =>
  await db.orm.public.CompanyRepresentative.create({
    companyId: input.companyId,
    email: input.email,
    fullName: input.fullName,
    isAuthorizedRepresentative: input.authorized ?? true,
    slug: input.key,
    status: "active",
    userId: input.userId,
  });

const createAcademicBase = async (institutionId: bigint, prefix: string) => {
  const term = await db.orm.public.AcademicTerm.create({
    academicYear: "2026-2027",
    code: `${prefix}-term`,
    endDate: "2026-12-18",
    institutionId,
    name: "First Semester",
    semester: "first",
    slug: `${prefix}-term`,
    startDate: "2026-08-16",
    status: "active",
  });

  const program = await db.orm.public.Program.create({
    abbreviation: "BSIT",
    institutionId,
    name: "BS Information Technology",
    ojtStartYear: 3,
    requiredHoursDefault: 300,
    slug: `${prefix}-program`,
    totalYearLevels: 4,
  });

  const section = await db.orm.public.Section.create({
    generatedName: "BSIT 3-A",
    programId: program.id,
    sectionIdentifier: "A",
    slug: `${prefix}-section`,
    termId: term.id,
    yearLevel: 3,
  });

  return { program, section, term };
};

const createStudent = async (
  prefix: string,
  institutionId: bigint,
  label: string
) => {
  const user = await db.orm.public.User.create({
    email: `${prefix}-${label}@example.org`,
    givenName: label,
    institutionId,
    name: `${label} Student`,
    role: "student",
    slug: `${prefix}-${label}`,
    status: "active",
    surname: "Student",
  });

  await db.orm.public.StudentProfile.create({
    studentId: `2026${String(user.id).padStart(4, "0")}`,
    userId: user.id,
  });

  return user;
};

const createEnrollment = async (
  prefix: string,
  studentId: bigint,
  base: Awaited<ReturnType<typeof createAcademicBase>>
) =>
  await db.orm.public.Enrollment.create({
    programId: base.program.id,
    sectionId: base.section.id,
    slug: `${prefix}-enrollment`,
    studentId,
    termId: base.term.id,
    yearLevel: 3,
  });

const companyById = async (id: bigint) =>
  await db.orm.public.Company.where({ id }).firstOrThrow();

const userById = async (id: bigint) =>
  await db.orm.public.User.where({ id }).firstOrThrow();

const representativeFor = async (companyId: bigint, userId: bigint) =>
  await db.orm.public.CompanyRepresentative.where({
    companyId,
    userId,
  }).firstOrThrow();

const actorFor = async (userId: string) => {
  const actor = await run(getActor({ userId }));

  if (actor === null) {
    throw new Error("The test account has no active actor.");
  }

  return actor;
};

describe("claims, protected changes and replacement", () => {
  it("keeps approved protected values live, verifies email changes and applies only after approval", async () => {
    const { first, second, admin, user } = await fixture("protected");
    const rep = await user("rep", "company_representative");
    await user("other", "company_representative");
    const repId = BigInt(rep.userId);
    const institutionId = BigInt(first.scopeId);

    const host = await createHost("protected", institutionId, {
      employerUserId: repId,
    });

    await addRepresentative({
      companyId: host.id,
      email: "protected-rep@example.org",
      fullName: "Old Rep",
      key: "protected-rep-row",
      userId: repId,
    });

    const desk = await run(authorityDesk(rep, ""));

    const addressRef =
      (await run(
        requestAuthority(rep, {
          company: host.slug,
          evidence: authorityEvidence,
          field: "address",
          reason: "Moved office",
          value: "New Address",
        })
      )) ?? "";

    const companyBefore = await companyById(host.id);

    const earlyDecision = await run(
      decideAuthority(first, addressRef, "approve", "Too early")
    );

    const claim = await run(
      updateVerification(first, { reference: addressRef, action: "claim" })
    );

    const otherReview = await run(authorityReview(second, addressRef));
    const review = await run(authorityReview(first, addressRef));

    const adminDecision = await run(
      decideAuthority(admin, addressRef, "approve", "No authority")
    );

    const selfDecision = await run(
      decideAuthority(rep, addressRef, "approve", "Self approval")
    );

    const addressDecision = await run(
      decideAuthority(first, addressRef, "approve", "Address confirmed")
    );

    const companyAfter = await companyById(host.id);

    const nameRef =
      (await run(
        requestAuthority(rep, {
          company: host.slug,
          evidence: authorityEvidence,
          field: "fullName",
          reason: "Corrected legal name",
          value: "New Rep Name",
        })
      )) ?? "";

    await run(
      updateVerification(first, { reference: nameRef, action: "claim" })
    );
    const userBeforeName = await userById(repId);
    await run(decideAuthority(first, nameRef, "approve", "Name confirmed"));
    const userAfterName = await userById(repId);
    const repAfterName = await representativeFor(host.id, repId);

    await db.orm.public.Session.create({
      expiresAt: new Date(Date.now() + 86_400_000),
      token: "protected-run-session",
      userId: repId,
    });

    const takenCode = await run(
      issueAuthorityEmail(rep, "protected-other@example.org")
    );

    const proof =
      (await run(issueAuthorityEmail(rep, "protected-new@example.org"))) ?? "";

    const emailInput = {
      company: host.slug,
      evidence: authorityEvidence,
      field: "email",
      reason: "New mailbox",
      value: "protected-new@example.org",
    };

    const wrongProof = await run(
      requestAuthority(rep, { ...emailInput, proof: "wrong" })
    );

    const emailRef =
      (await run(requestAuthority(rep, { ...emailInput, proof }))) ?? "";

    const userBeforeEmail = await userById(repId);
    await run(
      updateVerification(first, { reference: emailRef, action: "claim" })
    );

    const emailDecision = await run(
      decideAuthority(first, emailRef, "approve", "Ownership verified")
    );

    const userAfterEmail = await userById(repId);
    const repAfterEmail = await representativeFor(host.id, repId);

    const sessions = await db.orm.public.Session.where({ userId: repId })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    expect({
      addressDecision,
      addressRef: Boolean(addressRef),
      adminDecision,
      claim,
      companyAfter: companyAfter.address,
      companyBefore: companyBefore.address,
      desk,
      earlyDecision,
      emailDecision,
      emailRef: Boolean(emailRef),
      otherReview,
      repAfterEmail: repAfterEmail.email,
      repAfterName: repAfterName.fullName,
      review: review ? { ...review, evidence: Boolean(review.evidence) } : null,
      selfDecision,
      sessions,
      takenCode,
      userAfterEmail: {
        email: userAfterEmail.email,
        emailVerified: userAfterEmail.emailVerified,
      },
      userAfterName: userAfterName.name,
      userBeforeEmail: userBeforeEmail.email,
      userBeforeName: userBeforeName.name,
      wrongProof,
    }).toStrictEqual({
      addressDecision: true,
      addressRef: true,
      adminDecision: false,
      claim: true,
      companyAfter: "New Address",
      companyBefore: "Old Address",
      desk: [
        {
          own: true,
          registeredName: "Host Company",
          slug: host.slug,
          address: "Old Address",
          represented: true,
        },
      ],
      earlyDecision: false,
      emailDecision: true,
      emailRef: true,
      otherReview: null,
      repAfterEmail: "protected-new@example.org",
      repAfterName: "New Rep Name",
      review: {
        applicant: "protected-rep",
        company: "Host Company",
        evidence: true,
        field: "address",
        from: "Old Address",
        kind: "change",
        reason: "Moved office",
        value: "New Address",
      },
      selfDecision: false,
      sessions: 0,
      takenCode: null,
      userAfterEmail: {
        email: "protected-new@example.org",
        emailVerified: true,
      },
      userAfterName: "New Rep Name",
      userBeforeEmail: "protected-rep@example.org",
      userBeforeName: "protected-rep",
      wrongProof: null,
    });
  });

  it("lets students propose supported corrections for unrepresented hosts only", async () => {
    const { first, user } = await fixture("student-change");
    const student = await user("student", "student");
    const rep = await user("rep", "company_representative");
    const studentId = BigInt(student.userId);
    const institutionId = BigInt(first.scopeId);
    const host = await createHost("student-change", institutionId);

    const represented = await createHost("student-change", institutionId, {
      employerUserId: BigInt(rep.userId),
      registeredName: "Represented Host",
      slug: "student-change-represented",
    });

    await createHost("student-change", institutionId, {
      registeredName: "Host Draft",
      slug: "student-change-draft",
      status: "draft",
    });

    const emptyMatches = await run(authorityDesk(student, ""));
    const matches = await run(authorityDesk(student, "Host"));

    const representedMatches = await run(
      authorityDesk(student, "Represented Host")
    );

    const input = {
      company: host.slug,
      evidence: authorityEvidence,
      field: "address",
      reason: "Wrong street",
      value: "Corrected Street",
    };

    const wrongField = await run(
      requestAuthority(student, { ...input, field: "fullName" })
    );

    const representedAttempt = await run(
      requestAuthority(student, { ...input, company: represented.slug })
    );

    const reference = (await run(requestAuthority(student, input))) ?? "";
    const companyBefore = await companyById(host.id);
    await run(updateVerification(first, { reference, action: "claim" }));
    const review = await run(authorityReview(first, reference));

    const approved = await run(
      decideAuthority(first, reference, "approve", "Street confirmed")
    );

    const companyAfter = await companyById(host.id);

    const rejected =
      (await run(
        requestAuthority(student, {
          ...input,
          field: "registeredName",
          value: "Changed Host Name",
        })
      )) ?? "";

    await run(
      updateVerification(first, { reference: rejected, action: "claim" })
    );

    const rejectedResult = await run(
      decideAuthority(
        first,
        rejected,
        "reject",
        "Registry mismatch",
        "Unverifiable business"
      )
    );

    const companyAfterReject = await companyById(host.id);

    const noticeCount = await db.orm.public.Notification.where({
      recipientId: studentId,
      subjectSlug: rejected,
    })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    expect({
      approved,
      companyAfter: companyAfter.address,
      companyAfterReject: companyAfterReject.registeredName,
      companyBefore: companyBefore.address,
      emptyMatches,
      matches: matches?.map((row) => ({
        represented: row.represented,
        slug: row.slug,
      })),
      noticeCount,
      reference: Boolean(reference),
      rejectedResult,
      representedAttempt,
      representedMatches,
      review: review ? { ...review, evidence: Boolean(review.evidence) } : null,
      wrongField,
    }).toStrictEqual({
      approved: true,
      companyAfter: "Corrected Street",
      companyAfterReject: "Host Company",
      companyBefore: "Old Address",
      emptyMatches: [],
      matches: [{ represented: false, slug: host.slug }],
      noticeCount: 1,
      reference: true,
      rejectedResult: true,
      representedAttempt: null,
      representedMatches: [],
      review: {
        applicant: "student-change-student",
        company: "Host Company",
        evidence: true,
        field: "address",
        from: "Old Address",
        kind: "change",
        reason: "Wrong street",
        value: "Corrected Street",
      },
      wrongField: null,
    });
  });

  it("lets a signup draft owner claim a verified host without exposing private drafts", async () => {
    const { first, user } = await fixture("draft-claim");
    const owner = await user("owner", "company_representative");
    const other = await user("other", "company_representative");
    const ownerId = BigInt(owner.userId);
    const institutionId = BigInt(owner.scopeId);

    const draft = await createHost("draft-claim", institutionId, {
      employerUserId: ownerId,
      registeredName: "Private Draft",
      slug: "draft-claim-private",
      status: "draft",
    });

    await addRepresentative({
      authorized: false,
      companyId: draft.id,
      email: "draft-owner@example.org",
      fullName: "Draft Owner",
      key: "draft-claim-rep",
      userId: ownerId,
    });

    const host = await createHost("draft-claim", institutionId, {
      registeredName: "Target Host",
      slug: "draft-claim-target",
    });

    const otherSearch = await run(authorityDesk(other, "Private Draft"));
    const ownerSearch = await run(authorityDesk(owner, "Target Host"));

    const reference =
      (await run(
        requestAuthority(owner, {
          company: host.slug,
          evidence: authorityEvidence,
          field: "authority",
          reason: "",
          value: "",
        })
      )) ?? "";

    await run(updateVerification(first, { reference, action: "claim" }));

    const approved = await run(
      decideAuthority(first, reference, "approve", "Authority checked")
    );

    const hostAfter = await companyById(host.id);
    const draftAfter = await companyById(draft.id);

    const activeRepresentatives =
      await db.orm.public.CompanyRepresentative.where({
        companyId: host.id,
        isAuthorizedRepresentative: true,
        status: "active",
        userId: ownerId,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

    const ownedCompanies = await db.orm.public.Company.where({
      employerUserId: ownerId,
    })
      .where((x) => x.status.neq("draft"))
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    const gate = await run(
      checkRecruitmentGate({ companyId: host.slug, userId: owner.userId })
    );

    expect({
      activeRepresentatives,
      approved,
      draftEmployer: draftAfter.employerUserId,
      gate,
      hostEmployer: hostAfter.employerUserId,
      hostStatus: hostAfter.status,
      otherSearch,
      ownedCompanies,
      ownerSearch: ownerSearch?.map((row) => ({
        own: row.own,
        slug: row.slug,
      })),
      reference: Boolean(reference),
    }).toStrictEqual({
      activeRepresentatives: 1,
      approved: true,
      draftEmployer: null,
      gate: { allowed: true, code: "allowed" },
      hostEmployer: ownerId,
      hostStatus: "verified",
      otherSearch: [],
      ownedCompanies: 1,
      ownerSearch: [{ own: false, slug: host.slug }],
      reference: true,
    });
  });

  it("notifies the outgoing representative, keeps access pending approval and revokes former access after replacement", async () => {
    const { first, second, admin, user } = await fixture("replace-access");
    const outgoing = await user("outgoing", "company_representative");
    const incoming = await user("incoming", "company_representative");
    const outgoingId = BigInt(outgoing.userId);
    const incomingId = BigInt(incoming.userId);
    const institutionId = BigInt(outgoing.scopeId);
    const prefix = "replace-access";

    const host = await createHost(prefix, institutionId, {
      employerUserId: outgoingId,
      registeredName: "Replace Host",
    });

    const draft = await createHost(prefix, institutionId, {
      employerUserId: incomingId,
      registeredName: "Incoming Draft",
      slug: "replace-access-draft",
      status: "draft",
    });

    await addRepresentative({
      companyId: host.id,
      email: "replace-outgoing@example.org",
      fullName: "Outgoing Rep",
      key: "replace-outgoing-row",
      userId: outgoingId,
    });
    await addRepresentative({
      authorized: false,
      companyId: draft.id,
      email: "replace-incoming@example.org",
      fullName: "Incoming Rep",
      key: "replace-incoming-draft-row",
      userId: incomingId,
    });
    const base = await createAcademicBase(institutionId, prefix);
    const student = await createStudent(prefix, institutionId, "internal");
    const enrollment = await createEnrollment(prefix, student.id, base);

    const externalStudent = await createStudent(
      prefix,
      institutionId,
      "external"
    );

    const externalEnrollment = await createEnrollment(
      `${prefix}-external`,
      externalStudent.id,
      base
    );

    const posting = await db.orm.public.Posting.create({
      availableSlots: 2,
      companyId: host.id,
      createdById: outgoingId,
      deadline: "2026-12-31",
      description: "Build systems",
      location: "Manila",
      positionTitle: "OJT Developer",
      publishedAt: new Date("2026-09-01"),
      slug: "replace-access-posting",
      status: "published",
      workArrangement: "onsite",
    });

    const application = await db.orm.public.Application.create({
      decidedAt: new Date("2026-09-02"),
      decidedById: outgoingId,
      enrollmentId: enrollment.id,
      postingId: posting.id,
      slug: "replace-access-application",
      status: "under_review",
      studentId: student.id,
    });

    const internalPlacement = await db.orm.public.Placement.create({
      applicationId: application.id,
      companyId: host.id,
      confirmedAt: new Date("2026-08-20"),
      enrollmentId: enrollment.id,
      officialStartDate: "2026-08-17",
      positionTitle: "OJT Intern",
      postingId: posting.id,
      programId: base.program.id,
      requiredHoursSnapshot: 300,
      sectionId: base.section.id,
      slug: "replace-access-internal",
      source: "internal",
      status: "active",
      studentId: student.id,
    });

    const externalPlacement = await db.orm.public.Placement.create({
      companyId: host.id,
      confirmedAt: new Date("2026-08-21"),
      enrollmentId: externalEnrollment.id,
      officialStartDate: "2026-08-18",
      positionTitle: "External Intern",
      programId: base.program.id,
      requiredHoursSnapshot: 300,
      sectionId: base.section.id,
      slug: "replace-access-external",
      source: "external",
      status: "active",
      studentId: externalStudent.id,
    });

    const file = await db.orm.public.File.create({
      mimeType: "image/jpeg",
      originalFilename: "company-document.jpg",
      scanStatus: "clean",
      sizeBytes: 10n,
      slug: "replace-access-file",
      storageKey: `files/2026/12/${crypto.randomUUID()}`,
      uploadedById: outgoingId,
    });

    await db.orm.public.CompanyDocument.create({
      companyId: host.id,
      documentType: "registration",
      fileId: file.id,
      slug: "replace-access-company-document",
      status: "accepted",
    });
    await db.orm.public.Session.create({
      expiresAt: new Date(Date.now() + 86_400_000),
      token: "replace-access-outgoing-session",
      userId: outgoingId,
    });

    const noReason = await run(
      requestAuthority(incoming, {
        company: host.slug,
        evidence: authorityEvidence,
        field: "authority",
        reason: "",
        value: "",
      })
    );

    const badEvidence = await run(
      requestAuthority(incoming, {
        company: host.slug,
        evidence: "not-an-image",
        field: "authority",
        reason: "Succession plan",
        value: "",
      })
    );

    const reference =
      (await run(
        requestAuthority(incoming, {
          company: host.slug,
          evidence: authorityEvidence,
          field: "authority",
          reason: "Succession plan",
          value: "",
        })
      )) ?? "";

    const submissionNotices = await db.orm.public.Notification.where({
      subjectSlug: reference,
    }).all();

    const oldActor = await actorFor(outgoing.userId);
    const newActorBefore = await actorFor(incoming.userId);

    const postingsBefore = await run(
      listPostings({ actor: oldActor, scope: "all", search: "" })
    );

    const applicationsBefore = await run(
      listApplications({ actor: oldActor, search: "" })
    );

    const placementsBefore = await run(
      listPlacements({ actor: oldActor, search: "" })
    );

    const companyPlacementsBefore = await run(
      listCompanyPlacements({ actor: oldActor, search: "" })
    );

    const companyBefore = await run(
      getCompany({ actor: oldActor, companyId: host.slug })
    );

    const fileBefore = await run(
      outcomeOf(openPrivateFile({ actor: oldActor, documentId: file.slug }))
    );

    const hostBefore = await companyById(host.id);

    const claim = await run(
      updateVerification(first, { reference, action: "claim" })
    );

    const otherReview = await run(authorityReview(second, reference));
    const review = await run(authorityReview(first, reference));

    const adminDecision = await run(
      decideAuthority(admin, reference, "approve", "Admin cannot decide")
    );

    const outgoingDecision = await run(
      decideAuthority(outgoing, reference, "approve", "Outgoing cannot decide")
    );

    const wrongAuditorDecision = await run(
      decideAuthority(second, reference, "approve", "Wrong Auditor")
    );

    const approval = await run(
      decideAuthority(first, reference, "approve", "Successor approved")
    );

    const hostAfter = await companyById(host.id);
    const draftAfter = await companyById(draft.id);

    const sessionsAfter = await db.orm.public.Session.where({
      userId: outgoingId,
    })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    const activeRepresentatives =
      await db.orm.public.CompanyRepresentative.where({
        companyId: host.id,
        isAuthorizedRepresentative: true,
        status: "active",
      }).all();

    const outgoingRepresentative = await representativeFor(host.id, outgoingId);

    const notices = await db.orm.public.Notification.where({
      subjectSlug: reference,
    }).all();

    const oldAfter = await actorFor(outgoing.userId);
    const newAfter = await actorFor(incoming.userId);

    const reportResult = await run(
      readReport({ actor: newAfter, filter: {}, slug: "company-engagement" })
    );

    const oldReport = await run(
      outcomeOf(
        readReport({ actor: oldAfter, filter: {}, slug: "company-engagement" })
      )
    );

    const oldCompanies = await run(
      listCompanies({ actor: oldAfter, search: "" })
    );

    const oldPostings = await run(
      listPostings({ actor: oldAfter, scope: "all", search: "" })
    );

    const oldApplications = await run(
      listApplications({ actor: oldAfter, search: "" })
    );

    const oldPlacements = await run(
      listPlacements({ actor: oldAfter, search: "" })
    );

    const oldCompanyOutcome = await run(
      outcomeOf(getCompany({ actor: oldAfter, companyId: host.slug }))
    );

    const oldApplicationOutcome = await run(
      outcomeOf(
        getApplication({ actor: oldAfter, applicationId: application.slug })
      )
    );

    const oldPlacementOutcome = await run(
      outcomeOf(
        getPlacement({ actor: oldAfter, placementId: internalPlacement.slug })
      )
    );

    const oldCompanyPlacementsOutcome = await run(
      outcomeOf(listCompanyPlacements({ actor: oldAfter, search: "" }))
    );

    const oldFileOutcome = await run(
      outcomeOf(openPrivateFile({ actor: oldAfter, documentId: file.slug }))
    );

    const newPostings = await run(
      listPostings({ actor: newAfter, scope: "all", search: "" })
    );

    const newApplications = await run(
      listApplications({ actor: newAfter, search: "" })
    );

    const newPlacements = await run(
      listPlacements({ actor: newAfter, search: "" })
    );

    const newCompanyPlacements = await run(
      listCompanyPlacements({ actor: newAfter, search: "" })
    );

    const companyAfter = await run(
      getCompany({ actor: newAfter, companyId: host.slug })
    );

    const listedCompanies = await run(
      listCompanies({ actor: newAfter, search: "" })
    );

    const newPosting = await run(
      getPosting({ actor: newAfter, postingId: posting.slug })
    );

    const newApplication = await run(
      getApplication({ actor: newAfter, applicationId: application.slug })
    );

    const externalOutcome = await run(
      outcomeOf(
        getPlacement({ actor: newAfter, placementId: externalPlacement.slug })
      )
    );

    const internalOutcome = await run(
      outcomeOf(
        getPlacement({ actor: newAfter, placementId: internalPlacement.slug })
      )
    );

    const newFileOutcome = await run(
      outcomeOf(openPrivateFile({ actor: newAfter, documentId: file.slug }))
    );

    const oldFileAccess = await run(
      checkStoredFileAccess({ actor: oldAfter, storageKey: file.storageKey })
    );

    const newFileAccess = await run(
      checkStoredFileAccess({ actor: newAfter, storageKey: file.storageKey })
    );

    const postingAfter = await db.orm.public.Posting.where({
      id: posting.id,
    }).firstOrThrow();

    const applicationAfter = await db.orm.public.Application.where({
      id: application.id,
    }).firstOrThrow();

    const externalAfter = await db.orm.public.Placement.where({
      id: externalPlacement.id,
    }).firstOrThrow();

    const outgoingNotices = notices.filter(
      (row) => row.recipientId === outgoingId
    );

    const incomingNotices = notices.filter(
      (row) => row.recipientId === incomingId
    );

    const submissionRecipients = submissionNotices.map(
      (row) => row.recipientId
    );

    expect({
      companyAfter: companyAfter.activePlacements,
      draftEmployer: draftAfter.employerUserId,
      hostBefore: hostBefore.employerUserId,
      hostAfter: hostAfter.employerUserId,
      listedCompanies: listedCompanies.map((row) => ({
        activePlacements: row.activePlacements,
        id: row.id,
        name: row.name,
      })),
      newFileAccess,
      newFileOutcome: newFileOutcome.code,
      newPlacementOutcome: internalOutcome.code,
      newPosting: newPosting.id,
      newApplication: newApplication.applicationId,
      oldCompanies,
      oldPostings,
      oldApplications,
      oldPlacements,
      oldCompanyOutcome: oldCompanyOutcome.code,
      oldApplicationOutcome: oldApplicationOutcome.code,
      oldPlacementOutcome: oldPlacementOutcome.code,
      oldCompanyPlacementsOutcome: oldCompanyPlacementsOutcome.code,
      oldFileAccess,
      oldFileOutcome: oldFileOutcome.code,
      externalOutcome: externalOutcome.code,
      externalAfter: {
        companyId: externalAfter.companyId,
        source: externalAfter.source,
        status: externalAfter.status,
      },
    }).toStrictEqual({
      companyAfter: 1,
      draftEmployer: null,
      hostBefore: outgoingId,
      hostAfter: incomingId,
      listedCompanies: [
        { activePlacements: 1, id: host.slug, name: "Replace Host" },
      ],
      newFileAccess: true,
      newFileOutcome: "ok",
      newPlacementOutcome: "ok",
      newPosting: posting.slug,
      newApplication: application.slug,
      oldCompanies: [],
      oldPostings: [],
      oldApplications: [],
      oldPlacements: [],
      oldCompanyOutcome: "NOT_FOUND",
      oldApplicationOutcome: "NOT_FOUND",
      oldPlacementOutcome: "NOT_FOUND",
      oldCompanyPlacementsOutcome: "FORBIDDEN",
      oldFileAccess: false,
      oldFileOutcome: "FORBIDDEN",
      externalOutcome: "NOT_FOUND",
      externalAfter: {
        companyId: host.id,
        source: "external",
        status: "active",
      },
    });

    expect({
      activeRepresentatives: activeRepresentatives.map((row) => row.userId),
      adminDecision,
      approval,
      claim,
      fileBefore: fileBefore.code,
      newApplications: newApplications.map((row) => row.applicationId),
      newCompanyPlacements: newCompanyPlacements.map((row) => row.id),
      newPlacements: newPlacements.map((row) => row.id),
      newPostings: newPostings.map((row) => row.id),
      noReason,
      badEvidence,
      notices: {
        incoming: incomingNotices.map((row) => row.title),
        outgoing: outgoingNotices.map((row) => row.title),
        bodiesSafe: notices.every(
          (row) =>
            (row.body ?? "").length < 500 &&
            !(row.body ?? "").includes("data:image")
        ),
      },
      otherReview,
      outgoingDecision,
      outgoingRepresentative: outgoingRepresentative.status,
      outgoingScopeAfter: oldAfter.scopeId,
      outgoingScopeBefore: oldActor.scopeId,
      reportOldDenied: oldReport.code !== "ok",
      reportInternalOnly:
        reportResult.kind === "table"
          ? JSON.stringify(reportResult.rows).includes('"placements":1')
          : false,
      reportRows: reportResult.rowCount,
      incomingScopeAfter: newAfter.scopeId,
      incomingScopeBefore: newActorBefore.scopeId,
      postingAuthor: postingAfter.createdById,
      applicationAuthor: applicationAfter.decidedById,
      reference: Boolean(reference),
      review: review ? { ...review, evidence: Boolean(review.evidence) } : null,
      sessionsAfter,
      submissionRecipients,
      submissionSafe: submissionNotices.every(
        (row) => (row.body ?? "").length < 500
      ),
      wrongAuditorDecision,
      companyPlacementsBefore: companyPlacementsBefore.map((row) => row.id),
      companyBefore: companyBefore.activePlacements,
      applicationsBefore: applicationsBefore.map((row) => row.applicationId),
      placementsBefore: placementsBefore.map((row) => row.id),
      postingsBefore: postingsBefore.map((row) => row.id),
    }).toStrictEqual({
      activeRepresentatives: [incomingId],
      adminDecision: false,
      approval: true,
      claim: true,
      fileBefore: "ok",
      newApplications: [application.slug],
      newCompanyPlacements: [internalPlacement.slug],
      newPlacements: [internalPlacement.slug],
      newPostings: [posting.slug],
      noReason: null,
      badEvidence: null,
      notices: {
        incoming: ["Replacement approved"],
        outgoing: [
          "Replacement requested. You retain access until approval",
          "Replacement approved",
        ],
        bodiesSafe: true,
      },
      otherReview: null,
      outgoingDecision: false,
      outgoingRepresentative: "replaced",
      outgoingScopeAfter: null,
      outgoingScopeBefore: host.slug,
      reportOldDenied: true,
      reportInternalOnly: true,
      reportRows: 1,
      incomingScopeAfter: host.slug,
      incomingScopeBefore: draft.slug,
      postingAuthor: outgoingId,
      applicationAuthor: outgoingId,
      reference: true,
      review: {
        applicant: "replace-access-incoming",
        company: "Replace Host",
        evidence: true,
        field: "authority",
        from: "",
        kind: "replacement",
        reason: "Succession plan",
        value: "",
      },
      sessionsAfter: 0,
      submissionRecipients: [outgoingId],
      submissionSafe: true,
      wrongAuditorDecision: false,
      companyPlacementsBefore: [internalPlacement.slug],
      companyBefore: 1,
      applicationsBefore: [application.slug],
      placementsBefore: [internalPlacement.slug],
      postingsBefore: [posting.slug],
    });
  });
});

describe("verification queue", () => {
  afterAll(async () => {
    await runtime.dispose();
    await db.close();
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
    const { act, age, first, applicant, queue } = await fixture("revision");

    await act(first, "claim");
    await act(first, "revision");
    await age(6);
    await run(sweepVerification());
    const paused = await queue({ view: "revision" });
    expect(paused.rows).toHaveLength(1);
    await expect(
      db.orm.public.VerificationEvent.where({ action: "reminder" })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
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
    await db.orm.public.User.where({ id: BigInt(first.userId) }).updateFirst({
      banned: true,
    });
    await act(applicant, "resubmit");

    const row = await db.orm.public.VerificationRequest.where({
      reference,
    }).firstOrThrow();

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
      db.orm.public.VerificationEvent.where({ action: "reminder" })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
    ).resolves.toBe(0);
    await age(5);

    const [decision] = await Promise.all([
      act(first, "approve"),
      run(sweepVerification()),
    ]);

    expect(decision).toBeFalsy();
    await expect(
      db.orm.public.VerificationRequest.where({ reference }).firstOrThrow()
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
      db.orm.public.VerificationEvent.where({ action: "reminder" })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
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
      db.orm.public.Notification.where({ subjectSlug: reference })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total)
    ).resolves.toBe(3);
  });
});
