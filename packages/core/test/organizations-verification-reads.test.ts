/**
 * The company and MOA reads, and the auditor review reads.
 * Each test drives the public facade against a real database.
 */
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  getCompany,
  getMoa,
  listCompanies,
  listMemberships,
  listMoas,
} from "../src/modules/organizations/organizations.public";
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
} from "../src/modules/verification/verification.public";
import { seedCase, seedMoa } from "./harness/companies-fixtures";
import { withTestDatabase } from "./harness/database";
import { seedMinimum } from "./harness/fixtures";
import { createActor, seedRecruitment } from "./harness/recruitment-fixtures";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

describe("the company reads", () => {
  it("shows the own company to the employer", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const row = await run(
        getCompany({
          actor: seed.employerActor,
          companyId: seed.companyId,
        })
      );

      expect(row.id).toBe(seed.companyId);
    }));

  it("hides another company from the employer", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const other = await seedRecruitment(db);

      const outcome = await run(
        getCompany({
          actor: seed.employerActor,
          companyId: other.companyId,
        }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("shows the company to the Admin", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const recruitment = await seedRecruitment(db);

      const row = await run(
        getCompany({
          actor: seed.adminActor,
          companyId: recruitment.companyId,
        })
      );

      expect(row.id).toBe(recruitment.companyId);
    }));

  it("hides a company from an employer with no membership", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const stranger = await createActor(db, {
        name: "Stranger",
        role: UserRole.EMPLOYER,
        scopeId: seed.companyId,
        scopeType: RoleScope.COMPANY,
      });

      const outcome = await run(
        getCompany({ actor: stranger, companyId: seed.companyId }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("lists the own company for the employer and filters the Admin list", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const other = await seedRecruitment(db);

      const own = await run(
        listCompanies({ actor: seed.employerActor, search: "" })
      );
      expect(own.map((row) => row.id)).toStrictEqual([seed.companyId]);

      const seed2 = await seedMinimum(db);
      const admin = await run(
        listCompanies({ actor: seed2.adminActor, search: "" })
      );
      expect(admin.map((row) => row.id)).toEqual(
        expect.arrayContaining([seed.companyId, other.companyId])
      );
    }));

  it("lists the memberships of one company and no other", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const other = await seedRecruitment(db);
      const admin = await seedMinimum(db);

      const rowset = await run(
        listMemberships({ actor: admin.adminActor, search: "" })
      );
      expect(rowset.length).toBeGreaterThanOrEqual(2);
      expect(rowset.map((row) => row.userId)).toEqual(
        expect.arrayContaining([seed.employerActor.userId])
      );
      expect(new Set(rowset.map((row) => row.companyName)).size).toBe(2);
      void other;

      const own = await run(
        listMemberships({
          actor: seed.employerActor,
          search: "",
        })
      );
      expect(own.map((row) => row.userId)).toStrictEqual([
        seed.employerActor.userId,
      ]);
    }));

  it("lists the MOA of a company for the Admin", () =>
    withTestDatabase(async ({ db, run }) => {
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

      const rows = await run(listMoas({ actor: seed.adminActor, search: "" }));

      expect(rows.length).toBe(1);
      expect(rows[0]?.companyName.length).toBeGreaterThan(0);
    }));

  it("reads one MOA by id and refuses the adviser", () =>
    withTestDatabase(async ({ db, run }) => {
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

      const row = await run(getMoa({ actor: seed.adminActor, moaId }));
      expect(row.id).toBe(moaId);
      expect(row.companyId).toBe(company.companyId);

      const outcome = await run(
        getMoa({ actor: seed.adviserActor, moaId }).pipe(codeOf)
      );
      expect(outcome).toBe("FORBIDDEN");
    }));

  it("refuses the MOA list for an adviser, who holds no MOA grant", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const outcome = await run(
        listMoas({ actor: seed.adviserActor, search: "" }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    }));
});

describe("the recruitment review reads", () => {
  it("lets an auditor read the open request it may claim", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const detail = await run(
        readAuditorReviewDetail({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      expect(detail.row.id).toBe(submitted.requestId);
      expect(detail.row.companyId).toBe(seed.companyId);
    }));

  it("keeps a conflicting auditor out of the request", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      await run(
        declareReviewConflict({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const own = await run(
        readAuditorReviewDetail({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        }).pipe(codeOf)
      );
      expect(own).toBe("NOT_FOUND");

      const other = await run(
        readAuditorReviewDetail({
          actor: seed.otherAuditorActor,
          requestId: submitted.requestId,
        }).pipe(codeOf)
      );
      expect(other).toBe("done");
    }));

  it("closes the request to every auditor except the assigned one", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );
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

      const assigned = await run(
        readAuditorReviewDetail({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );
      expect(assigned.row.id).toBe(submitted.requestId);

      const other = await run(
        readAuditorReviewDetail({
          actor: seed.otherAuditorActor,
          requestId: submitted.requestId,
        }).pipe(codeOf)
      );
      expect(other).toBe("NOT_FOUND");
    }));

  it("refuses the review read to a role that is not the auditor", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const outcome = await run(
        readAuditorReviewDetail({
          actor: seed.employerActor,
          requestId: submitted.requestId,
        }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    }));

  it("reads the evidence file for the auditor on the request", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );

      const file = await run(
        readAuditorReviewEvidence({
          actor: seed.auditorActor,
          documentId: seed.registrationDocumentId,
          requestId: submitted.requestId,
        })
      );

      expect(file.fileName.length).toBeGreaterThan(0);
      expect(file.storageKey.length).toBeGreaterThan(0);
    }));

  it("keeps a conflicting auditor out of the evidence file", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const submitted = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          companyName: "Dela Cruz Trading",
          documentIds: [seed.registrationDocumentId],
          registrationNumber: "SEC-9001",
        })
      );
      await run(
        declareReviewConflict({
          actor: seed.auditorActor,
          requestId: submitted.requestId,
        })
      );

      const outcome = await run(
        readAuditorReviewEvidence({
          actor: seed.auditorActor,
          documentId: seed.registrationDocumentId,
          requestId: submitted.requestId,
        }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("reads the recruitment clearance of the own company", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const clearance = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );

      expect(clearance).toStrictEqual({
        companyReview: null,
        companySuspended: false,
        membershipActive: true,
        representativeReview: null,
      });
    }));

  it("lists the auditors for the assignment", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const admin = await seedMinimum(db);

      const rows = await run(listAuditors({ actor: admin.adminActor }));

      expect(rows.map((row) => row.id)).toEqual(
        expect.arrayContaining([
          seed.auditorActor.userId,
          seed.otherAuditorActor.userId,
        ])
      );
    }));

  it("refuses the auditor list for an employer", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);

      const outcome = await run(
        listAuditors({ actor: seed.employerActor }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    }));
});

describe("the verification case read", () => {
  it("shows the case to its assigned auditor and hides it from another", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const company = await seedRecruitment(db);
      const { caseId } = await seedCase(db, {
        auditorId: seed.auditorActor.userId,
        companyId: company.companyId,
        programId: seed.programId,
        termId: seed.termId,
      });

      const mine = await run(
        getCase({
          actor: seed.auditorActor,
          caseId,
        })
      );
      expect(mine.id).toBe(caseId);

      const other = await run(
        getCase({
          actor: company.otherAuditorActor,
          caseId,
        }).pipe(codeOf)
      );
      expect(other).toBe("NOT_FOUND");
    }));
});
