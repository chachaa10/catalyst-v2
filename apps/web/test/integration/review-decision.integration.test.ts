import { auditForTarget, listAudit } from "@catalyst-v2/core/audit";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  decideReviewRequest,
  decideReviewRequestSchema,
  missingRevisionMessage,
  readCompanyManagerReviewDetail,
  readCompanyManagerReviewEvidence,
  submitVerification,
  updateVerification,
  recruitmentDecisionSchema,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { Result, Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

interface ReviewSeed {
  readonly adminActor: Actor;
  readonly managerActor: Actor;
  readonly requestId: string;
}

const seedReviewRequest = async (
  db: Database,
  admin: { readonly actor: Actor; readonly institutionId: string }
) => {
  const { institutionId } = admin;
  const institution = BigInt(institutionId);

  const manager = await db.user.create({
    data: {
      email: "manager-review@test.local",
      givenName: "Mia",
      institutionId: institution,
      name: "Mia Manager",
      role: "auditor",
      slug: "review-manager",
      status: "active",
      surname: "Manager",
    },
  });

  const managerActor: Actor = {
    assignmentId: manager.slug,
    role: "auditor",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(manager.id),
  };

  const file = await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: "registration.pdf",
      sizeBytes: 1024n,
      slug: "review-registration-file",
      storageKey: "test/review-registration.pdf",
      uploadedById: manager.id,
    },
  });

  const company = await db.company.create({
    data: {
      address: "1 Review Street",
      contactEmail: "review@example.com",
      contactPhone: "+63 2 555 0109",
      industry: "Technology",
      institutionId: institution,
      registeredName: "Review Company",
      slug: "review-company",
      source: "employer_registered",
      status: "pending_verification",
      submittedById: manager.id,
    },
  });

  await db.companyDocument.create({
    data: {
      companyId: company.id,
      documentType: "registration",
      fileId: file.id,
      slug: "review-registration-v1",
      status: "submitted",
      versionNo: 1,
    },
  });

  return {
    adminActor: admin.actor,
    managerActor,
    requestId: company.slug,
  } satisfies ReviewSeed;
};

describe("decideReviewRequest contract", () => {
  it("decodes only the closed decision vocabulary", () => {
    const base = {
      decision: "approve",
      expectedRevision: "1",
      reason: "Evidence is complete",
      requestId: "review-company",
    };

    const accepted = ["approve", "return", "reject"].map((decision) =>
      Result.isSuccess(
        Schema.decodeUnknownResult(decideReviewRequestSchema)({
          ...base,
          decision,
        })
      )
    );

    const rejected = ["approved", "returned", "approve everything"].map(
      (decision) =>
        Result.isFailure(
          Schema.decodeUnknownResult(decideReviewRequestSchema)({
            ...base,
            decision,
          })
        )
    );

    const literalAccepted = ["approve", "return", "reject"].map((decision) =>
      Result.isSuccess(
        Schema.decodeUnknownResult(recruitmentDecisionSchema)(decision)
      )
    );

    const literalRejected = ["approved", "returned", "approve everything"].map(
      (decision) =>
        Result.isFailure(
          Schema.decodeUnknownResult(recruitmentDecisionSchema)(decision)
        )
    );

    expect({
      accepted,
      literalAccepted,
      literalRejected,
      rejected,
    }).toStrictEqual({
      accepted: [true, true, true],
      literalAccepted: [true, true, true],
      literalRejected: [true, true, true],
      rejected: [true, true, true],
    });
  });

  it("requires a reason of five characters or more at decode", () => {
    const base = {
      decision: "return",
      expectedRevision: "1",
      requestId: "review-company",
    };

    const short = ["", "abcd", "    "].map((reason) =>
      Result.isFailure(
        Schema.decodeUnknownResult(decideReviewRequestSchema)({
          ...base,
          reason,
        })
      )
    );

    const valid = ["abcde", "Correct the registration file"].map((reason) =>
      Result.isSuccess(
        Schema.decodeUnknownResult(decideReviewRequestSchema)({
          ...base,
          reason,
        })
      )
    );

    expect({ short, valid }).toStrictEqual({
      short: [true, true, true],
      valid: [true, true],
    });
  });
});

describe("decideReviewRequest through the verification facade", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("requires a live assignment for detail and clean evidence", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const admin = await seedAdmin(db);

      const { managerActor: actor, requestId } = await seedReviewRequest(
        db,
        admin
      );

      const documentId = "review-registration-file";
      await db.file.update({
        where: { slug: documentId },
        data: { scanStatus: "clean" },
      });
      await run(
        submitVerification({
          reference: requestId,
          institutionId: admin.institutionId,
          applicantId: admin.actor.userId,
          kind: "registration",
          companyName: "Review Company",
          industry: "Technology",
          organizationType: "Private",
          city: "City",
          province: "Province",
          required: [],
          provided: [],
          duplicates: [],
        })
      );
      const detail = readCompanyManagerReviewDetail({ actor, requestId });

      const evidence = readCompanyManagerReviewEvidence({
        actor,
        requestId,
        documentId,
      });

      await expect(run(outcomeOf(detail))).resolves.toMatchObject({
        code: "NOT_FOUND",
      });
      await expect(run(outcomeOf(evidence))).resolves.toMatchObject({
        code: "NOT_FOUND",
      });
      await run(
        updateVerification(actor, { reference: requestId, action: "claim" })
      );
      await expect(run(outcomeOf(detail))).resolves.toMatchObject({
        code: "ok",
      });
      await expect(run(outcomeOf(evidence))).resolves.toMatchObject({
        code: "ok",
      });
    });
  });

  it("rejects a short reason, an invalid revision, and a stale revision", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const admin = await seedAdmin(db);
      const seed = await seedReviewRequest(db, admin);

      const short = await run(
        outcomeOf(
          decideReviewRequest({
            actor: seed.managerActor,
            decision: "return",
            expectedRevision: 1,
            reason: "abcd",
            requestId: seed.requestId,
          })
        )
      );

      const invalid = await run(
        outcomeOf(
          decideReviewRequest({
            actor: seed.managerActor,
            decision: "approve",
            expectedRevision: 0,
            reason: "Evidence is complete",
            requestId: seed.requestId,
          })
        )
      );

      const stale = await run(
        outcomeOf(
          decideReviewRequest({
            actor: seed.managerActor,
            decision: "approve",
            expectedRevision: 2,
            reason: "Evidence is complete",
            requestId: seed.requestId,
          })
        )
      );

      const trail = await run(
        auditForTarget({
          actor: seed.adminActor,
          targetId: seed.requestId,
          targetType: "company",
        })
      );

      expect({ invalid, short, stale, trail: trail.length }).toStrictEqual({
        invalid: { code: "VALIDATION", message: missingRevisionMessage },
        short: {
          code: "VALIDATION",
          message: "Write a reason with 5 characters or more.",
        },
        stale: {
          code: "CONFLICT",
          message:
            "The request holds another copy. Reload the request before you decide.",
        },
        trail: 0,
      });
    });
  });

  it("forbids an actor who is not a company manager", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const admin = await seedAdmin(db);
      const seed = await seedReviewRequest(db, admin);

      const forbidden = await run(
        outcomeOf(
          decideReviewRequest({
            actor: seed.adminActor,
            decision: "approve",
            expectedRevision: 1,
            reason: "Evidence is complete",
            requestId: seed.requestId,
          })
        )
      );

      expect(forbidden).toStrictEqual({
        code: "FORBIDDEN",
        message: "Only a Company Auditor can decide a request.",
      });
    });
  });

  it("decides a request and appends the recruitment.decide audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const admin = await seedAdmin(db);
      const seed = await seedReviewRequest(db, admin);

      const decided = await run(
        decideReviewRequest({
          actor: seed.managerActor,
          decision: "approve",
          expectedRevision: 1,
          reason: "Evidence is complete",
          requestId: seed.requestId,
        })
      );

      const page = await run(
        listAudit({
          actor: seed.adminActor,
          filter: {
            action: "recruitment.decide",
            targetId: seed.requestId,
            targetType: "company",
          },
        })
      );

      const trail = await run(
        auditForTarget({
          actor: seed.adminActor,
          targetId: seed.requestId,
          targetType: "company",
        })
      );

      const company = await db.company.findUniqueOrThrow({
        where: { slug: seed.requestId },
      });

      const review = await db.companyVerificationReview.findFirstOrThrow({
        where: { companyId: company.id },
      });

      expect({
        companyStatus: company.status,
        decided: decided.id,
        reviewDecision: review.decision,
        row: {
          action: page.rows[0]?.action,
          actorId: page.rows[0]?.actorId,
          actorName: page.rows[0]?.actorName,
          metadata: page.rows[0]?.metadata,
          outcome: page.rows[0]?.outcome,
          reason: page.rows[0]?.reason,
          targetId: page.rows[0]?.targetId,
          targetType: page.rows[0]?.targetType,
        },
        total: page.total,
        trail: trail.map((row) => row.action),
      }).toStrictEqual({
        companyStatus: "verified",
        decided: seed.requestId,
        reviewDecision: "approved",
        row: {
          action: "recruitment.decide",
          actorId: seed.managerActor.userId,
          actorName: "Mia Manager",
          metadata: {
            decision: "approve",
            decisionItem: null,
            kind: "company_registration",
            revision: 1,
            status: "approved",
          },
          outcome: "done",
          reason: "Evidence is complete",
          targetId: seed.requestId,
          targetType: "company",
        },
        total: 1,
        trail: ["recruitment.decide"],
      });
    });
  });
});
