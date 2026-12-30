import { createHash } from "node:crypto";

import { createAuth } from "@catalyst-v2/auth";
import {
  activateInvitation,
  dispatchInvitation,
  deactivateAccount,
  inviteStaff,
  listStaffAccounts,
  reactivateAccount,
  reissueInvitation,
  roles,
} from "@catalyst-v2/core/identity";
import type { Actor, InviteStaffInput } from "@catalyst-v2/core/identity";
import {
  decideMembership,
  getCompany,
  listCompanies,
  listMemberships,
  registerEmployer,
} from "@catalyst-v2/core/organizations";
import {
  assignCase,
  getCase,
  listCases,
  listCompanyManagers,
  reassignCase,
  reopenCase,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

type SeedRole = "admin" | "adviser" | "auditor" | "company_representative";

const seedUser = async (
  db: Database,
  institutionId: bigint,
  input: {
    email: string;
    givenName: string;
    name: string;
    role: SeedRole;
    slug: string;
    surname: string;
  }
) =>
  await db.orm.public.User.create({
    email: input.email,
    givenName: input.givenName,
    institutionId,
    name: input.name,
    role: input.role,
    slug: input.slug,
    status: "active",
    surname: input.surname,
  });

const seedCompany = async (
  db: Database,
  institutionId: bigint,
  input: {
    address: string;
    name: string;
    slug: string;
    status: "draft" | "pending_verification" | "rejected";
    statusReason?: string | null;
  }
) =>
  await db.orm.public.Company.create({
    address: input.address,
    contactEmail: "hr@example.com",
    contactPhone: "+63 2 555 0100",
    industry: "Technology",
    institutionId,
    registeredName: input.name,
    slug: input.slug,
    source: "employer_registered",
    status: input.status,
    statusReason: input.statusReason ?? null,
  });

describe("identity staff invitations", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("invites staff with a queued activation link and consumes it only once", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const before = Date.now();

      const invitation = await run(
        inviteStaff({
          actor,
          email: "  New.Adviser@Test.Local ",
          name: "New Adviser",
          role: "adviser",
        })
      );

      expect(invitation).not.toHaveProperty("token");
      expect(invitation.email).toBe("new.adviser@test.local");
      const messages: { token: string; expiresAt: Date; email: string }[] = [];

      const dispatch = () =>
        dispatchInvitation({
          secret: "integration-secret",
          send: (message) =>
            Effect.sync(() => {
              messages.push(message);

              return "accepted" as const;
            }),
        });

      expect([
        await run(dispatch()),
        await run(dispatch()),
        messages.length,
      ]).toStrictEqual(["accepted", "idle", 1]);
      const [message] = messages;
      expect({
        email: message?.email,
        valid:
          message !== undefined &&
          message.expiresAt.getTime() - before >= 259_200_000 &&
          message.expiresAt.getTime() - Date.now() <= 259_200_000,
      }).toStrictEqual({ email: invitation.email, valid: true });

      const credentials = {
        token: message?.token ?? "",
        password: "Secure-test-123!",
      };

      expect([
        await run(activateInvitation({ ...credentials, password: "weak" })),
        await run(activateInvitation(credentials)),
        await run(activateInvitation(credentials)),
      ]).toStrictEqual([false, true, false]);
    });
  });

  it("activates a student from a dispatched three-day link with a permanent password and no temporary password", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const email = "activation.student@test.local";

      const user = await db.orm.public.User.create({
        email,
        givenName: "Activation",
        institutionId: BigInt(institutionId),
        mustChangePassword: true,
        name: "Activation Student",
        role: "student",
        slug: "activation-student",
        status: "pending_activation",
        surname: "Student",
      });

      await db.orm.public.StudentProfile.create({
        studentId: "20261232",
        userId: user.id,
      });

      await db.orm.public.Job.create({
        idempotencyKey: `activation:${String(user.id)}`,
        jobType: "email_notification",
        nextAttemptAt: null,
        subjectId: user.id,
        subjectType: "activation",
      });

      const dispatchedAt = new Date("2030-06-01T09:00:00.000Z");

      const messages: { email: string; token: string; expiresAt: Date }[] = [];

      const dispatched = await run(
        dispatchInvitation({
          now: dispatchedAt,
          secret: "integration-secret",
          send: (message) =>
            Effect.sync(() => {
              messages.push(message);

              return "accepted" as const;
            }),
        })
      );

      const [message] = messages;
      expect({
        dispatched,
        expiresInMs:
          (message?.expiresAt.getTime() ?? 0) - dispatchedAt.getTime(),
        initialAccounts: await db.orm.public.Account.where({ userId: user.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        recipient: message?.email,
      }).toStrictEqual({
        dispatched: "accepted",
        expiresInMs: 259_200_000,
        initialAccounts: 0,
        recipient: email,
      });

      const credentials = {
        token: message?.token ?? "",
        password: "Student-Chosen-Pass-123!",
      };

      expect([
        await run(activateInvitation(credentials)),
        await run(activateInvitation(credentials)),
      ]).toStrictEqual([true, false]);

      const stored = await db.orm.public.User.where({ id: user.id })
        .select(
          "emailVerified",
          "invitationTokenExpiresAt",
          "invitationTokenHash",
          "mustChangePassword",
          "status"
        )
        .firstOrThrow();

      expect(stored).toStrictEqual({
        emailVerified: true,
        invitationTokenExpiresAt: null,
        invitationTokenHash: null,
        mustChangePassword: false,
        status: "active",
      });

      const auth = createAuth(
        {
          BETTER_AUTH_SECRET: "integration-secret",
          BETTER_AUTH_URL: "http://localhost:4173",
        },
        db
      );

      const signedIn = await auth.api.signInEmail({
        body: { email, password: credentials.password },
        returnHeaders: true,
      });

      expect({
        email: signedIn.response.user.email,
        emailVerified: signedIn.response.user.emailVerified,
      }).toStrictEqual({ email, emailVerified: true });
    });
  });

  it("rejects an expired student activation link", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const token = "A".repeat(43);

      const user = await db.orm.public.User.create({
        email: "expired.student@test.local",
        givenName: "Expired",
        institutionId: BigInt(institutionId),
        invitationTokenExpiresAt: new Date(Date.now() - 1000),
        invitationTokenHash: createHash("sha256").update(token).digest("hex"),
        mustChangePassword: true,
        name: "Expired Student",
        role: "student",
        slug: "expired-student",
        status: "pending_activation",
        surname: "Student",
      });

      await expect(
        run(
          activateInvitation({
            token,
            password: "Expired-Student-Pass-123!",
          })
        )
      ).resolves.toBeFalsy();

      const stored = await db.orm.public.User.where({ id: user.id })
        .select("status")
        .firstOrThrow();

      expect(stored.status).toBe("pending_activation");
    });
  });

  it("defers dispatch and shares provider pauses and the daily limit across invitations", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const start = Date.UTC(2030, 0, 1, 1);
      const email = "deferred@test.local";
      await run(
        inviteStaff({
          actor,
          email,
          role: "adviser",
          name: "Deferred Adviser",
          releaseAt: new Date(start),
        })
      );
      await run(
        inviteStaff({
          actor,
          email: "other@test.local",
          role: "adviser",
          name: "Another Adviser",
        })
      );
      const sent: { token: string; expiresAt: Date }[] = [];

      const deliver = async (
        delay: number,
        outcome: "quota" | "transient" | "accepted",
        address = email
      ) =>
        await run(
          dispatchInvitation({
            now: new Date(start + delay),
            dailyLimit: 1,
            email: address,
            secret: "integration-secret",
            send: (message) =>
              Effect.sync(() => {
                sent.push(message);

                return outcome;
              }),
          })
        );

      expect([
        await deliver(-1, "accepted"),
        await deliver(0, "quota"),
        await deliver(1000, "accepted", "other@test.local"),
      ]).toStrictEqual(["idle", "quota", "idle"]);
      expect([
        await deliver(3_600_000, "transient"),
        await deliver(3_600_001, "accepted"),
        await deliver(3_720_000, "accepted"),
      ]).toStrictEqual(["transient", "idle", "accepted"]);
      expect([
        await deliver(3_800_000, "accepted", "other@test.local"),
        await deliver(86_400_000, "accepted", "other@test.local"),
      ]).toStrictEqual(["idle", "accepted"]);
      const resumed = { ...sent[0], expiresAt: new Date(start + 262_800_000) };
      expect(sent.slice(1, 3)).toStrictEqual([resumed, resumed]);
      expect(sent[0]?.expiresAt.getTime()).toBe(start + 259_200_000);
    });
  });

  it("reissues a corrected invitation and rejects the previous link", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const email = "initial@test.local";
      const corrected = "corrected@test.local";
      await run(
        inviteStaff({
          actor,
          email,
          role: "adviser",
          name: "Corrected Adviser",
        })
      );
      const sent: { token: string; email: string }[] = [];

      const deliver = async () =>
        await run(
          dispatchInvitation({
            secret: "integration-secret",
            send: (message) =>
              Effect.sync(() => {
                sent.push(message);

                return "accepted" as const;
              }),
          })
        );

      expect([
        await deliver(),
        await run(
          reissueInvitation({ actor, email, correctedEmail: corrected })
        ),
        await deliver(),
        await deliver(),
      ]).toStrictEqual(["accepted", true, "accepted", "idle"]);
      expect(sent.map((item) => item.email)).toStrictEqual([email, corrected]);

      const consume = async (index: number) =>
        await run(
          activateInvitation({
            token: sent[index]?.token ?? "",
            password: "Secure-test-123!",
          })
        );

      expect([await consume(0), await consume(1)]).toStrictEqual([false, true]);
    });
  });

  it("rejects an invitation with a non staff role and stores no user", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const invalidRole: string =
        roles.find((role) => role === "student") ?? "adviser";

      const base: InviteStaffInput = {
        actor,
        email: "bad-role@test.local",
        name: "Bad Role",
        role: "adviser",
      };

      const input = Object.assign(base, { role: invalidRole });

      const outcome = await run(outcomeOf(inviteStaff(input)));

      expect(outcome).toStrictEqual({
        code: "VALIDATION",
        message: "Choose an OJT Adviser or Company Auditor.",
      });

      const stored = await db.orm.public.User.where({
        email: "bad-role@test.local",
      }).first();

      expect(stored).toBeNull();
    });
  });
});

describe("identity staff lifecycle", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("keeps staff account listing limited to the Admin role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: admin, institutionId } = await seedAdmin(db);

      const adviser = await seedUser(db, BigInt(institutionId), {
        email: "staff-list-adviser@test.local",
        givenName: "List",
        name: "List Adviser",
        role: "adviser",
        slug: "staff-list-adviser",
        surname: "Adviser",
      });

      const adviserActor: Actor = {
        assignmentId: adviser.slug,
        role: "adviser",
        scopeId: institutionId,
        scopeType: "institution",
        userId: String(adviser.id),
      };

      const denied = await run(
        outcomeOf(listStaffAccounts({ actor: adviserActor }))
      );

      const allowed = await run(listStaffAccounts({ actor: admin }));

      expect({
        allowed: allowed.some((row) => row.id === String(adviser.id)),
        denied,
      }).toStrictEqual({
        allowed: true,
        denied: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
      });
    });
  });

  it("rejects a short deactivation reason, deactivates, then reactivates a staff account", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const staff = await seedUser(db, BigInt(institutionId), {
        email: "second-staff@test.local",
        givenName: "Second",
        name: "Second Staff",
        role: "adviser",
        slug: "second-staff",
        surname: "Staff",
      });

      const shortOutcome = await run(
        outcomeOf(
          deactivateAccount({
            actor,
            reason: "short",
            userId: String(staff.id),
          })
        )
      );

      expect(shortOutcome).toStrictEqual({
        code: "VALIDATION",
        message: "The reason is needed. Use 10 characters or more.",
      });

      const beforeDeactivate = await run(listStaffAccounts({ actor }));

      expect(
        beforeDeactivate
          .filter((row) => row.id === String(staff.id))
          .map((row) => ({
            deactivatedAt: row.deactivatedAt,
            state: row.state,
          }))
      ).toStrictEqual([{ deactivatedAt: null, state: "active" }]);

      const deactivated = await run(
        deactivateAccount({
          actor,
          reason: "Role changed to another school.",
          userId: String(staff.id),
        })
      );

      expect(deactivated).toStrictEqual({
        active: false,
        userId: String(staff.id),
      });

      const afterDeactivate = await run(listStaffAccounts({ actor }));

      const deactivatedRow = afterDeactivate.find(
        (row) => row.id === String(staff.id)
      );

      const storedDeactivated = await db.orm.public.User.where({
        id: staff.id,
      }).first();

      expect({
        banned: storedDeactivated?.banned,
        email: deactivatedRow?.email,
        hasDeactivatedAt:
          deactivatedRow !== undefined && deactivatedRow.deactivatedAt !== null,
        name: deactivatedRow?.name,
        role: deactivatedRow?.role,
        state: deactivatedRow?.state,
        status: storedDeactivated?.status,
      }).toStrictEqual({
        banned: true,
        email: "second-staff@test.local",
        hasDeactivatedAt: true,
        name: "Second Staff",
        role: "adviser",
        state: "deactivated",
        status: "deactivated",
      });

      const reactivated = await run(
        reactivateAccount({ actor, userId: String(staff.id) })
      );

      const afterReactivate = await run(listStaffAccounts({ actor }));

      const storedActive = await db.orm.public.User.where({
        id: staff.id,
      }).first();

      expect({
        banned: storedActive?.banned,
        result: reactivated,
        rows: afterReactivate
          .filter((row) => row.id === String(staff.id))
          .map((row) => ({
            deactivatedAt: row.deactivatedAt,
            state: row.state,
          })),
        status: storedActive?.status,
      }).toStrictEqual({
        banned: false,
        result: { active: true, userId: String(staff.id) },
        rows: [{ deactivatedAt: null, state: "active" }],
        status: "active",
      });
    });
  });

  it("rejects reactivation by a non-admin actor", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const staff = await seedUser(db, BigInt(institutionId), {
        email: "adviser-reactivate@test.local",
        givenName: "Adviser",
        name: "Adviser Reactivate",
        role: "adviser",
        slug: "adviser-reactivate",
        surname: "Reactivate",
      });

      await run(
        deactivateAccount({
          actor,
          reason: "Role changed to another school.",
          userId: String(staff.id),
        })
      );

      const adviserActor = {
        ...actor,
        assignmentId: staff.slug,
        role: "adviser" as const,
        userId: String(staff.id),
      };

      const outcome = await run(
        outcomeOf(
          reactivateAccount({ actor: adviserActor, userId: String(staff.id) })
        )
      );

      expect(outcome).toStrictEqual({
        code: "FORBIDDEN",
        message: "You do not have permission for this action.",
      });
    });
  });

  it("denies Admin deactivation and reactivation of company representatives", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const representative = await seedUser(db, BigInt(institutionId), {
        email: "admin-boundary-representative@test.local",
        givenName: "Rita",
        name: "Rita Representative",
        role: "company_representative",
        slug: "admin-boundary-representative",
        surname: "Representative",
      });

      const deactivateOutcome = await run(
        outcomeOf(
          deactivateAccount({
            actor,
            reason: "Representative left the company.",
            userId: String(representative.id),
          })
        )
      );

      const afterDeactivate = await db.orm.public.User.where({
        id: representative.id,
      })
        .select("banned", "status")
        .firstOrThrow();

      await db.orm.public.User.where({ id: representative.id }).updateFirst({
        banned: true,
        status: "deactivated",
      });

      const reactivateOutcome = await run(
        outcomeOf(
          reactivateAccount({ actor, userId: String(representative.id) })
        )
      );

      const afterReactivate = await db.orm.public.User.where({
        id: representative.id,
      })
        .select("banned", "status")
        .firstOrThrow();

      expect({
        afterDeactivate,
        afterReactivate,
        deactivateOutcome,
        reactivateOutcome,
      }).toStrictEqual({
        afterDeactivate: { banned: false, status: "active" },
        afterReactivate: { banned: true, status: "deactivated" },
        deactivateOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        reactivateOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
      });
    });
  });

  it("keeps at least one active admin when two admins deactivate each other concurrently", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: firstActor } = await seedAdmin(db);

      const otherInstitution = await db.orm.public.Institution.create({
        name: "Concurrent Admin Institution",
        slug: "concurrent-admin-institution",
      });

      const second = await seedUser(db, otherInstitution.id, {
        email: "concurrent-admin@test.local",
        givenName: "Second",
        name: "Second Admin",
        role: "admin",
        slug: "concurrent-admin",
        surname: "Admin",
      });

      const secondActor = {
        ...firstActor,
        assignmentId: second.slug,
        scopeId: String(otherInstitution.id),
        userId: String(second.id),
      };

      const reason = "Concurrent admin deactivation test reason.";

      const outcomes = await run(
        Effect.all(
          [
            outcomeOf(
              deactivateAccount({
                actor: firstActor,
                reason,
                userId: secondActor.userId,
              })
            ),
            outcomeOf(
              deactivateAccount({
                actor: secondActor,
                reason,
                userId: firstActor.userId,
              })
            ),
          ],
          { concurrency: 2 }
        )
      );

      const activeAdmins = await db.orm.public.User.where({
        role: "admin",
        status: "active",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        activeAdmins,
        conflicts: outcomes.filter((outcome) => outcome.code === "CONFLICT"),
        successes: outcomes.filter((outcome) => outcome.code === "ok"),
      }).toStrictEqual({
        activeAdmins: 1,
        conflicts: [
          {
            code: "CONFLICT",
            message: "You cannot deactivate the last active admin.",
          },
        ],
        successes: [{ code: "ok", message: "" }],
      });
    });
  });

  it("rejects concurrent Admin invitations even with one active Admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const outcomes = await run(
        Effect.all(
          [
            outcomeOf(
              inviteStaff({
                actor,
                email: "concurrent-admin-one@test.local",
                name: "Concurrent Admin One",
                role: "admin",
              })
            ),
            outcomeOf(
              inviteStaff({
                actor,
                email: "concurrent-admin-two@test.local",
                name: "Concurrent Admin Two",
                role: "admin",
              })
            ),
          ],
          { concurrency: 2 }
        )
      );

      const activeAdmins = await db.orm.public.User.where({
        role: "admin",
        status: "active",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        activeAdmins,
        adminAccounts: await db.orm.public.User.where({ role: "admin" })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        outcomes,
      }).toStrictEqual({
        activeAdmins: 1,
        adminAccounts: 1,
        outcomes: [
          {
            code: "VALIDATION",
            message: "Choose an OJT Adviser or Company Auditor.",
          },
          {
            code: "VALIDATION",
            message: "Choose an OJT Adviser or Company Auditor.",
          },
        ],
      });
    });
  });
});

describe("organizations companies", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("registers a company through registerEmployer and reads it back by search, status, and id", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const employer = await seedUser(db, BigInt(institutionId), {
        email: "employer-owner@test.local",
        givenName: "Paula",
        name: "Paula Employer",
        role: "company_representative",
        slug: "employer-owner",
        surname: "Company Representative",
      });

      const registered = await run(
        registerEmployer({
          company: {
            address: "1 Harbor Road, Cebu City",
            contactEmail: "hr@portside.example",
            contactName: "Paula Santos",
            description: "Shipping logistics",
            industry: "Logistics",
            name: "Portside Logistics Inc",
            website: "https://portside.example",
          },
          userId: String(employer.id),
        })
      );

      expect(registered.companyId.length).toBeGreaterThan(0);

      const pending = await run(
        listCompanies({ actor, search: "Portside", status: "pending" })
      );

      expect(
        pending.map((row) => ({
          accreditation: row.accreditation,
          activePlacements: row.activePlacements,
          id: row.id,
          industry: row.industry,
          members: row.members,
          name: row.name,
          postings: row.postings,
          status: row.status,
        }))
      ).toStrictEqual([
        {
          accreditation: "pending",
          activePlacements: 0,
          id: registered.companyId,
          industry: "Logistics",
          members: 2,
          name: "Portside Logistics Inc",
          postings: 0,
          status: "pending",
        },
      ]);

      const approved = await run(
        listCompanies({ actor, search: "Portside", status: "approved" })
      );

      expect(approved).toHaveLength(0);

      const detail = await run(
        getCompany({ actor, companyId: registered.companyId })
      );

      expect({
        address: detail.address,
        contactEmail: detail.contactEmail,
        contactName: detail.contactName,
        description: detail.description,
        id: detail.id,
        industry: detail.industry,
        name: detail.name,
        rejectionReason: detail.rejectionReason,
        status: detail.status,
        suspensionReason: detail.suspensionReason,
        website: detail.website,
      }).toStrictEqual({
        address: "1 Harbor Road, Cebu City",
        contactEmail: "hr@portside.example",
        contactName: "Paula Santos",
        description: "Shipping logistics",
        id: registered.companyId,
        industry: "Logistics",
        name: "Portside Logistics Inc",
        rejectionReason: null,
        status: "pending",
        suspensionReason: null,
        website: "https://portside.example",
      });
    });
  });
});

describe("organizations memberships", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("denies Admin membership decisions and listings", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const decisionOutcome = await run(
        outcomeOf(
          decideMembership({
            actor,
            decision: "approve",
            membershipId: "any-membership",
            reason: "",
          })
        )
      );

      const listOutcome = await run(
        outcomeOf(listMemberships({ actor, search: "ClaimCo" }))
      );

      expect({
        decisionOutcome,
        listOutcome,
      }).toStrictEqual({
        decisionOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        listOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
      });
    });
  });

  it("lets an Auditor decide membership requests, with read-backs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const membershipAuditor = await seedUser(db, institution, {
        email: "membership-auditor@test.local",
        givenName: "Mara",
        name: "Mara Membership Auditor",
        role: "auditor",
        slug: "membership-auditor",
        surname: "Auditor",
      });

      const actor: Actor = {
        assignmentId: membershipAuditor.slug,
        role: "auditor",
        scopeId: institutionId,
        scopeType: "institution",
        userId: String(membershipAuditor.id),
      };

      const company = await seedCompany(db, institution, {
        address: "22 Market Street, Makati",
        name: "ClaimCo Trading",
        slug: "claimco-trading",
        status: "draft",
      });

      const claimantOne = await seedUser(db, institution, {
        email: "claimant-one@test.local",
        givenName: "Clara",
        name: "Clara Claimant",
        role: "company_representative",
        slug: "claimant-one",
        surname: "Claimant",
      });

      const claimantTwo = await seedUser(db, institution, {
        email: "claimant-two@test.local",
        givenName: "Carlos",
        name: "Carlos Claimant",
        role: "company_representative",
        slug: "claimant-two",
        surname: "Claimant",
      });

      const proof = await db.orm.public.File.create({
        mimeType: "application/pdf",
        originalFilename: "proof-of-authority.pdf",
        sizeBytes: 1234n,
        slug: "claim-proof-file",
        storageKey: "test/claim-proof-file.pdf",
        uploadedById: claimantOne.id,
      });

      const claimOne = await db.orm.public.EmployerClaim.create({
        claimReason: "I represent ClaimCo Trading.",
        claimantId: claimantOne.id,
        companyId: company.id,
        proofFileId: proof.id,
        slug: "claim-one",
        status: "pending",
      });

      const claimTwo = await db.orm.public.EmployerClaim.create({
        claimReason: "I also represent ClaimCo Trading.",
        claimantId: claimantTwo.id,
        companyId: company.id,
        proofFileId: proof.id,
        slug: "claim-two",
        status: "pending",
      });

      const noReasonOutcome = await run(
        outcomeOf(
          decideMembership({
            actor,
            decision: "reject",
            membershipId: claimTwo.slug,
            reason: "   ",
          })
        )
      );

      expect(noReasonOutcome).toStrictEqual({
        code: "VALIDATION",
        message: "The reason is needed.",
      });

      const approved = await run(
        decideMembership({
          actor,
          decision: "approve",
          membershipId: claimOne.slug,
          reason: "",
        })
      );

      expect({
        companyName: approved.companyName,
        id: approved.id,
        reason: approved.reason,
        status: approved.status,
        userId: approved.userId,
        userName: approved.userName,
      }).toStrictEqual({
        companyName: "ClaimCo Trading",
        id: "claim-one",
        reason: null,
        status: "active",
        userId: String(claimantOne.id),
        userName: "Clara Claimant",
      });

      const rejected = await run(
        decideMembership({
          actor,
          decision: "reject",
          membershipId: claimTwo.slug,
          reason: "Proof does not show authority.",
        })
      );

      expect({
        companyName: rejected.companyName,
        id: rejected.id,
        reason: rejected.reason,
        status: rejected.status,
        userId: rejected.userId,
        userName: rejected.userName,
      }).toStrictEqual({
        companyName: "ClaimCo Trading",
        id: "claim-two",
        reason: "Proof does not show authority.",
        status: "revoked",
        userId: String(claimantTwo.id),
        userName: "Carlos Claimant",
      });

      const activeRows = await run(
        listMemberships({ actor, search: "ClaimCo", status: "active" })
      );

      const revokedRows = await run(
        listMemberships({ actor, search: "ClaimCo", status: "revoked" })
      );

      expect({
        active: activeRows.map((row) => ({ id: row.id, status: row.status })),
        revoked: revokedRows.map((row) => ({ id: row.id, status: row.status })),
      }).toStrictEqual({
        active: [{ id: "claim-one", status: "active" }],
        revoked: [{ id: "claim-two", status: "revoked" }],
      });

      const storedCompany = await db.orm.public.Company.where({
        id: company.id,
      }).first();

      expect(storedCompany?.employerUserId).toStrictEqual(claimantOne.id);
    });
  });
});

describe("verification cases", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("assigns and reassigns a submitted case while denying Admin full case reads", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const managerOne = await seedUser(db, institution, {
        email: "manager-one@test.local",
        givenName: "Mina",
        name: "Mina Manager",
        role: "auditor",
        slug: "manager-one",
        surname: "Manager",
      });

      const managerTwo = await seedUser(db, institution, {
        email: "manager-two@test.local",
        givenName: "Marco",
        name: "Marco Manager",
        role: "auditor",
        slug: "manager-two",
        surname: "Manager",
      });

      const managerOneActor: Actor = {
        assignmentId: managerOne.slug,
        role: "auditor",
        scopeId: institutionId,
        scopeType: "institution",
        userId: String(managerOne.id),
      };

      const managerTwoActor: Actor = {
        assignmentId: managerTwo.slug,
        role: "auditor",
        scopeId: institutionId,
        scopeType: "institution",
        userId: String(managerTwo.id),
      };

      await seedCompany(db, institution, {
        address: "5 Innovation Drive, Taguig",
        name: "CaseAlpha Ventures",
        slug: "case-alpha",
        status: "pending_verification",
      });

      const managers = await run(listCompanyManagers({ actor }));

      const wrongRoleOutcome = await run(
        outcomeOf(
          assignCase({
            actor,
            caseId: "case-alpha",
            company_managerId: actor.userId,
          })
        )
      );

      expect({
        managerIds: managers.map((row) => row.id).toSorted(),
        wrongRoleOutcome,
      }).toStrictEqual({
        managerIds: [String(managerOne.id), String(managerTwo.id)].toSorted(),
        wrongRoleOutcome: {
          code: "VALIDATION",
          message: "Choose an auditor account.",
        },
      });

      const assigned = await run(
        assignCase({
          actor,
          caseId: "case-alpha",
          company_managerId: String(managerOne.id),
        })
      );

      const afterAssign = await run(
        getCase({ actor: managerOneActor, caseId: "case-alpha" })
      );

      const adminReadOutcome = await run(
        outcomeOf(getCase({ actor, caseId: "case-alpha" }))
      );

      const adminListOutcome = await run(
        outcomeOf(
          listCases({ actor, search: "CaseAlpha", status: "submitted" })
        )
      );

      expect({
        adminListOutcome,
        adminReadOutcome,
        assigned: {
          companyId: assigned.companyId,
          companyManagerId: assigned.company_managerId,
          companyManagerName: assigned.company_managerName,
          companyName: assigned.companyName,
          id: assigned.id,
          status: assigned.status,
        },
        readBack: {
          companyManagerId: afterAssign.company_managerId,
          companyManagerName: afterAssign.company_managerName,
          companyName: afterAssign.companyName,
          id: afterAssign.id,
          status: afterAssign.status,
        },
      }).toStrictEqual({
        adminListOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        adminReadOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        assigned: {
          companyId: "case-alpha",
          companyManagerId: String(managerOne.id),
          companyManagerName: "Mina Manager",
          companyName: "CaseAlpha Ventures",
          id: "case-alpha",
          status: "submitted",
        },
        readBack: {
          companyManagerId: String(managerOne.id),
          companyManagerName: "Mina Manager",
          companyName: "CaseAlpha Ventures",
          id: "case-alpha",
          status: "submitted",
        },
      });

      const noReasonOutcome = await run(
        outcomeOf(
          reassignCase({
            actor,
            caseId: "case-alpha",
            company_managerId: String(managerTwo.id),
            reason: "   ",
          })
        )
      );

      const reassigned = await run(
        reassignCase({
          actor,
          caseId: "case-alpha",
          company_managerId: String(managerTwo.id),
          reason: "Workload rebalance for managers.",
        })
      );

      const listed = await run(
        listCases({
          actor: managerTwoActor,
          search: "CaseAlpha",
          status: "submitted",
        })
      );

      const readBack = await run(
        getCase({ actor: managerTwoActor, caseId: "case-alpha" })
      );

      expect({
        listed: listed.map((row) => ({
          companyManagerId: row.company_managerId,
          companyManagerName: row.company_managerName,
          companyName: row.companyName,
          id: row.id,
          status: row.status,
        })),
        noReasonOutcome,
        readBack: {
          companyManagerId: readBack.company_managerId,
          companyManagerName: readBack.company_managerName,
          id: readBack.id,
          status: readBack.status,
        },
        reassigned: {
          companyManagerId: reassigned.company_managerId,
          companyManagerName: reassigned.company_managerName,
          id: reassigned.id,
          status: reassigned.status,
        },
      }).toStrictEqual({
        listed: [
          {
            companyManagerId: String(managerTwo.id),
            companyManagerName: "Marco Manager",
            companyName: "CaseAlpha Ventures",
            id: "case-alpha",
            status: "submitted",
          },
        ],
        noReasonOutcome: {
          code: "VALIDATION",
          message: "The reason is needed.",
        },
        readBack: {
          companyManagerId: String(managerTwo.id),
          companyManagerName: "Marco Manager",
          id: "case-alpha",
          status: "submitted",
        },
        reassigned: {
          companyManagerId: String(managerTwo.id),
          companyManagerName: "Marco Manager",
          id: "case-alpha",
          status: "submitted",
        },
      });
    });
  });

  it("denies Admin reopen and full reads of rejected verification cases", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor, institutionId } = await seedAdmin(db);

      const company = await seedCompany(db, BigInt(institutionId), {
        address: "9 Systems Avenue, Pasig",
        name: "CaseBeta Systems",
        slug: "case-beta",
        status: "rejected",
        statusReason: "Registration papers are incomplete.",
      });

      const readOutcome = await run(
        outcomeOf(getCase({ actor, caseId: "case-beta" }))
      );

      const listOutcome = await run(
        outcomeOf(listCases({ actor, search: "CaseBeta", status: "rejected" }))
      );

      const reopenOutcome = await run(
        outcomeOf(
          reopenCase({
            actor,
            caseId: "case-beta",
            reason: "Applicant supplied the missing papers.",
          })
        )
      );

      const stored = await db.orm.public.Company.where({
        id: company.id,
      }).firstOrThrow();

      expect({
        listOutcome,
        readOutcome,
        reopenOutcome,
        status: stored.status,
        statusReason: stored.statusReason,
      }).toStrictEqual({
        listOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        readOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        reopenOutcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
        status: "rejected",
        statusReason: "Registration papers are incomplete.",
      });
    });
  });
});
