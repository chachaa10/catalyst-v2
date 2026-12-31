import { readFileSync } from "node:fs";

import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  decideRegistration,
  enqueueProposal,
  proposalHistory,
  registrationDesk,
  registrationReview,
  resolveDuplicate,
  saveRegistration,
  updateVerification,
  verificationQueue,
} from "@catalyst-v2/core/verification";
import type { Actor } from "@core/shared/actor";
import { createPrismaClient } from "@db/index";
import { ManagedRuntime } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { and } from "../orm-client";
import { testDatabaseUrl } from "./env";

const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
const runtime = ManagedRuntime.make(createAppLayer(db));
const run = runtime.runPromise;

const image = (index: number) =>
  readFileSync(
    new URL(`../registration-${index}.jpg`, import.meta.url)
  ).toString("base64");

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

const fixture = async (prefix: string) => {
  const institution = await db.orm.public.Institution.create({
    slug: prefix,
    name: prefix,
  });

  const institutionId = String(institution.id);

  const user = async <
    R extends "auditor" | "student" | "company_representative",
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

  return {
    first: await user("one", "auditor"),
    second: await user("two", "auditor"),
    student: await user("student", "student"),
    rep: await user("rep", "company_representative"),
    otherRep: await user("other-rep", "company_representative"),
    user,
  };
};

const submitRegistration = async (
  rep: Actor,
  overrides: Record<string, string> = {}
) => {
  const input = { ...fields, ...overrides };
  const search = input.companyName.split(" ")[0] ?? input.companyName;
  await run(registrationDesk(rep, search));

  const reference = await run(
    saveRegistration(rep, { search, declared: true, fields: input })
  );

  if (reference === null) {
    throw new Error("Registration was not saved");
  }

  return { reference, input };
};

const claim = async (auditor: Actor, reference: string) => {
  const claimed = await run(
    updateVerification(auditor, { reference, action: "claim" })
  );

  if (!claimed) {
    throw new Error("Request was not claimed");
  }
};

const approve = async (auditor: Actor, reference: string) => {
  await claim(auditor, reference);

  const approved = await run(
    decideRegistration(auditor, {
      reference,
      revision: 1,
      action: "approve",
      confirmed: true,
      feedback: {},
    })
  );

  if (!approved) {
    throw new Error("Registration was not approved");
  }
};

describe("company duplicate review", () => {
  afterAll(async () => {
    await runtime.dispose();
    await db.close();
  });

  it("shows possible duplicates before claim and compares registration facts and history side by side", async () => {
    const { first, user } = await fixture("duplicates-compare");
    const verifiedRep = await user("verified-rep", "company_representative");
    const otherRep = await user("candidate-rep", "company_representative");

    const original = await submitRegistration(verifiedRep);
    await approve(first, original.reference);

    const duplicate = await submitRegistration(otherRep, {
      companyName: "Maple Studio",
      branches: "North\nSouth",
      registrationNumber: "MS999",
      address: "11 Road",
      contactEmail: "maple@maple.test",
      contactPhone: "55555",
    });

    const queue = await run(verificationQueue(first, { view: "unassigned" }));

    const queued = queue.rows.find(
      (row) => row.reference === duplicate.reference
    );

    expect(queued?.duplicates).toContain("Cedar Works");

    await claim(first, duplicate.reference);
    const review = await run(registrationReview(first, duplicate.reference));

    const candidate = review?.duplicates.candidates.find(
      (item) => item.name === "Cedar Works"
    );

    expect({
      candidate: {
        address: candidate?.address,
        branches: candidate?.branches,
        name: candidate?.name,
        reasons: candidate?.reasons,
        registrationNumber: candidate?.registrationNumber,
        status: candidate?.status,
      },
      histories: {
        candidateApproved: candidate?.history.some(
          (item) => item.status === "approved"
        ),
        incomingCurrent: review?.duplicates.incoming.history.some(
          (item) => item.reference === duplicate.reference
        ),
      },
      incoming: {
        address: review?.duplicates.incoming.address,
        branches: review?.duplicates.incoming.branches,
        name: review?.duplicates.incoming.name,
        registrationNumber: review?.duplicates.incoming.registrationNumber,
      },
    }).toStrictEqual({
      candidate: {
        address: "11 Road",
        branches: ["East", "West"],
        name: "Cedar Works",
        reasons: ["address"],
        registrationNumber: "CW123",
        status: "possible",
      },
      histories: { candidateApproved: true, incomingCurrent: true },
      incoming: {
        address: "11 Road",
        branches: ["North", "South"],
        name: "Maple Studio",
        registrationNumber: "MS999",
      },
    });

    const company = await db.orm.public.Company.where({
      registeredName: "Cedar Works",
      institutionId: BigInt(first.scopeId),
    }).firstOrThrow();

    const resolved = await run(
      resolveDuplicate(first, {
        reference: duplicate.reference,
        candidateCompanyId: String(company.id),
        status: "confirmed",
        reason: "Same business address and evidence",
      })
    );

    const resolvedReview = await run(
      registrationReview(first, duplicate.reference)
    );

    const [originalCompany, duplicateCompany, originalReps, audit, notice] =
      await Promise.all([
        db.orm.public.Company.where({ id: company.id }).firstOrThrow(),
        db.orm.public.Company.where({
          registeredName: "Maple Studio",
          institutionId: BigInt(first.scopeId),
        }).firstOrThrow(),
        db.orm.public.CompanyRepresentative.where({ companyId: company.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        db.orm.public.AuditLog.where({
          action: "company.duplicate.confirm",
          entitySlug: duplicate.reference,
        }).first(),
        db.orm.public.Notification.where({
          subjectSlug: duplicate.reference,
          recipientId: BigInt(otherRep.userId),
        })
          .orderBy((x) => x.id.desc())
          .first(),
      ]);

    expect({
      auditActor: audit?.actorId === BigInt(first.userId),
      auditReason: audit?.reason,
      duplicateStatus: duplicateCompany.status,
      mergedInto: [duplicateCompany.mergedIntoId, originalCompany.mergedIntoId],
      originalReps,
      originalStatus: originalCompany.status,
      resolved,
      resolvedCandidate: resolvedReview?.duplicates.candidates.find(
        (item) => item.name === "Cedar Works"
      ),
    }).toMatchObject({
      auditActor: true,
      auditReason: "Same business address and evidence",
      duplicateStatus: "pending_verification",
      mergedInto: [null, null],
      originalReps: 1,
      originalStatus: "verified",
      resolved: true,
      resolvedCandidate: {
        reason: "Same business address and evidence",
        status: "confirmed",
      },
    });

    const noticeBody = notice?.body ?? "";
    expect({
      leaksAddress: noticeBody.includes("11 Road"),
      leaksIdentifier: noticeBody.includes("CW123"),
      leaksName: noticeBody.includes("Cedar Works"),
      mentionsDuplicate: noticeBody.includes("duplicate"),
    }).toStrictEqual({
      leaksAddress: false,
      leaksIdentifier: false,
      leaksName: false,
      mentionsDuplicate: true,
    });
  });

  it("resolves each match manually only for the assigned Auditor and leaves both records separate", async () => {
    const { first, second, rep, otherRep, user } =
      await fixture("duplicates-access");

    const verifiedRep = await user("verified-rep", "company_representative");

    const original = await submitRegistration(verifiedRep);
    await approve(first, original.reference);

    const duplicate = await submitRegistration(otherRep, {
      companyName: "Maple Studio",
      branches: "North\nSouth",
      registrationNumber: "MS999",
      address: "11 Road",
      contactEmail: "maple@example.org",
      contactPhone: "55555",
    });

    const company = await db.orm.public.Company.where({
      registeredName: "Cedar Works",
      institutionId: BigInt(first.scopeId),
    }).firstOrThrow();

    const input = {
      reference: duplicate.reference,
      candidateCompanyId: String(company.id),
      status: "dismissed" as const,
      reason: "Different business",
    };

    await claim(first, duplicate.reference);

    const noticesBefore = await db.orm.public.Notification.where({
      subjectSlug: duplicate.reference,
    })
      .aggregate((a) => ({ total: a.count() }))
      .then((r) => r.total);

    const denied = [
      await run(resolveDuplicate(second, input)),
      await run(resolveDuplicate(rep, input)),
    ];

    expect(denied).toStrictEqual([false, false]);

    const dismissed = await run(resolveDuplicate(first, input));

    const dismissedReview = await run(
      registrationReview(first, duplicate.reference)
    );

    const [dismissAuditCount, dismissedNotices] = await Promise.all([
      db.orm.public.AuditLog.where({
        action: "company.duplicate.dismiss",
        entitySlug: duplicate.reference,
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total),
      db.orm.public.Notification.where({ subjectSlug: duplicate.reference })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total),
    ]);

    expect({
      dismissed,
      match: dismissedReview?.duplicates.candidates.find(
        (item) => item.name === "Cedar Works"
      ),
      auditCount: dismissAuditCount,
      notices: dismissedNotices,
    }).toMatchObject({
      auditCount: 1,
      dismissed: true,
      match: { reason: "Different business", status: "dismissed" },
      notices: noticesBefore,
    });

    const confirmed = await run(
      resolveDuplicate(first, { ...input, status: "confirmed" })
    );

    const [confirmedNotices, duplicateCompany, duplicateReps, originalReps] =
      await Promise.all([
        db.orm.public.Notification.where({ subjectSlug: duplicate.reference })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        db.orm.public.Company.where({
          registeredName: "Maple Studio",
          institutionId: BigInt(first.scopeId),
        }).firstOrThrow(),
        db.orm.public.CompanyRepresentative.where((x) =>
          x.company.some((r) =>
            and(
              r.registeredName.eq("Maple Studio"),
              r.institutionId.eq(BigInt(first.scopeId))
            )
          )
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        db.orm.public.CompanyRepresentative.where({ companyId: company.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
      ]);

    expect({
      confirmed,
      duplicateReps,
      duplicateStatus: duplicateCompany.status,
      noticesAdded: confirmedNotices - noticesBefore,
      originalReps,
    }).toStrictEqual({
      confirmed: true,
      duplicateReps: 0,
      duplicateStatus: "pending_verification",
      noticesAdded: 1,
      originalReps: 1,
    });
  });

  it("compares and resolves a student external host proposal without exposing unrelated company data", async () => {
    const { first, student, user } = await fixture("duplicates-proposal");
    const verifiedRep = await user("verified-rep", "company_representative");
    const studentId = BigInt(student.userId);

    const original = await submitRegistration(verifiedRep);
    await approve(first, original.reference);

    const company = await db.orm.public.Company.create({
      address: "11 Road",
      contactEmail: "maple@example.org",
      contactPhone: "99999",
      industry: "Design",
      institutionId: BigInt(first.scopeId),
      registeredName: "Maple Studio",
      slug: "proposal-duplicate",
      source: "student_submitted",
      status: "pending_verification",
      submittedById: studentId,
    });

    const file = await db.orm.public.File.create({
      mimeType: "image/jpeg",
      originalFilename: "proof.jpg",
      sizeBytes: 20n,
      slug: "proposal-duplicate-proof",
      storageKey: "proposal-duplicate-proof",
      uploadedById: studentId,
    });

    const reference = "duplicate-proposal";
    await db.orm.public.ExternalPlacementRequest.create({
      companyId: company.id,
      companyReviewStatus: "pending",
      positionTitle: "Designer",
      proofOfAcceptanceFileId: file.id,
      slug: reference,
      status: "submitted",
      studentId,
    });

    const queued = await run(
      enqueueProposal(student, reference, company.id, image(1))
    );

    const queue = await run(verificationQueue(first, { view: "unassigned" }));

    expect({
      queued,
      duplicates: queue.rows.find((row) => row.reference === reference)
        ?.duplicates,
    }).toStrictEqual({
      duplicates: ["Cedar Works"],
      queued: true,
    });

    await claim(first, reference);
    const review = await run(registrationReview(first, reference));

    expect({
      candidate: review?.duplicates.candidates.find(
        (item) => item.name === "Cedar Works"
      ),
      incoming: {
        address: review?.duplicates.incoming.address,
        name: review?.duplicates.incoming.name,
      },
      proposal: review?.proposal,
    }).toMatchObject({
      candidate: {
        address: "11 Road",
        branches: ["East", "West"],
        registrationNumber: "CW123",
        status: "possible",
      },
      incoming: { address: "11 Road", name: "Maple Studio" },
      proposal: true,
    });

    const originalCompany = await db.orm.public.Company.where({
      registeredName: "Cedar Works",
      institutionId: BigInt(first.scopeId),
    }).firstOrThrow();

    const resolved = await run(
      resolveDuplicate(first, {
        reference,
        candidateCompanyId: String(originalCompany.id),
        status: "confirmed",
        reason: "Shares the registered address",
      })
    );

    const historyText = JSON.stringify(
      await run(proposalHistory(student, reference))
    );

    const notice = await db.orm.public.Notification.where({
      recipientId: studentId,
      subjectSlug: reference,
      title: "Verification request: duplicate marked",
    }).firstOrThrow();

    const proposal = await db.orm.public.ExternalPlacementRequest.where({
      slug: reference,
    }).firstOrThrow();

    const noticeBody = notice.body ?? "";
    expect({
      companyReviewStatus: proposal.companyReviewStatus,
      historyLeaks: [
        historyText.includes("Cedar Works"),
        historyText.includes("CW123"),
        historyText.includes("11 Road"),
      ],
      noticeLeaks: [
        noticeBody.includes("Cedar Works"),
        noticeBody.includes("CW123"),
        noticeBody.includes("11 Road"),
      ],
      noticeOwnReference: noticeBody.includes(reference),
      proposalStatus: proposal.status,
      resolved,
    }).toStrictEqual({
      companyReviewStatus: "pending",
      historyLeaks: [false, false, false],
      noticeLeaks: [false, false, false],
      noticeOwnReference: true,
      proposalStatus: "submitted",
      resolved: true,
    });
  });

  it("rejecting a duplicate submission preserves existing access and does not auto-link records", async () => {
    const { first, otherRep, user } = await fixture("duplicates-reject");
    const verifiedRep = await user("verified-rep", "company_representative");

    const original = await submitRegistration(verifiedRep);
    await approve(first, original.reference);

    const duplicate = await submitRegistration(otherRep, {
      address: "11 Road",
      branches: "North\nSouth",
      companyName: "Maple Studio",
      contactEmail: "maple@maple.test",
      contactPhone: "55555",
      registrationNumber: "MS999",
    });

    const company = await db.orm.public.Company.where({
      registeredName: "Cedar Works",
      institutionId: BigInt(first.scopeId),
    }).firstOrThrow();

    await claim(first, duplicate.reference);

    const rejected = await run(
      decideRegistration(first, {
        category: "Confirmed duplicate",
        confirmed: true,
        feedback: {},
        reference: duplicate.reference,
        revision: 1,
        summary: "Matches an existing company record",
        action: "reject",
      })
    );

    const review = await run(registrationReview(first, duplicate.reference));

    const [originalCompany, duplicateCompany, originalReps, duplicateReps] =
      await Promise.all([
        db.orm.public.Company.where({ id: company.id }).firstOrThrow(),
        db.orm.public.Company.where({
          registeredName: "Maple Studio",
          institutionId: BigInt(first.scopeId),
        }).firstOrThrow(),
        db.orm.public.CompanyRepresentative.where({ companyId: company.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        db.orm.public.CompanyRepresentative.where((x) =>
          x.company.some((r) =>
            and(
              r.registeredName.eq("Maple Studio"),
              r.institutionId.eq(BigInt(first.scopeId))
            )
          )
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
      ]);

    const notice = await db.orm.public.Notification.where({
      recipientId: BigInt(otherRep.userId),
      subjectSlug: duplicate.reference,
      title: "Company registration: rejected",
    }).firstOrThrow();

    const noticeBody = notice.body ?? "";

    expect({
      duplicateMergedInto: duplicateCompany.mergedIntoId,
      duplicateReps,
      duplicateStatus: duplicateCompany.status,
      noticeLeaks: [
        noticeBody.includes("Cedar Works"),
        noticeBody.includes("CW123"),
        noticeBody.includes("11 Road"),
      ],
      originalMergedInto: originalCompany.mergedIntoId,
      originalReps,
      originalStatus: originalCompany.status,
      rejected,
      reviewCandidate: review?.duplicates.candidates.find(
        (item) => item.name === "Cedar Works"
      )?.status,
    }).toStrictEqual({
      duplicateMergedInto: null,
      duplicateReps: 0,
      duplicateStatus: "rejected",
      noticeLeaks: [false, false, false],
      originalMergedInto: null,
      originalReps: 1,
      originalStatus: "verified",
      rejected: true,
      reviewCandidate: undefined,
    });
  });

  it("compares two pending duplicate submissions before claim and after claim", async () => {
    const { first, rep, user } = await fixture("duplicates-pending");
    const verifiedRep = await user("pending-rep", "company_representative");

    const firstSubmission = await submitRegistration(verifiedRep);

    const secondSubmission = await submitRegistration(rep, {
      branches: "North\nSouth",
      companyName: "Maple Studio",
      contactEmail: "maple@maple.test",
      contactPhone: "55555",
      registrationNumber: "CW123",
      address: "99 Avenue",
    });

    const queue = await run(verificationQueue(first, { view: "unassigned" }));

    expect({
      firstDuplicates: queue.rows.find(
        (row) => row.reference === firstSubmission.reference
      )?.duplicates,
      secondDuplicates: queue.rows.find(
        (row) => row.reference === secondSubmission.reference
      )?.duplicates,
    }).toStrictEqual({
      firstDuplicates: ["Maple Studio"],
      secondDuplicates: ["Cedar Works"],
    });

    await claim(first, firstSubmission.reference);

    const review = await run(
      registrationReview(first, firstSubmission.reference)
    );

    expect(
      review?.duplicates.candidates.find((item) => item.name === "Maple Studio")
    ).toMatchObject({
      address: "99 Avenue",
      name: "Maple Studio",
      reasons: ["identifier"],
      registrationNumber: "CW123",
      status: "possible",
    });

    const [firstCompany, secondCompany] = await Promise.all([
      db.orm.public.Company.where({
        registeredName: "Cedar Works",
        institutionId: BigInt(first.scopeId),
      }).firstOrThrow(),
      db.orm.public.Company.where({
        registeredName: "Maple Studio",
        institutionId: BigInt(first.scopeId),
      }).firstOrThrow(),
    ]);

    const resolved = await run(
      resolveDuplicate(first, {
        reference: firstSubmission.reference,
        candidateCompanyId: String(secondCompany.id),
        status: "confirmed",
        reason: "Same registration number",
      })
    );

    const [firstAfter, secondAfter, reps] = await Promise.all([
      db.orm.public.Company.where({ id: firstCompany.id }).firstOrThrow(),
      db.orm.public.Company.where({ id: secondCompany.id }).firstOrThrow(),
      db.orm.public.CompanyRepresentative.where((x) =>
        x.companyId.in([firstCompany.id, secondCompany.id])
      )
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total),
    ]);

    expect({
      firstStatus: firstAfter.status,
      reps,
      resolved,
      secondStatus: secondAfter.status,
    }).toStrictEqual({
      firstStatus: "pending_verification",
      reps: 0,
      resolved: true,
      secondStatus: "pending_verification",
    });
  });

  it("queues the duplicate notice outbox job and records old and new audit values", async () => {
    const { first, otherRep, user } = await fixture("duplicates-outbox");
    const verifiedRep = await user("verified-rep", "company_representative");

    const original = await submitRegistration(verifiedRep);
    await approve(first, original.reference);

    const duplicate = await submitRegistration(otherRep, {
      address: "11 Road",
      branches: "North\nSouth",
      companyName: "Maple Studio",
      contactEmail: "maple@maple.test",
      contactPhone: "55555",
      registrationNumber: "MS999",
    });

    const company = await db.orm.public.Company.where({
      registeredName: "Cedar Works",
      institutionId: BigInt(first.scopeId),
    }).firstOrThrow();

    await claim(first, duplicate.reference);

    const resolved = await run(
      resolveDuplicate(first, {
        reference: duplicate.reference,
        candidateCompanyId: String(company.id),
        status: "confirmed",
        reason: "Same business address and evidence",
      })
    );

    const [audit, notice] = await Promise.all([
      db.orm.public.AuditLog.where({
        action: "company.duplicate.confirm",
        entitySlug: duplicate.reference,
      }).firstOrThrow(),
      db.orm.public.Notification.where({
        recipientId: BigInt(otherRep.userId),
        subjectSlug: duplicate.reference,
      }).firstOrThrow(),
    ]);

    const job = await db.orm.public.Job.where({
      idempotencyKey: `notification:${notice.slug}`,
      subjectType: "notification",
    }).firstOrThrow();

    expect(audit.newValues).toMatchObject({
      candidateCompanyId: String(company.id),
      reason: "Same business address and evidence",
      status: "confirmed",
    });
    expect(JSON.stringify(audit.newValues)).toContain('"companyId":"');
    expect(audit.previousValues).toMatchObject({
      candidateCompanyId: String(company.id),
      reasons: ["address"],
      status: "possible",
    });
    expect({
      jobStatus: job.status,
      jobType: job.jobType,
      resolved,
    }).toStrictEqual({
      jobStatus: "pending",
      jobType: "email_notification",
      resolved: true,
    });
  });
});
