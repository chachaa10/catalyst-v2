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
} from "@core/modules/verification/verification.public";
import type {
  RecruitmentClearance,
  RecruitmentGate,
  RecruitmentReviewRow,
  SubmitEvidenceResult,
} from "@core/modules/verification/verification.public";
import type { AppError } from "@core/shared/errors";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { seedRecruitment } from "@core/test/harness/recruitment.fixture";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vitest";

const evidenceSchema = Schema.Struct({
  requestId: Schema.String,
  revision: Schema.Finite,
});

const decodeEvidence = (value: SubmitEvidenceResult) =>
  Schema.decodeSync(evidenceSchema)(value);

const clearanceSchema = Schema.Struct({
  companyReview: Schema.NullOr(Schema.String),
  companySuspended: Schema.Boolean,
  membershipActive: Schema.Boolean,
  representativeReview: Schema.NullOr(Schema.String),
});

const decodeClearance = (value: RecruitmentClearance) =>
  Schema.decodeSync(clearanceSchema)(value);

const gateSchema = Schema.Struct({
  allowed: Schema.Boolean,
  code: Schema.String,
});

const decodeGate = (value: RecruitmentGate) =>
  Schema.decodeSync(gateSchema)(value);

const failureSchema = Schema.NullOr(
  Schema.Struct({
    code: Schema.String,
    message: Schema.String,
  })
);

const decodeFailure = (value: AppError | null) =>
  Schema.decodeSync(failureSchema)(value);

const decodeCode = (value: string) => Schema.decodeSync(Schema.String)(value);

const reviewRowSchema = Schema.Struct({
  auditorId: Schema.NullOr(Schema.String),
});

const decodeReviewRow = (value: RecruitmentReviewRow) =>
  Schema.decodeSync(reviewRowSchema)(value);

const reviewRowsSchema = Schema.Array(
  Schema.Struct({
    id: Schema.String,
    kind: Schema.String,
    latestStatus: Schema.NullOr(Schema.String),
  })
);

const decodeRows = (value: RecruitmentReviewRow[]) =>
  Schema.decodeSync(reviewRowsSchema)(value);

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
  const registration = decodeEvidence(
    await run(
      submitCompanyRegistrationEvidence({
        actor: seed.employerActor,
        companyName: "Dela Cruz Trading",
        documentIds: [seed.registrationDocumentId],
        registrationNumber: "SEC-1234",
      })
    )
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

  const authority = decodeEvidence(
    await run(
      submitRepresentativeEvidence({
        actor: seed.employerActor,
        documentIds: [seed.representativeDocumentId],
      })
    )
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
  it("keeps the two checks apart and opens the gate only after both pass", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const before = decodeClearance(
        await run(
          readRecruitmentClearance({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          })
        )
      );

      expect(before).toStrictEqual({
        companyReview: null,
        companySuspended: false,
        membershipActive: true,
        representativeReview: null,
      });

      const { authority, registration } = await approveAll(run, seed);

      expect(authority.requestId).not.toBe(registration.requestId);

      const after = decodeClearance(
        await run(
          readRecruitmentClearance({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          })
        )
      );

      expect([after.companyReview, after.representativeReview]).toStrictEqual([
        "approved",
        "approved",
      ]);

      const gate = decodeGate(
        await run(
          checkRecruitmentGate({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          })
        )
      );

      expect(gate).toStrictEqual({ allowed: true, code: "allowed" });

      const kinds = await db.recruitmentReviewRequest.findMany({
        orderBy: { createdAt: "asc" },
        select: { kind: true, membershipId: true },
      });

      const representative = kinds.find(
        (row) => row.kind === "representative_authority"
      );

      expect({
        kinds: kinds.map((row) => row.kind).toSorted(),
        membershipId: representative?.membershipId,
      }).toStrictEqual({
        kinds: ["company_registration", "representative_authority"],
        membershipId: seed.membershipId,
      });
    });
  });

  it("blocks the gate with a named reason while one check is open", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submitted = decodeEvidence(
        await run(
          submitCompanyRegistrationEvidence({
            actor: seed.employerActor,
            documentIds: [seed.registrationDocumentId],
          })
        )
      );

      await run(
        claimReviewRequest({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const open = decodeFailure(
        await run(
          checkRecruitmentGate({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          }).pipe(
            Effect.match({
              onFailure: (error) => error,
              onSuccess: () => null,
            })
          )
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

      const missing = decodeFailure(
        await run(
          checkRecruitmentGate({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          }).pipe(
            Effect.match({
              onFailure: (error) => error,
              onSuccess: () => null,
            })
          )
        )
      );

      expect(missing?.message).toBe(
        "The Company Auditor has not seen this representative's authority."
      );
    });
  });

  it("blocks a suspended company and an inactive membership", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db, { companyStatus: "suspended" });

      const suspended = decodeCode(
        await run(
          checkRecruitmentGate({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          }).pipe(
            Effect.match({
              onFailure: (error) => error.message,
              onSuccess: () => "done",
            })
          )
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

      const inactive = decodeCode(
        await run(
          checkRecruitmentGate({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          }).pipe(
            Effect.match({
              onFailure: (error) => error.message,
              onSuccess: () => "done",
            })
          )
        )
      );

      expect(inactive).toBe(
        "An active company membership is needed to act for the company."
      );
    });
  });

  it("keeps a correction in the same request and records the history", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const first = decodeEvidence(
        await run(
          submitCompanyRegistrationEvidence({
            actor: seed.employerActor,
            documentIds: [seed.registrationDocumentId],
          })
        )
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

      const second = decodeEvidence(
        await run(
          submitCompanyRegistrationEvidence({
            actor: seed.employerActor,
            documentIds: [seed.registrationDocumentId],
          })
        )
      );

      expect(second.requestId).toBe(first.requestId);
      expect(second.revision).toBe(2);

      const submissions = await db.recruitmentSubmission.findMany({
        orderBy: { revision: "asc" },
        select: { decisionItem: true, revision: true, status: true },
        where: { requestId: first.requestId },
      });

      expect(submissions).toStrictEqual([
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

      expect(audits.map((row) => row.action)).toStrictEqual([
        "recruitment.submit",
        "recruitment.claim",
        "recruitment.decide",
        "recruitment.resubmit",
      ]);
    });
  });

  it("lets only the assigned auditor decide", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const { adminActor } = await seedMinimum(db);

      const submitted = decodeEvidence(
        await run(
          submitCompanyRegistrationEvidence({
            actor: seed.employerActor,
            documentIds: [seed.registrationDocumentId],
          })
        )
      );

      const unassigned = decodeCode(
        await run(
          codeOf(
            decideReviewRequest({
              actor: seed.auditorActor,
              decision: "approve",
              expectedRevision: submitted.revision,
              reason: "The registration matches the company record.",
              requestId: submitted.requestId,
            })
          )
        )
      );

      const admin = decodeCode(
        await run(
          codeOf(
            decideReviewRequest({
              actor: adminActor,
              decision: "approve",
              expectedRevision: submitted.revision,
              reason: "The registration matches the company record.",
              requestId: submitted.requestId,
            })
          )
        )
      );

      await run(
        assignReviewRequest({
          actor: adminActor,
          auditorId: seed.auditorActor.userId,
          requestId: submitted.requestId,
        })
      );

      const other = decodeCode(
        await run(
          codeOf(
            decideReviewRequest({
              actor: seed.otherAuditorActor,
              decision: "approve",
              expectedRevision: submitted.revision,
              reason: "The registration matches the company record.",
              requestId: submitted.requestId,
            })
          )
        )
      );

      expect(unassigned).toBe("CONFLICT");
      expect(admin).toBe("FORBIDDEN");
      expect(other).toBe("CONFLICT");

      const row = await db.recruitmentReviewRequest.findUnique({
        select: { auditorId: true, closedAt: true },
        where: { id: submitted.requestId },
      });

      expect(row).toStrictEqual({
        auditorId: seed.auditorActor.userId,
        closedAt: null,
      });
    });
  });

  it("stops an auditor who declared a conflict from claiming", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submitted = decodeEvidence(
        await run(
          submitCompanyRegistrationEvidence({
            actor: seed.employerActor,
            documentIds: [seed.registrationDocumentId],
          })
        )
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

      const claim = decodeCode(
        await run(
          codeOf(
            claimReviewRequest({
              actor: seed.auditorActor,
              requestId: submitted.requestId,
            })
          )
        )
      );

      expect(claim).toBe("CONFLICT");

      const queue = decodeRows(
        await run(
          listReviewRequests({ actor: seed.auditorActor, openOnly: true })
        )
      );

      expect(queue.map((row) => row.id)).not.toContain(submitted.requestId);

      const other = decodeReviewRow(
        await run(
          claimReviewRequest({
            actor: seed.otherAuditorActor,
            requestId: submitted.requestId,
          })
        )
      );

      expect(other.auditorId).toBe(seed.otherAuditorActor.userId);
    });
  });

  it("refuses evidence that does not belong to the company", async () => {
    await withTestDatabase(async ({ db, run }) => {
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

      const wrongOwner = decodeCode(
        await run(
          codeOf(
            submitRepresentativeEvidence({
              actor: seed.employerActor,
              documentIds: [foreign.id],
            })
          )
        )
      );

      const wrongType = decodeCode(
        await run(
          codeOf(
            submitRepresentativeEvidence({
              actor: seed.employerActor,
              documentIds: [seed.registrationDocumentId],
            })
          )
        )
      );

      expect(wrongOwner).toBe("VALIDATION");
      expect(wrongType).toBe("VALIDATION");
      await expect(db.recruitmentReviewRequest.count()).resolves.toBe(0);
    });
  });

  it("shows the employer only its own company requests", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [seed.registrationDocumentId],
        })
      );

      const own = decodeRows(
        await run(listReviewRequests({ actor: seed.employerActor }))
      );

      expect(own).toHaveLength(1);
      expect(own[0]?.kind).toBe("company_registration");
      expect(own[0]?.latestStatus).toBe("in_review");
    });
  });
});
