import { defaultGrantsFor } from "@core/modules/identity/identity.public";
import {
  decideCompany,
  decideMembership,
  decideMoa,
  resubmitCompany,
  signupEmployer,
} from "@core/modules/organizations/organizations.public";
import type { CompanyProfileInput } from "@core/modules/organizations/organizations.public";
import {
  assignCase,
  closeCasesForTerm,
  listCases,
  reassignCase,
  reopenCase,
} from "@core/modules/verification/verification.public";
import {
  daysBefore,
  endTerm,
  seedAuditor,
  seedCase,
  seedCompany,
  seedDocument,
  seedEmployer,
  seedMembership,
  seedMoa,
} from "@core/test/harness/companies.fixture";
import { withTestDatabase } from "@core/test/harness/database";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const companyInput = (overrides: Partial<CompanyProfileInput> = {}) => ({
  address: "12 Mabini Street, Cebu City",
  contactEmail: "owner@company.test",
  contactName: "Rosa Cruz",
  description: null,
  industry: "Manufacturing",
  name: `Dela Cruz Trading ${Math.random().toString(36).slice(2, 8)}`,
  website: null,
  ...overrides,
});

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

describe("company lifecycle", () => {
  it("the signup creates a pending company and a pending membership", async () => {
    await withTestDatabase(async ({ db, run }) => {
      await seedMinimum(db);
      const { actor } = await seedEmployer(db);

      const result = await run(
        signupEmployer({ actor, company: companyInput() })
      );

      const company = await db.company.findUniqueOrThrow({
        where: { id: result.companyId },
      });

      expect({
        createdById: company.createdById,
        status: company.status,
      }).toStrictEqual({ createdById: actor.userId, status: "pending" });

      const membership = await db.companyMembership.findUniqueOrThrow({
        where: { id: result.membershipId },
      });

      expect({
        status: membership.status,
        userId: membership.userId,
      }).toStrictEqual({ status: "pending", userId: actor.userId });

      const rows = await db.auditEvent.findMany({
        where: { actorId: actor.userId },
      });

      expect({
        actions: rows.map((row) => row.action).toSorted(),
        allDone: rows.every((row) => row.outcome === "done"),
      }).toStrictEqual({
        actions: ["company.create", "membership.create"],
        allDone: true,
      });
    });
  });

  it("the approve decision sets the company to approved", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
      });

      await run(
        decideCompany({
          actor: seed.adminActor,
          companyId: company.companyId,
          decision: "approve",
          reason: "",
        })
      );

      const row = await db.company.findUniqueOrThrow({
        where: { id: company.companyId },
      });

      expect(row.status).toBe("approved");
      expect(row.approvedById).toBe(seed.adminActor.userId);

      const audit = await db.auditEvent.findMany({
        where: { targetId: company.companyId, targetType: "company" },
      });

      expect(audit).toHaveLength(1);
      expect(audit[0]?.action).toBe("company.decide");
      expect(audit[0]?.outcome).toBe("done");
    });
  });

  it("the reject decision needs a reason and keeps it", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
      });

      const denied = await run(
        codeOf(
          decideCompany({
            actor: seed.adminActor,
            companyId: company.companyId,
            decision: "reject",
            reason: "   ",
          })
        )
      );

      expect(denied).toBe("VALIDATION");

      const pending = await db.company.findUniqueOrThrow({
        where: { id: company.companyId },
      });

      expect(pending.status).toBe("pending");

      await run(
        decideCompany({
          actor: seed.adminActor,
          companyId: company.companyId,
          decision: "reject",
          reason: "The address does not match the licence.",
        })
      );

      const row = await db.company.findUniqueOrThrow({
        where: { id: company.companyId },
      });

      expect(row.status).toBe("rejected");
      expect(row.rejectionReason).toBe(
        "The address does not match the licence."
      );

      const audit = await db.auditEvent.findMany({
        where: { targetId: company.companyId, targetType: "company" },
      });

      expect(audit[0]?.reason).toBe("The address does not match the licence.");
    });
  });

  it("the suspend and reinstate decisions need a reason", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const noReason = await run(
        codeOf(
          decideCompany({
            actor: seed.adminActor,
            companyId: company.companyId,
            decision: "suspend",
            reason: "",
          })
        )
      );

      expect(noReason).toBe("VALIDATION");

      await run(
        decideCompany({
          actor: seed.adminActor,
          companyId: company.companyId,
          decision: "suspend",
          reason: "The licence expired.",
        })
      );

      const suspended = await db.company.findUniqueOrThrow({
        where: { id: company.companyId },
      });

      expect({
        status: suspended.status,
        suspensionReason: suspended.suspensionReason,
      }).toStrictEqual({
        status: "suspended",
        suspensionReason: "The licence expired.",
      });

      const reinstated = await run(
        codeOf(
          decideCompany({
            actor: seed.adminActor,
            companyId: company.companyId,
            decision: "reinstate",
            reason: "",
          })
        )
      );

      expect(reinstated).toBe("VALIDATION");

      await run(
        decideCompany({
          actor: seed.adminActor,
          companyId: company.companyId,
          decision: "reinstate",
          reason: "The company renewed the licence.",
        })
      );

      const row = await db.company.findUniqueOrThrow({
        where: { id: company.companyId },
      });

      expect({
        status: row.status,
        suspensionReason: row.suspensionReason,
      }).toStrictEqual({ status: "approved", suspensionReason: null });

      const actions = await db.auditEvent.findMany({
        where: { targetId: company.companyId, targetType: "company" },
        orderBy: { createdAt: "asc" },
      });

      expect(actions.map((entry) => entry.action)).toStrictEqual([
        "company.suspend",
        "company.reinstate",
      ]);
    });
  });

  it("a rejected company returns to pending on a resubmit", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "rejected",
      });

      const { actor } = await seedEmployer(db, company.companyId);

      await run(
        resubmitCompany({
          actor,
          company: companyInput({
            address: "88 Osmena Boulevard, Cebu City",
            name: company.name,
          }),
          companyId: company.companyId,
        })
      );

      const row = await db.company.findUniqueOrThrow({
        where: { id: company.companyId },
      });

      expect(row.status).toBe("pending");
      expect(row.address).toBe("88 Osmena Boulevard, Cebu City");

      const audit = await db.auditEvent.findMany({
        where: { targetId: company.companyId, targetType: "company" },
      });

      expect(audit[0]?.action).toBe("company.resubmit");
      expect(audit[0]?.outcome).toBe("done");
    });
  });

  it("a duplicate name and address blocks the second company", async () => {
    await withTestDatabase(async ({ db, run }) => {
      await seedMinimum(db);
      const { actor } = await seedEmployer(db);
      const company = companyInput({ name: "Iloilo Food Works" });

      await run(signupEmployer({ actor, company }));

      const rows = await db.company.findMany({
        where: { address: company.address, name: company.name },
      });

      expect(rows).toHaveLength(1);

      const duplicate = await run(
        codeOf(
          signupEmployer({
            actor,
            company: companyInput({ name: "Iloilo Food Works" }),
          })
        )
      );

      expect(duplicate).toBe("CONFLICT");
    });
  });
});

describe("membership decisions", () => {
  it("the approve decision makes one active membership", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const { actor } = await seedEmployer(db);

      const membershipId = await seedMembership(db, {
        companyId: company.companyId,
        userId: actor.userId,
      });

      await run(
        decideMembership({
          actor: seed.adminActor,
          decision: "approve",
          membershipId,
          reason: "",
        })
      );

      const row = await db.companyMembership.findUniqueOrThrow({
        where: { id: membershipId },
      });

      expect(row.status).toBe("active");
      expect(row.decidedById).toBe(seed.adminActor.userId);

      const audit = await db.auditEvent.findMany({
        where: { targetId: membershipId, targetType: "membership" },
      });

      expect(audit[0]?.action).toBe("membership.decide");
      expect(audit[0]?.outcome).toBe("done");
    });
  });

  it("one employer holds one active membership", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const first = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const second = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const { actor } = await seedEmployer(db);
      await seedMembership(db, {
        companyId: first.companyId,
        status: "active",
        userId: actor.userId,
      });

      const membershipId = await seedMembership(db, {
        companyId: second.companyId,
        userId: actor.userId,
      });

      const blocked = await run(
        codeOf(
          decideMembership({
            actor: seed.adminActor,
            decision: "approve",
            membershipId,
            reason: "",
          })
        )
      );

      expect(blocked).toBe("CONFLICT");

      const row = await db.companyMembership.findUniqueOrThrow({
        where: { id: membershipId },
      });

      expect(row.status).toBe("pending");
    });
  });

  it("the reject and revoke decisions need a reason", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const { actor } = await seedEmployer(db);

      const membershipId = await seedMembership(db, {
        companyId: company.companyId,
        userId: actor.userId,
      });

      const noReason = await run(
        codeOf(
          decideMembership({
            actor: seed.adminActor,
            decision: "reject",
            membershipId,
            reason: "",
          })
        )
      );

      expect(noReason).toBe("VALIDATION");

      await run(
        decideMembership({
          actor: seed.adminActor,
          decision: "reject",
          membershipId,
          reason: "This employer works for another company.",
        })
      );

      const rejected = await db.companyMembership.findUniqueOrThrow({
        where: { id: membershipId },
      });

      expect(rejected.status).toBe("revoked");
      expect(rejected.reason).toBe("This employer works for another company.");

      const otherEmployer = await seedEmployer(db);

      const activeId = await seedMembership(db, {
        companyId: company.companyId,
        status: "active",
        userId: otherEmployer.actor.userId,
      });

      const noRevokeReason = await run(
        codeOf(
          decideMembership({
            actor: seed.adminActor,
            decision: "revoke",
            membershipId: activeId,
            reason: " ",
          })
        )
      );

      expect(noRevokeReason).toBe("VALIDATION");

      await run(
        decideMembership({
          actor: seed.adminActor,
          decision: "revoke",
          membershipId: activeId,
          reason: "The employer left the company.",
        })
      );

      const revoked = await db.companyMembership.findUniqueOrThrow({
        where: { id: activeId },
      });

      expect({
        reason: revoked.reason,
        status: revoked.status,
      }).toStrictEqual({
        reason: "The employer left the company.",
        status: "revoked",
      });
    });
  });

  it("the admin does not decide a MOA or a company document", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const documentId = await seedDocument(db, {
        uploadedById: seed.adminActor.userId,
      });

      const moaId = await seedMoa(db, {
        companyId: company.companyId,
        documentId,
      });

      const denied = await run(
        codeOf(
          decideMoa({
            actor: seed.adminActor,
            decision: "approve",
            moaId,
            reason: "",
          })
        )
      );

      expect(denied).toBe("FORBIDDEN");

      const row = await db.mOA.findUniqueOrThrow({ where: { id: moaId } });
      expect(row.status).toBe("pending");

      const denial = await db.auditEvent.findMany({
        where: { targetId: moaId, targetType: "moa" },
      });

      expect({
        count: denial.length,
        outcome: denial[0]?.outcome,
      }).toStrictEqual({ count: 1, outcome: "denied" });

      const admin = new Set(defaultGrantsFor("admin"));
      const auditor = new Set(defaultGrantsFor("auditor"));

      expect({
        adminCompanyDocument: admin.has("company_document:decide"),
        adminMoa: admin.has("moa:decide"),
        auditorCompanyDocument: auditor.has("company_document:decide"),
        auditorMoa: auditor.has("moa:decide"),
      }).toStrictEqual({
        adminCompanyDocument: false,
        adminMoa: false,
        auditorCompanyDocument: true,
        auditorMoa: true,
      });
    });
  });
});

describe("case assignment and reopen", () => {
  it("the assign action sets one auditor and writes a row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const { caseId } = await seedCase(db, {
        companyId: company.companyId,
        programId: seed.programId,
        termId: seed.termId,
      });

      await run(
        assignCase({
          actor: seed.adminActor,
          auditorId: seed.auditorActor.userId,
          caseId,
        })
      );

      const row = await db.verificationCase.findUniqueOrThrow({
        where: { id: caseId },
      });

      expect(row.auditorId).toBe(seed.auditorActor.userId);

      const audit = await db.auditEvent.findMany({
        where: { targetId: caseId, targetType: "case" },
      });

      expect(audit).toHaveLength(1);
      expect(audit[0]?.action).toBe("case.assign");
      expect(audit[0]?.metadata).toStrictEqual({
        auditorId: seed.auditorActor.userId,
      });

      const secondAuditor = await seedAuditor(db);

      const second = await run(
        codeOf(
          assignCase({
            actor: seed.adminActor,
            auditorId: secondAuditor.userId,
            caseId,
          })
        )
      );

      expect(second).toBe("CONFLICT");
    });
  });

  it("the reassign needs a reason and records the old and the new auditor", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const nextAuditor = await seedAuditor(db);

      const { caseId } = await seedCase(db, {
        auditorId: seed.auditorActor.userId,
        companyId: company.companyId,
        programId: seed.programId,
        termId: seed.termId,
      });

      const noReason = await run(
        codeOf(
          reassignCase({
            actor: seed.adminActor,
            auditorId: nextAuditor.userId,
            caseId,
            reason: "",
          })
        )
      );

      expect(noReason).toBe("VALIDATION");

      await run(
        reassignCase({
          actor: seed.adminActor,
          auditorId: nextAuditor.userId,
          caseId,
          reason: "The auditor declared a conflict of interest.",
        })
      );

      const row = await db.verificationCase.findUniqueOrThrow({
        where: { id: caseId },
      });

      expect(row.auditorId).toBe(nextAuditor.userId);

      const audit = await db.auditEvent.findMany({
        where: { targetId: caseId, targetType: "case" },
      });

      expect({
        action: audit[0]?.action,
        count: audit.length,
        metadata: audit[0]?.metadata,
        reason: audit[0]?.reason,
      }).toStrictEqual({
        action: "case.reassign",
        count: 1,
        metadata: {
          fromAuditorId: seed.auditorActor.userId,
          toAuditorId: nextAuditor.userId,
        },
        reason: "The auditor declared a conflict of interest.",
      });
    });
  });

  it("the reopen returns a rejected case to submitted", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const { caseId } = await seedCase(db, {
        auditorId: seed.auditorActor.userId,
        companyId: company.companyId,
        programId: seed.programId,
        status: "rejected",
        termId: seed.termId,
      });

      const noReason = await run(
        codeOf(reopenCase({ actor: seed.adminActor, caseId, reason: "  " }))
      );

      expect(noReason).toBe("VALIDATION");

      await run(
        reopenCase({
          actor: seed.adminActor,
          caseId,
          reason: "The employer added the missing licence.",
        })
      );

      const row = await db.verificationCase.findUniqueOrThrow({
        where: { id: caseId },
      });

      expect({
        reopenedById: row.reopenedById,
        reopened: row.reopenedAt !== null,
        status: row.status,
      }).toStrictEqual({
        reopenedById: seed.adminActor.userId,
        reopened: true,
        status: "submitted",
      });

      const audit = await db.auditEvent.findMany({
        where: { targetId: caseId, targetType: "case" },
      });

      expect({
        action: audit[0]?.action,
        outcome: audit[0]?.outcome,
        reason: audit[0]?.reason,
      }).toStrictEqual({
        action: "case.reopen",
        outcome: "done",
        reason: "The employer added the missing licence.",
      });
    });
  });

  it("the list shows the age and the auditor", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const { caseId } = await seedCase(db, {
        auditorId: seed.auditorActor.userId,
        companyId: company.companyId,
        programId: seed.programId,
        submittedAt: daysBefore(6),
        termId: seed.termId,
      });

      const rows = await run(
        listCases({ actor: seed.adminActor, search: company.name })
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]?.id).toBe(caseId);
      expect(rows[0]?.auditorId).toBe(seed.auditorActor.userId);
      expect(rows[0]?.ageDays).toBeGreaterThanOrEqual(6);
    });
  });

  it("a case that passes the term end closes unapproved", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const company = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const other = await seedCompany(db, {
        createdById: seed.adminActor.userId,
        status: "approved",
      });

      const submitted = await seedCase(db, {
        companyId: company.companyId,
        programId: seed.programId,
        termId: seed.termId,
      });

      const approved = await seedCase(db, {
        auditorId: seed.auditorActor.userId,
        companyId: other.companyId,
        programId: seed.programId,
        status: "approved",
        termId: seed.termId,
      });

      await endTerm(db, seed.termId);

      const closed = await run(closeCasesForTerm({ termId: seed.termId }));
      expect(closed).toBe(1);

      const closedRow = await db.verificationCase.findUniqueOrThrow({
        where: { id: submitted.caseId },
      });

      expect(closedRow.status).toBe("closed_unapproved");

      const approvedRow = await db.verificationCase.findUniqueOrThrow({
        where: { id: approved.caseId },
      });

      expect(approvedRow.status).toBe("approved");

      const audit = await db.auditEvent.findMany({
        where: { action: "case.close", targetId: submitted.caseId },
      });

      expect({
        actorId: audit[0]?.actorId,
        count: audit.length,
        outcome: audit[0]?.outcome,
        reason: audit[0]?.reason,
      }).toStrictEqual({
        actorId: null,
        count: 1,
        outcome: "done",
        reason: "The term ended before the decision.",
      });
    });
  });
});
