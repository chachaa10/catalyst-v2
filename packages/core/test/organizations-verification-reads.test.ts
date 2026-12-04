import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import {
  getCompany,
  getMoa,
  listCompanies,
  listMemberships,
  listMoas,
} from "@core/modules/organizations/organizations.public";
import {
  claimReviewRequest,
  declareReviewConflict,
  decideReviewRequest,
  getCase,
  listAuditors,
  readAuditorReviewDetail,
  readAuditorReviewEvidence,
  readRecruitmentClearance,
  submitCompanyRegistrationEvidence,
} from "@core/modules/verification/verification.public";
import { seedCase, seedMoa } from "@core/test/harness/companies.fixture";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import {
  createActor,
  seedRecruitment,
} from "@core/test/harness/recruitment.fixture";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vitest";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const companySchema = Schema.Struct({ id: Schema.String });

const companyListSchema = Schema.Array(companySchema);

const membershipSchema = Schema.Struct({
  companyName: Schema.String,
  userId: Schema.String,
});

const membershipListSchema = Schema.Array(membershipSchema);

const moaRowSchema = Schema.Struct({ companyName: Schema.String });

const moaListSchema = Schema.Array(moaRowSchema);

const moaDetailSchema = Schema.Struct({
  companyId: Schema.String,
  id: Schema.String,
});

const submissionSchema = Schema.Struct({
  requestId: Schema.String,
  revision: Schema.Finite,
});

const reviewDetailSchema = Schema.Struct({
  row: Schema.Struct({ companyId: Schema.String, id: Schema.String }),
});

const evidenceFileSchema = Schema.Struct({
  fileName: Schema.String,
  storageKey: Schema.String,
});

const clearanceSchema = Schema.Struct({
  companyReview: Schema.NullOr(Schema.String),
  companySuspended: Schema.Boolean,
  membershipActive: Schema.Boolean,
  representativeReview: Schema.NullOr(Schema.String),
});

const auditorSchema = Schema.Struct({ id: Schema.String });

const auditorListSchema = Schema.Array(auditorSchema);

const caseSchema = Schema.Struct({ id: Schema.String });

describe("the company reads", () => {
  it("shows the own company to the employer", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const row = Schema.decodeSync(companySchema)(
        await run(
          getCompany({
            actor: seed.employerActor,
            companyId: seed.companyId,
          })
        )
      );

      expect(row.id).toBe(seed.companyId);
    });
  });

  it("hides another company from the employer", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const other = await seedRecruitment(db);

      const outcome = Schema.decodeSync(Schema.String)(
        await run(
          getCompany({
            actor: seed.employerActor,
            companyId: other.companyId,
          }).pipe(codeOf)
        )
      );

      expect(outcome).toBe("NOT_FOUND");
    });
  });

  it("shows the company to the Admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const recruitment = await seedRecruitment(db);

      const row = Schema.decodeSync(companySchema)(
        await run(
          getCompany({
            actor: seed.adminActor,
            companyId: recruitment.companyId,
          })
        )
      );

      expect(row.id).toBe(recruitment.companyId);
    });
  });

  it("hides a company from an employer with no membership", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const stranger = await createActor(db, {
        name: "Stranger",
        role: UserRole.EMPLOYER,
        scopeId: seed.companyId,
        scopeType: RoleScope.COMPANY,
      });

      const outcome = Schema.decodeSync(Schema.String)(
        await run(
          getCompany({
            actor: stranger,
            companyId: seed.companyId,
          }).pipe(codeOf)
        )
      );

      expect(outcome).toBe("NOT_FOUND");
    });
  });

  it("lists the own company for the employer and filters the Admin list", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const other = await seedRecruitment(db);

      const own = Schema.decodeSync(companyListSchema)(
        await run(listCompanies({ actor: seed.employerActor, search: "" }))
      );

      expect(own.map((row) => row.id)).toStrictEqual([seed.companyId]);

      const seed2 = await seedMinimum(db);

      const admin = Schema.decodeSync(companyListSchema)(
        await run(listCompanies({ actor: seed2.adminActor, search: "" }))
      );

      expect(admin.map((row) => row.id)).toStrictEqual(
        expect.arrayContaining([seed.companyId, other.companyId])
      );
    });
  });

  it("lists the memberships of one company and no other", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      await seedRecruitment(db);
      const admin = await seedMinimum(db);

      const rowset = Schema.decodeSync(membershipListSchema)(
        await run(listMemberships({ actor: admin.adminActor, search: "" }))
      );

      expect(rowset.length).toBeGreaterThanOrEqual(2);
      expect(rowset.map((row) => row.userId)).toStrictEqual(
        expect.arrayContaining([seed.employerActor.userId])
      );
      expect(new Set(rowset.map((row) => row.companyName)).size).toBe(2);

      const own = Schema.decodeSync(membershipListSchema)(
        await run(
          listMemberships({
            actor: seed.employerActor,
            search: "",
          })
        )
      );

      expect(own.map((row) => row.userId)).toStrictEqual([
        seed.employerActor.userId,
      ]);
    });
  });

  it("lists the MOA of a company for the Admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const company = await seedRecruitment(db);
      const documentId = `document-${crypto.randomUUID()}`;
      await db.document.create({
        data: {
          declaredType: "application/pdf",
          fileName: "moa.pdf",
          id: documentId,
          ownerId: company.companyId,
          ownerType: "company",
          scanStatus: "ready",
          sizeBytes: 1024,
          storageKey: `files/2026/11/${crypto.randomUUID()}`,
          type: "moa",
          uploadedById: company.employerActor.userId,
        },
      });
      await seedMoa(db, { companyId: company.companyId, documentId });

      const rows = Schema.decodeSync(moaListSchema)(
        await run(listMoas({ actor: seed.adminActor, search: "" }))
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]?.companyName.length).toBeGreaterThan(0);
    });
  });

  it("reads one MOA by id and refuses the adviser", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const company = await seedRecruitment(db);
      const documentId = `document-${crypto.randomUUID()}`;
      await db.document.create({
        data: {
          declaredType: "application/pdf",
          fileName: "moa.pdf",
          id: documentId,
          ownerId: company.companyId,
          ownerType: "company",
          scanStatus: "ready",
          sizeBytes: 1024,
          storageKey: `files/2026/11/${crypto.randomUUID()}`,
          type: "moa",
          uploadedById: company.employerActor.userId,
        },
      });

      const moaId = await seedMoa(db, {
        companyId: company.companyId,
        documentId,
      });

      const row = Schema.decodeSync(moaDetailSchema)(
        await run(getMoa({ actor: seed.adminActor, moaId }))
      );

      expect(row.id).toBe(moaId);
      expect(row.companyId).toBe(company.companyId);

      const outcome = Schema.decodeSync(Schema.String)(
        await run(getMoa({ actor: seed.adviserActor, moaId }).pipe(codeOf))
      );

      expect(outcome).toBe("FORBIDDEN");
    });
  });

  it("refuses the MOA list for an adviser, who holds no MOA grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = Schema.decodeSync(Schema.String)(
        await run(
          listMoas({ actor: seed.adviserActor, search: "" }).pipe(codeOf)
        )
      );

      expect(outcome).toBe("FORBIDDEN");
    });
  });
});

describe("the recruitment review reads", () => {
  it("lets an auditor read the open request it may claim", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submittedRaw: unknown = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const submitted =
        Schema.decodeUnknownSync(submissionSchema)(submittedRaw);

      const detailRaw: unknown = await run(
        readAuditorReviewDetail({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const detail = Schema.decodeUnknownSync(reviewDetailSchema)(detailRaw);

      expect(detail.row.id).toBe(submitted.requestId);
      expect(detail.row.companyId).toBe(seed.companyId);
    });
  });

  it("keeps a conflicting auditor out of the request", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submittedRaw: unknown = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const submitted =
        Schema.decodeUnknownSync(submissionSchema)(submittedRaw);

      await run(
        declareReviewConflict({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const own = Schema.decodeSync(Schema.String)(
        await run(
          readAuditorReviewDetail({
            actor: seed.auditorActor,
            requestId: submitted.requestId,
          }).pipe(codeOf)
        )
      );

      expect(own).toBe("NOT_FOUND");

      const other = Schema.decodeSync(Schema.String)(
        await run(
          readAuditorReviewDetail({
            actor: seed.otherAuditorActor,
            requestId: submitted.requestId,
          }).pipe(codeOf)
        )
      );

      expect(other).toBe("done");
    });
  });

  it("closes the request to every auditor except the assigned one", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submittedRaw: unknown = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const submitted =
        Schema.decodeUnknownSync(submissionSchema)(submittedRaw);

      await run(
        claimReviewRequest({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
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

      const assignedRaw: unknown = await run(
        readAuditorReviewDetail({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const assigned =
        Schema.decodeUnknownSync(reviewDetailSchema)(assignedRaw);

      expect(assigned.row.id).toBe(submitted.requestId);

      const other = Schema.decodeSync(Schema.String)(
        await run(
          readAuditorReviewDetail({
            actor: seed.otherAuditorActor,
            requestId: submitted.requestId,
          }).pipe(codeOf)
        )
      );

      expect(other).toBe("NOT_FOUND");
    });
  });

  it("refuses the review read to a role that is not the auditor", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submittedRaw: unknown = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const submitted =
        Schema.decodeUnknownSync(submissionSchema)(submittedRaw);

      const outcome = Schema.decodeSync(Schema.String)(
        await run(
          readAuditorReviewDetail({
            actor: seed.employerActor,
            requestId: submitted.requestId,
          }).pipe(codeOf)
        )
      );

      expect(outcome).toBe("FORBIDDEN");
    });
  });

  it("reads the evidence file for the auditor on the request", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submittedRaw: unknown = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const submitted =
        Schema.decodeUnknownSync(submissionSchema)(submittedRaw);

      const fileRaw: unknown = await run(
        readAuditorReviewEvidence({
          actor: seed.auditorActor,
          documentId: seed.registrationDocumentId,
          requestId: submitted.requestId,
        })
      );

      const file = Schema.decodeUnknownSync(evidenceFileSchema)(fileRaw);

      expect(file.fileName.length).toBeGreaterThan(0);
      expect(file.storageKey.length).toBeGreaterThan(0);
    });
  });

  it("keeps a conflicting auditor out of the evidence file", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const submittedRaw: unknown = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const submitted =
        Schema.decodeUnknownSync(submissionSchema)(submittedRaw);

      await run(
        declareReviewConflict({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const outcome = Schema.decodeSync(Schema.String)(
        await run(
          readAuditorReviewEvidence({
            actor: seed.auditorActor,
            documentId: seed.registrationDocumentId,
            requestId: submitted.requestId,
          }).pipe(codeOf)
        )
      );

      expect(outcome).toBe("NOT_FOUND");
    });
  });

  it("reads the recruitment clearance of the own company", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const clearance = Schema.decodeSync(clearanceSchema)(
        await run(
          readRecruitmentClearance({
            companyId: seed.companyId,
            userId: seed.employerActor.userId,
          })
        )
      );

      expect(clearance).toStrictEqual({
        companyReview: null,
        companySuspended: false,
        membershipActive: true,
        representativeReview: null,
      });
    });
  });

  it("lists the auditors for the assignment", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const admin = await seedMinimum(db);

      const rows = Schema.decodeSync(auditorListSchema)(
        await run(listAuditors({ actor: admin.adminActor }))
      );

      expect(rows.map((row) => row.id)).toStrictEqual(
        expect.arrayContaining([
          seed.auditorActor.userId,
          seed.otherAuditorActor.userId,
        ])
      );
    });
  });

  it("refuses the auditor list for an employer", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const outcome = Schema.decodeSync(Schema.String)(
        await run(listAuditors({ actor: seed.employerActor }).pipe(codeOf))
      );

      expect(outcome).toBe("FORBIDDEN");
    });
  });
});

describe("the verification case read", () => {
  it("shows the case to its assigned auditor and hides it from another", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const company = await seedRecruitment(db);

      const { caseId } = await seedCase(db, {
        auditorId: seed.auditorActor.userId,
        companyId: company.companyId,
        programId: seed.programId,
        termId: seed.termId,
      });

      const caseRaw: unknown = await run(
        getCase({
          actor: seed.auditorActor,
          caseId,
        })
      );

      const mine = Schema.decodeUnknownSync(caseSchema)(caseRaw);

      expect(mine.id).toBe(caseId);

      const other = Schema.decodeSync(Schema.String)(
        await run(
          getCase({
            actor: company.otherAuditorActor,
            caseId,
          }).pipe(codeOf)
        )
      );

      expect(other).toBe("NOT_FOUND");
    });
  });
});
