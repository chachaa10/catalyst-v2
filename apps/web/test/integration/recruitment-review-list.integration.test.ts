import type { Actor } from "@catalyst-v2/core/identity";
import { listReviewRequests } from "@catalyst-v2/core/verification";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

describe("recruitment review request listing", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("returns owned requests with batched document, reviewer and proof facts", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const admin = await seedAdmin(db);
      const institution = BigInt(admin.institutionId);

      const auditor = await db.orm.public.User.create({
        email: "list-auditor@test.local",
        givenName: "List",
        institutionId: institution,
        name: "List Auditor",
        role: "auditor",
        slug: "list-auditor",
        status: "active",
        surname: "Auditor",
      });

      const latestReviewer = await db.orm.public.User.create({
        email: "latest-reviewer@test.local",
        givenName: "Latest",
        institutionId: institution,
        name: "Latest Reviewer",
        role: "auditor",
        slug: "latest-reviewer",
        status: "active",
        surname: "Reviewer",
      });

      const earlierReviewer = await db.orm.public.User.create({
        email: "earlier-reviewer@test.local",
        givenName: "Earlier",
        institutionId: institution,
        name: "Earlier Reviewer",
        role: "auditor",
        slug: "earlier-reviewer",
        status: "active",
        surname: "Reviewer",
      });

      const file = await db.orm.public.File.create({
        mimeType: "application/pdf",
        originalFilename: "listing.pdf",
        sizeBytes: 1024n,
        slug: "list-file",
        storageKey: "test/list-file.pdf",
        uploadedById: auditor.id,
      });

      const companyA = await db.orm.public.Company.create({
        address: "1 Listing Street",
        contactEmail: "a@list.example",
        contactPhone: "123",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        industry: "Technology",
        institutionId: institution,
        registeredName: "Listing Alpha",
        registrationNumber: "LIST-001",
        slug: "list-company-a",
        source: "employer_registered",
        status: "pending_verification",
        updatedAt: new Date("2026-01-05T00:00:00.000Z"),
      });

      const companyB = await db.orm.public.Company.create({
        address: "2 Listing Street",
        contactEmail: "b@list.example",
        contactPhone: "456",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        industry: "Retail",
        institutionId: institution,
        registeredName: "Listing Beta",
        registrationNumber: "LIST-002",
        slug: "list-company-b",
        source: "employer_registered",
        status: "verified",
        updatedAt: new Date("2026-01-06T00:00:00.000Z"),
      });

      await db.orm.public.CompanyDocument.create({
        companyId: companyA.id,
        createdAt: new Date("2025-12-20T00:00:00.000Z"),
        documentType: "registration",
        fileId: file.id,
        slug: "list-company-a-registration-v1",
        status: "superseded",
        versionNo: 1,
      });

      await db.orm.public.CompanyDocument.create({
        companyId: companyA.id,
        createdAt: new Date("2026-01-03T00:00:00.000Z"),
        documentType: "registration",
        fileId: file.id,
        slug: "list-company-a-registration-v2",
        status: "submitted",
        versionNo: 2,
      });

      await db.orm.public.CompanyDocument.create({
        companyId: companyA.id,
        createdAt: new Date("2026-02-01T00:00:00.000Z"),
        documentType: "proof_of_authority",
        fileId: file.id,
        reviewFeedback: "Upload a clearer copy",
        slug: "list-company-a-proof-v1",
        status: "submitted",
        updatedAt: new Date("2026-02-02T00:00:00.000Z"),
        versionNo: 1,
      });

      await db.orm.public.CompanyDocument.create({
        companyId: companyB.id,
        createdAt: new Date("2026-02-10T00:00:00.000Z"),
        documentType: "proof_of_authority",
        fileId: file.id,
        reviewFeedback: "Approved",
        slug: "list-company-b-proof-v2",
        status: "accepted",
        updatedAt: new Date("2026-02-12T00:00:00.000Z"),
        versionNo: 2,
      });

      await db.orm.public.CompanyVerificationReview.create({
        companyId: companyA.id,
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        decision: "revision_requested",
        newStatus: "needs_revision",
        reviewerId: earlierReviewer.id,
        slug: "list-company-a-review-1",
      });

      await db.orm.public.CompanyVerificationReview.create({
        companyId: companyA.id,
        createdAt: new Date("2026-01-04T00:00:00.000Z"),
        decision: "approved",
        newStatus: "pending_verification",
        reviewerId: latestReviewer.id,
        slug: "list-company-a-review-2",
      });

      const representativeA = await db.orm.public.CompanyRepresentative.create({
        companyId: companyA.id,
        createdAt: new Date("2026-01-03T00:00:00.000Z"),
        email: "rep-a@list.example",
        fullName: "Representative Alpha",
        isAuthorizedRepresentative: false,
        slug: "list-rep-a",
        status: "active",
        updatedAt: new Date("2026-02-01T00:00:00.000Z"),
      });

      const representativeB = await db.orm.public.CompanyRepresentative.create({
        companyId: companyB.id,
        createdAt: new Date("2026-01-04T00:00:00.000Z"),
        email: "rep-b@list.example",
        fullName: "Representative Beta",
        isAuthorizedRepresentative: true,
        slug: "list-rep-b",
        status: "active",
        updatedAt: new Date("2026-03-01T00:00:00.000Z"),
      });

      const requestBase = {
        applicantId: auditor.id,
        city: "City",
        industry: "Technology",
        institutionId: institution,
        organizationType: "Private",
        ownerId: auditor.id,
        province: "Province",
        status: "submitted" as const,
      };

      await db.orm.public.VerificationRequest.create({
        ...requestBase,
        companyName: companyA.registeredName,
        kind: "registration",
        reference: companyA.slug,
      });

      await db.orm.public.VerificationRequest.create({
        ...requestBase,
        companyName: companyA.registeredName,
        kind: "registration",
        reference: representativeA.slug,
      });

      await db.orm.public.VerificationRequest.create({
        ...requestBase,
        companyName: companyB.registeredName,
        kind: "registration",
        reference: companyB.slug,
      });

      await db.orm.public.VerificationRequest.create({
        ...requestBase,
        companyName: companyB.registeredName,
        completedAt: new Date("2026-03-02T00:00:00.000Z"),
        kind: "registration",
        reference: representativeB.slug,
      });

      const auditorActor: Actor = {
        assignmentId: auditor.slug,
        role: "auditor",
        scopeId: admin.institutionId,
        scopeType: "institution",
        userId: String(auditor.id),
      };

      const alphaRows = await run(
        listReviewRequests({
          actor: auditorActor,
          companyId: companyA.slug,
          openOnly: true,
        })
      );

      expect(alphaRows).toStrictEqual([
        {
          company_managerId: String(latestReviewer.id),
          company_managerName: "Latest Reviewer",
          closedAt: null,
          companyId: "list-company-a",
          companyName: "Listing Alpha",
          conflicted: false,
          createdAt: "2026-01-01T00:00:00.000Z",
          decisionReason: null,
          id: "list-company-a",
          kind: "company_registration",
          latestRevision: 2,
          latestStatus: "in_review",
          membershipId: null,
          registrationNumber: "LIST-001",
          submittedAt: "2026-01-03T00:00:00.000Z",
        },
        {
          company_managerId: null,
          company_managerName: null,
          closedAt: null,
          companyId: "list-company-a",
          companyName: "Listing Alpha",
          conflicted: false,
          createdAt: "2026-01-03T00:00:00.000Z",
          decisionReason: "Upload a clearer copy",
          id: "list-rep-a",
          kind: "representative_authority",
          latestRevision: 1,
          latestStatus: "in_review",
          membershipId: "list-rep-a",
          registrationNumber: "LIST-001",
          submittedAt: "2026-02-02T00:00:00.000Z",
        },
      ]);

      const ownedWithCompletedRep = await run(
        listReviewRequests({ actor: auditorActor, openOnly: true })
      );

      expect(ownedWithCompletedRep.map((row) => row.id)).toStrictEqual([
        "list-rep-a",
      ]);

      const betaRows = await run(
        listReviewRequests({
          actor: auditorActor,
          companyId: companyB.slug,
          openOnly: true,
        })
      );

      expect(betaRows.map((row) => row.id)).toStrictEqual(["list-company-b"]);

      const employerActor: Actor = {
        assignmentId: "list-employer",
        role: "company_representative",
        scopeId: companyB.slug,
        scopeType: "company",
        userId: String(auditor.id),
      };

      const closedRows = await run(
        listReviewRequests({ actor: employerActor, openOnly: false })
      );

      const openRows = await run(
        listReviewRequests({ actor: employerActor, openOnly: true })
      );

      expect({
        closed: closedRows.map((row) => ({
          closedAt: row.closedAt,
          id: row.id,
          latestStatus: row.latestStatus,
          submittedAt: row.submittedAt,
        })),
        open: openRows.map((row) => row.id),
      }).toStrictEqual({
        closed: [
          {
            closedAt: "2026-01-06T00:00:00.000Z",
            id: "list-company-b",
            latestStatus: "approved",
            submittedAt: null,
          },
          {
            closedAt: "2026-03-01T00:00:00.000Z",
            id: "list-rep-b",
            latestStatus: "approved",
            submittedAt: "2026-02-12T00:00:00.000Z",
          },
        ],
        open: [],
      });
    });
  });
});
