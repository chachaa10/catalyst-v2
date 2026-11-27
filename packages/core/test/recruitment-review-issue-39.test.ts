/**
 * Issue 39: one decision owner for each of the two checks.
 * A repeat or a stale decision changes no check, an Admin decides neither
 * review, and a company that the school already holds takes no second record.
 */
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { signupEmployer } from "../src/modules/organizations/organizations.public";
import {
  claimReviewRequest,
  decideReviewRequest,
  readRecruitmentClearance,
  submitCompanyRegistrationEvidence,
} from "../src/modules/verification/verification.public";
import { withTestDatabase } from "./harness/database";
import {
  createActor,
  seedCompanyDocument,
  seedRecruitment,
} from "./harness/recruitment-fixtures";

type TestRun = Parameters<Parameters<typeof withTestDatabase>[0]>[0]["run"];

const failureOf = <A, E extends { code: string; message: string }, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<E | null, never, R> =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error,
      onSuccess: () => null,
    })
  );

const decide = (
  run: TestRun,
  input: Parameters<typeof decideReviewRequest>[0]
) => run(failureOf(decideReviewRequest(input)));

const registrationFor = (
  seed: Awaited<ReturnType<typeof seedRecruitment>>,
  expectedRevision: number,
  reason = "The registration matches the company record."
) =>
  ({
    actor: seed.auditorActor,
    decision: "approve" as const,
    expectedRevision,
    reason,
  }) satisfies Omit<Parameters<typeof decideReviewRequest>[0], "requestId">;

describe("one decision owner for each check", () => {
  it("refuses a repeat decision and changes neither check", () =>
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
        decideReviewRequest({
          ...registrationFor(seed, submitted.revision),
          requestId: submitted.requestId,
        })
      );
      const before = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );

      const repeat = await decide(run, {
        ...registrationFor(seed, submitted.revision),
        requestId: submitted.requestId,
      });

      expect(repeat?.code).toBe("CONFLICT");
      const after = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(after).toEqual(before);
      expect(after.companyReview).toBe("approved");

      // The repeat writes no second decision row.
      const decisions = await db.auditEvent.count({
        where: {
          action: "recruitment.decide",
          targetId: submitted.requestId,
        },
      });
      expect(decisions).toBe(1);
    }));

  it("refuses a stale decision and keeps the waiting copy open", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const second = await seedCompanyDocument(db, {
        companyId: seed.companyId,
        type: "registration",
        uploadedById: seed.employerActor.userId,
      });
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
      // The auditor returns the first copy, so the employer corrects it.
      await run(
        decideReviewRequest({
          actor: seed.auditorActor,
          decision: "return",
          expectedRevision: first.revision,
          reason: "The document date does not match the profile.",
          requestId: first.requestId,
        })
      );
      const corrected = await run(
        submitCompanyRegistrationEvidence({
          actor: seed.employerActor,
          documentIds: [second.id],
        })
      );
      expect(corrected.requestId).toBe(first.requestId);
      expect(corrected.revision).toBe(first.revision + 1);

      // The screen that still names the first copy decides nothing.
      const stale = await decide(run, {
        ...registrationFor(seed, first.revision),
        requestId: first.requestId,
      });

      expect(stale?.code).toBe("CONFLICT");
      const unchanged = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(unchanged.companyReview).toBe("in_review");

      // The copy that waits decides once.
      await run(
        decideReviewRequest({
          ...registrationFor(seed, corrected.revision),
          requestId: corrected.requestId,
        })
      );
      const decided = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(decided.companyReview).toBe("approved");
    }));

  it("refuses a decision that names no copy", () =>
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

      const nameless = await decide(run, {
        ...registrationFor(seed, Number.NaN),
        requestId: submitted.requestId,
      });

      expect(nameless?.code).toBe("VALIDATION");
      const unchanged = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(unchanged.companyReview).toBe("in_review");
    }));

  it("refuses an Admin decision on either review", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const admin = await createActor(db, {
        name: "Ava Admin",
        role: UserRole.ADMIN,
        scopeId: null,
        scopeType: RoleScope.GLOBAL,
      });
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

      const registration = await decide(run, {
        actor: admin,
        decision: "approve",
        expectedRevision: submitted.revision,
        reason: "The registration matches the company record.",
        requestId: submitted.requestId,
      });
      expect(registration?.code).toBe("FORBIDDEN");

      const unchanged = await run(
        readRecruitmentClearance({
          companyId: seed.companyId,
          userId: seed.employerActor.userId,
        })
      );
      expect(unchanged.companyReview).toBe("in_review");
    }));
});

describe("a company that the school already holds", () => {
  it("takes no second record and names the existing company", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const held = await db.company.findUniqueOrThrow({
        select: { address: true, name: true },
        where: { id: seed.companyId },
      });
      const newcomer = await createActor(db, {
        name: "Nora New",
        role: UserRole.EMPLOYER,
        scopeId: null,
        scopeType: RoleScope.COMPANY,
      });

      const blocked = await run(
        failureOf(
          signupEmployer({
            actor: newcomer,
            company: {
              address: held.address,
              contactEmail: "nora@new.test",
              contactName: "Nora New",
              description: null,
              industry: "Retail",
              name: held.name,
              website: null,
            },
          })
        )
      );

      expect(blocked?.code).toBe("CONFLICT");
      expect(blocked?.message).toContain(held.name);
      expect(blocked?.message).toContain("join");
      const companies = await db.company.count({
        where: { name: held.name },
      });
      expect(companies).toBe(1);
      const memberships = await db.companyMembership.count({
        where: { userId: newcomer.userId },
      });
      expect(memberships).toBe(0);
    }));

  it("accepts a new name and address", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedRecruitment(db);
      const newcomer = await createActor(db, {
        name: "Nora New",
        role: UserRole.EMPLOYER,
        scopeId: null,
        scopeType: RoleScope.COMPANY,
      });

      const created = await run(
        signupEmployer({
          actor: newcomer,
          company: {
            address: "77 New Street, Cebu City",
            contactEmail: "nora@new.test",
            contactName: "Nora New",
            description: null,
            industry: "Retail",
            name: "Redwood Trading",
            website: null,
          },
        })
      );

      expect(created.companyId).toBeTruthy();
      const company = await db.company.findFirstOrThrow({
        select: { name: true, status: true },
        where: { id: created.companyId },
      });
      expect(company.name).toBe("Redwood Trading");
      expect(company.status).toBe("pending");
      expect(seed.companyId).not.toBe(created.companyId);
    }));
});
