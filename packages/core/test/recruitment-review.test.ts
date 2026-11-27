import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  assignReviewRequest,
  checkRecruitmentGate,
  claimReviewRequest,
  declareReviewConflict,
  decideReviewRequest,
  listReviewRequests,
  readRecruitmentClearance,
  submitCompanyRegistrationEvidence,
  submitRepresentativeEvidence,
} from "../src/modules/verification/verification.public";
import { withTestDatabase } from "./harness/database";
import { seedMinimum } from "./harness/fixtures";
import { seedRecruitment } from "./harness/recruitment-fixtures";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const approveAll = async (
  run: Parameters<Parameters<typeof withTestDatabase>[0]>[0]["run"],
  seed: Awaited<ReturnType<typeof seedRecruitment>>
) => {
  const registration = await run(
    submitCompanyRegistrationEvidence({
      actor: seed.employerActor,
      companyName: "Dela Cruz Trading",
      documentIds: [seed.registrationDocumentId],
      registrationNumber: "SEC-1234",
    })
  );
  await run(
    claimReviewRequest({
      actor: seed.auditorActor,
      requestId: registration.requestId,
    })
  );
  await run(
    decideReviewRequest({
      actor: seed.auditorActor,
      decision: "approve",
      expectedRevision: registration.revision,
      reason: "The registration matches the company record.",
      requestId: registration.requestId,
    })
  );
  const authority = await run(
    submitRepresentativeEvidence({
      actor: seed.employerActor,
      documentIds: [seed.representativeDocumentId],
    })
  );
  await run(
    claimReviewRequest({
      actor: seed.auditorActor,
      requestId: authority.requestId,
    })
  );
  return {
    authority,
    outcome: await run(
      decideReviewRequest({
        actor: seed.auditorActor,
        decision: "approve",
        expectedRevision: authority.revision,
        reason: "The company email confirms the person acts for it.",
        requestId: authority.requestId,
      })
    ),
    registration,
  };
};

describe("company and representative review", () => {
  it("keeps the two checks apart and opens the gate only after both pass", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const before = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(before).toEqual({
        companyReview: null,
        companySuspended: false,
        membershipActive: true,
        representativeReview: null,
      });

      const { authority, registration } = await approveAll(run, seed);

      expect(authority.requestId).not.toBe(registration.requestId);
      const after = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(after.companyReview).toBe("approved");
      expect(after.representativeReview).toBe("approved");
      const gate = await run(
        checkRecruitmentGate({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(gate).toEqual({ allowed: true, code: "allowed" });

      const kinds = await db.recruitmentReviewRequest.findMany({
        orderBy: { createdAt: "asc" },
        select: { kind: true, membershipId: true },
      });
      expect(kinds.map((row) => row.kind).toSorted()).toEqual([
        "company_registration",
        "representative_authority",
      ]);
      const representative = kinds.find(
        (row) => row.kind === "representative_authority"
      );
      expect(representative?.membershipId).toBe(seed.membershipId);
    }));

  it("blocks the gate with a named reason while one check is open", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [seed.registrationDocumentId],
        })
      );
      await run(
        claimReviewRequest({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const open = await run(
        checkRecruitmentGate({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );
      expect(open?.code).toBe("FORBIDDEN");
      expect(open?.message).toBe(
        "The Company Auditor is still reviewing the company registration."
      );

      await run(
        decideReviewRequest({
          actor: seed.auditorActor,
          decision: "approve",
          expectedRevision: submitted.revision,
          reason: "The registration matches the company record.",
          requestId: submitted.requestId,
        })
      );
      const missing = await run(
        checkRecruitmentGate({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );
      expect(missing?.message).toBe(
        "The Company Auditor has not seen this representative's authority."
      );
    }));

  it("blocks a suspended company and an inactive membership", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db, { companyStatus: "suspended" });

      const suspended = await run(
        checkRecruitmentGate({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        }).pipe(
          Effect.match({
            onFailure: (error) => error.message,
            onSuccess: () => "done",
          })
        )
      );
      expect(suspended).toBe(
        "The school suspended recruitment for this company."
      );

      await db.company.update({
        data: { status: "approved" },
        where: { id: seed.companyId },
      });
      await db.companyMembership.update({
        data: { status: "revoked" },
        where: { id: seed.membershipId },
      });
      const inactive = await run(
        checkRecruitmentGate({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        }).pipe(
          Effect.match({
            onFailure: (error) => error.message,
            onSuccess: () => "done",
          })
        )
      );
      expect(inactive).toBe(
        "An active company membership is needed to act for the company."
      );
    }));

  it("keeps a correction in the same request and records the history", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const first = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [seed.registrationDocumentId],
        })
      );
      await run(
        claimReviewRequest({
          actor: seed.auditorActor,
          requestId: first.requestId,
        })
      );
      await run(
        decideReviewRequest({
          actor: seed.auditorActor,
          decision: "return",
          decisionItem: "registration",
          expectedRevision: first.revision,
          reason: "The registration copy is cut off at the seal.",
          requestId: first.requestId,
        })
      );

      const second = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [seed.registrationDocumentId],
        })
      );

      expect(second.requestId).toBe(first.requestId);
      expect(second.revision).toBe(2);
      const submissions = await db.recruitmentSubmission.findMany({
        orderBy: { revision: "asc" },
        select: { decisionItem: true, revision: true, status: true },
        where: { requestId: first.requestId },
      });
      expect(submissions).toEqual([
        {
          decisionItem: "registration",
          revision: 1,
          status: "returned",
        },
        { decisionItem: null, revision: 2, status: "in_review" },
      ]);
      const audits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true },
        where: { targetId: first.requestId },
      });
      expect(audits.map((row) => row.action)).toEqual([
        "recruitment.submit",
        "recruitment.claim",
        "recruitment.decide",
        "recruitment.resubmit",
      ]);
    }));

  it("lets only the assigned auditor decide", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const { adminActor } = await seedMinimum(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [seed.registrationDocumentId],
        })
      );

      const unassigned = await run(
        codeOf(
          decideReviewRequest({
            actor: seed.auditorActor,
            decision: "approve",
            expectedRevision: submitted.revision,
            reason: "The registration matches the company record.",
            requestId: submitted.requestId,
          })
        )
      );
      const admin = await run(
        codeOf(
          decideReviewRequest({
            actor: adminActor,
            decision: "approve",
            expectedRevision: submitted.revision,
            reason: "The registration matches the company record.",
            requestId: submitted.requestId,
          })
        )
      );
      await run(
        assignReviewRequest({
          actor: adminActor,
          auditorId: seed.auditorActor.userId,
          requestId: submitted.requestId,
        })
      );
      const other = await run(
        codeOf(
          decideReviewRequest({
            actor: seed.otherAuditorActor,
            decision: "approve",
            expectedRevision: submitted.revision,
            reason: "The registration matches the company record.",
            requestId: submitted.requestId,
          })
        )
      );

      expect(unassigned).toBe("CONFLICT");
      expect(admin).toBe("FORBIDDEN");
      expect(other).toBe("CONFLICT");
      const row = await db.recruitmentReviewRequest.findUnique({
        select: { auditorId: true, closedAt: true },
        where: { id: submitted.requestId },
      });
      expect(row).toEqual({
        auditorId: seed.auditorActor.userId,
        closedAt: null,
      });
    }));

  it("stops an auditor who declared a conflict from claiming", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [seed.registrationDocumentId],
        })
      );
      await run(
        claimReviewRequest({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );
      await run(
        declareReviewConflict({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );
      const claim = await run(
        codeOf(
          claimReviewRequest({
            actor: seed.auditorActor,
            requestId: submitted.requestId,
          })
        )
      );

      expect(claim).toBe("CONFLICT");
      const queue = await run(
        listReviewRequests({ actor: seed.auditorActor, openOnly: true })
      );
      expect(queue.map((row) => row.id)).not.toContain(submitted.requestId);
      const other = await run(
        claimReviewRequest({
          actor: seed.otherAuditorActor,
          requestId: submitted.requestId,
        })
      );
      expect(other.auditorId).toBe(seed.otherAuditorActor.userId);
    }));

  it("refuses evidence that does not belong to the company", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const foreign = await db.document.create({
        data: {
          declaredType: "application/pdf",
          fileName: "authority.pdf",
          ownerId: "another-company",
          ownerType: "company",
          sizeBytes: 2048,
          storageKey: "foreign-key",
          type: "representative_authority",
          uploadedById: seed.employerActor.userId,
        },
        select: { id: true },
      });

      const wrongOwner = await run(
        codeOf(
          submitRepresentativeEvidence({
            actor: seed.employerActor,
            documentIds: [foreign.id],
          })
        )
      );
      const wrongType = await run(
        codeOf(
          submitRepresentativeEvidence({
            actor: seed.employerActor,
            documentIds: [seed.registrationDocumentId],
          })
        )
      );
      expect(wrongOwner).toBe("VALIDATION");
      expect(wrongType).toBe("VALIDATION");
      expect(await db.recruitmentReviewRequest.count()).toBe(0);
    }));

  it("shows the employer only its own company requests", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [seed.registrationDocumentId],
        })
      );

      const own = await run(listReviewRequests({ actor: seed.employerActor }));
      expect(own).toHaveLength(1);
      expect(own[0]?.kind).toBe("company_registration");
      expect(own[0]?.latestStatus).toBe("in_review");
    }));
});
