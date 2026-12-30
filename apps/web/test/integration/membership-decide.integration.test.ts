import type { Actor } from "@catalyst-v2/core/identity";
import { decideMembership } from "@catalyst-v2/core/organizations";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const seedUser = async (
  db: Database,
  institutionId: bigint,
  input: { email: string; name: string; slug: string }
) =>
  await db.user.create({
    data: {
      email: input.email,
      givenName: input.name,
      institutionId,
      name: input.name,
      role: "company_representative",
      slug: input.slug,
      status: "active",
      surname: "Claimant",
    },
  });

const seedAuditor = async (db: Database, institutionId: string) => {
  const auditor = await db.user.create({
    data: {
      email: "membership-decide-auditor@test.local",
      givenName: "Audit",
      institutionId: BigInt(institutionId),
      name: "Audit Reviewer",
      role: "auditor",
      slug: "membership-decide-auditor",
      status: "active",
      surname: "Reviewer",
    },
  });

  return {
    assignmentId: auditor.slug,
    role: "auditor",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(auditor.id),
  } satisfies Actor;
};

interface Fixture {
  readonly claimApproved: string;
  readonly claimHeld: string;
  readonly claimPending: string;
  readonly claimantHeld: bigint;
  readonly claimantPending: bigint;
  readonly companyHeld: bigint;
  readonly companyPending: bigint;
  readonly otherEmployerId: bigint;
}

const seedFixture = async (db: Database, institutionId: string) => {
  const institution = BigInt(institutionId);

  const claimantPending = await seedUser(db, institution, {
    email: "pending-claimant@test.local",
    name: "Pending Claimant",
    slug: "pending-claimant",
  });

  const claimantHeld = await seedUser(db, institution, {
    email: "held-claimant@test.local",
    name: "Held Claimant",
    slug: "held-claimant",
  });

  const otherEmployer = await seedUser(db, institution, {
    email: "other-employer@test.local",
    name: "Other Employer",
    slug: "other-employer",
  });

  const companyPending = await db.company.create({
    data: {
      address: "1 Pending Street",
      contactEmail: "pending@example.com",
      contactPhone: "+63 2 555 0101",
      industry: "Technology",
      institutionId: institution,
      registeredName: "Pending Company",
      slug: "pending-company",
      source: "employer_registered",
      status: "draft",
    },
  });

  const companyHeld = await db.company.create({
    data: {
      address: "2 Held Street",
      contactEmail: "held@example.com",
      contactPhone: "+63 2 555 0102",
      employerUserId: claimantHeld.id,
      industry: "Technology",
      institutionId: institution,
      registeredName: "Held Company",
      slug: "held-company",
      source: "employer_registered",
      status: "draft",
    },
  });

  const companyOther = await db.company.create({
    data: {
      address: "3 Other Street",
      contactEmail: "other@example.com",
      contactPhone: "+63 2 555 0103",
      employerUserId: otherEmployer.id,
      industry: "Technology",
      institutionId: institution,
      registeredName: "Other Company",
      slug: "other-company",
      source: "employer_registered",
      status: "draft",
    },
  });

  const proof = await db.file.create({
    data: {
      mimeType: "application/pdf",
      originalFilename: "proof-of-authority.pdf",
      sizeBytes: 1234n,
      slug: "membership-decide-proof",
      storageKey: "test/membership-decide-proof.pdf",
      uploadedById: claimantPending.id,
    },
  });

  await db.employerClaim.create({
    data: {
      claimantId: claimantPending.id,
      companyId: companyPending.id,
      proofFileId: proof.id,
      slug: "claim-pending-clean",
      status: "pending",
    },
  });
  await db.employerClaim.create({
    data: {
      claimantId: claimantHeld.id,
      companyId: companyPending.id,
      proofFileId: proof.id,
      slug: "claim-pending-held",
      status: "pending",
    },
  });
  await db.employerClaim.create({
    data: {
      claimantId: claimantPending.id,
      companyId: companyOther.id,
      proofFileId: proof.id,
      slug: "claim-approved-other",
      status: "approved",
    },
  });

  return {
    claimApproved: "claim-approved-other",
    claimHeld: "claim-pending-held",
    claimPending: "claim-pending-clean",
    claimantHeld: claimantHeld.id,
    claimantPending: claimantPending.id,
    companyHeld: companyHeld.id,
    companyPending: companyPending.id,
    otherEmployerId: otherEmployer.id,
  } satisfies Fixture;
};

describe("decideMembership error mapping", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("denies Admin membership decisions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const fixture = await seedFixture(db, institutionId);

      const outcome = await run(
        outcomeOf(
          decideMembership({
            actor,
            decision: "approve",
            membershipId: fixture.claimPending,
            reason: "",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      });
    });
  });

  it("returns NOT_FOUND for a missing membership instead of DATABASE", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const actor = await seedAuditor(db, institutionId);

      const outcome = await run(
        outcomeOf(
          decideMembership({
            actor,
            decision: "reject",
            membershipId: "Probe500Place-missing",
            reason: "Probe500Place missing membership check",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "NOT_FOUND",
        message: "Membership not found.",
      });
    });
  });

  it("returns CONFLICT when approving an already active membership", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const actor = await seedAuditor(db, institutionId);
      const fixture = await seedFixture(db, institutionId);

      const outcome = await run(
        outcomeOf(
          decideMembership({
            actor,
            decision: "approve",
            membershipId: fixture.claimApproved,
            reason: "",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message: "This membership cannot take that decision.",
      });
    });
  });

  it("returns CONFLICT when the claimant already holds another company", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const actor = await seedAuditor(db, institutionId);
      const fixture = await seedFixture(db, institutionId);

      const outcome = await run(
        outcomeOf(
          decideMembership({
            actor,
            decision: "approve",
            membershipId: fixture.claimHeld,
            reason: "",
          })
        )
      );

      expect(outcome).toStrictEqual({
        code: "CONFLICT",
        message:
          "This employer already belongs to another company in this institution.",
      });
    });
  });

  it("revokes an active membership when another user holds the company", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const actor = await seedAuditor(db, institutionId);
      const fixture = await seedFixture(db, institutionId);

      const revoked = await run(
        decideMembership({
          actor,
          decision: "revoke",
          membershipId: fixture.claimApproved,
          reason: "Probe500Place revoke mismatch check",
        })
      );

      const storedClaim = await db.employerClaim.findUniqueOrThrow({
        where: { slug: fixture.claimApproved },
      });

      const storedCompany = await db.company.findUniqueOrThrow({
        where: { slug: "other-company" },
      });

      expect({
        employerUserId: storedCompany.employerUserId,
        id: revoked.id,
        reviewReason: storedClaim.reviewReason,
        status: revoked.status,
        storedStatus: storedClaim.status,
      }).toStrictEqual({
        employerUserId: fixture.otherEmployerId,
        id: fixture.claimApproved,
        reviewReason: "Probe500Place revoke mismatch check",
        status: "revoked",
        storedStatus: "cancelled",
      });
    });
  });

  it("approves a clean pending membership and assigns the employer", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const actor = await seedAuditor(db, institutionId);
      const fixture = await seedFixture(db, institutionId);

      const approved = await run(
        decideMembership({
          actor,
          decision: "approve",
          membershipId: fixture.claimPending,
          reason: "",
        })
      );

      expect({ id: approved.id, status: approved.status }).toStrictEqual({
        id: fixture.claimPending,
        status: "active",
      });

      const company = await db.company.findUnique({
        where: { id: fixture.companyPending },
      });

      expect(company?.employerUserId).toBe(fixture.claimantPending);
    });
  });
});
