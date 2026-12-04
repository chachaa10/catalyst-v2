import {
  listPermissionMatrix,
  savePermissionGroup,
  savePermissionMatrix,
} from "@core/modules/identity/application/permission-matrix";
import {
  listStaffAccounts,
  inviteStaff,
  deactivateAccount,
  reactivateAccount,
} from "@core/modules/identity/application/staff-accounts";
import {
  invitationTtlHours,
  permissionActions,
  permissionResources,
  roles,
} from "@core/modules/identity/identity.public";
import type { PermissionGrantRow } from "@core/modules/identity/identity.public";
import { withTestDatabase } from "@core/test/harness/database";
import {
  seedSecondAdmin,
  seedSession,
} from "@core/test/harness/identity.fixture";
import { seedMinimum } from "@core/test/harness/minimum.fixture";
import { Effect } from "effect";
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

const cell = (
  rows: PermissionGrantRow[],
  role: string,
  resource: string,
  action: string
) =>
  rows.find(
    (row) =>
      row.role === role && row.resource === resource && row.action === action
  );

const grant = (
  rows: PermissionGrantRow[],
  role: string,
  resource: string,
  action: string,
  allowed: boolean
) =>
  rows.map((row) =>
    row.role === role && row.resource === resource && row.action === action
      ? { ...row, allowed }
      : row
  );

const laterEmail = (prefix: string) => `${prefix}@test.local`;

describe("staff accounts", () => {
  it("lists one account list and filters it by role", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      await seedSecondAdmin(db);
      await run(
        inviteStaff({
          actor: seed.adminActor,
          email: laterEmail("new.adviser"),
          name: "New Adviser",
          role: "adviser",
        })
      );

      const all = await run(listStaffAccounts({ actor: seed.adminActor }));

      const admins = await run(
        listStaffAccounts({ actor: seed.adminActor, role: "admin" })
      );

      const advisers = await run(
        listStaffAccounts({ actor: seed.adminActor, role: "adviser" })
      );

      expect(all).toHaveLength(5);
      expect(admins).toHaveLength(2);
      expect(advisers).toHaveLength(2);
      expect(advisers.filter((row) => row.state === "invited")).toHaveLength(1);
    });
  });

  it("refuses a third active admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      await seedSecondAdmin(db);

      const outcome = await run(
        codeOf(
          inviteStaff({
            actor: seed.adminActor,
            email: laterEmail("third.admin"),
            name: "Third Admin",
            role: "admin",
          })
        )
      );

      expect(outcome).toBe("CONFLICT");
      await expect(db.invitation.count()).resolves.toBe(0);
    });
  });

  it("invites one account for 48 hours and stores no password", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const invitation = await run(
        inviteStaff({
          actor: seed.adminActor,
          email: laterEmail("new.auditor"),
          name: "New Auditor",
          role: "auditor",
        })
      );

      const row = await db.invitation.findUniqueOrThrow({
        where: { id: invitation.id },
      });

      const hours = (row.expiresAt.getTime() - Date.now()) / 3_600_000;

      expect({
        hours: Math.round(hours),
        passwordField: Object.hasOwn(row, "password"),
        usedAt: row.usedAt,
      }).toStrictEqual({
        hours: invitationTtlHours,
        passwordField: false,
        usedAt: null,
      });
      expect(invitation.token.length).toBeGreaterThan(20);
      expect(row.tokenHash).not.toBe(invitation.token);
      expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/u);

      const audits = await db.auditEvent.findMany({
        where: { action: "invitation.create", targetId: row.id },
      });

      expect(audits).toMatchObject([{ outcome: "done" }]);
    });
  });

  it("refuses a duplicate email and a waiting invitation", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const email = laterEmail("again.adviser");
      await run(
        inviteStaff({
          actor: seed.adminActor,
          email,
          name: "Again Adviser",
          role: "adviser",
        })
      );

      const member = await db.user.findUniqueOrThrow({
        select: { email: true },
        where: { id: seed.adviserActor.userId },
      });

      const waiting = await run(
        codeOf(
          inviteStaff({
            actor: seed.adminActor,
            email,
            name: "Again Adviser",
            role: "adviser",
          })
        )
      );

      const held = await run(
        codeOf(
          inviteStaff({
            actor: seed.adminActor,
            email: member.email,
            name: "Held Adviser",
            role: "adviser",
          })
        )
      );

      expect(held).toBe("CONFLICT");
      expect(waiting).toBe("CONFLICT");
      await expect(db.invitation.count()).resolves.toBe(1);
    });
  });

  it("deactivates one account with a reason and removes the sessions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const target = seed.adviserActor.userId;
      await seedSession(db, target);

      const result = await run(
        deactivateAccount({
          actor: seed.adminActor,
          reason: "  The adviser left the school.  ",
          userId: target,
        })
      );

      const user = await db.user.findUniqueOrThrow({ where: { id: target } });

      const audits = await db.auditEvent.findMany({
        where: { action: "account.deactivated", targetId: target },
      });

      expect({
        active: result.active,
        state: user.state,
      }).toStrictEqual({ active: false, state: "deactivated" });
      expect(user.deactivatedAt).not.toBeNull();
      await expect(
        db.session.count({ where: { userId: target } })
      ).resolves.toBe(0);
      expect(audits).toMatchObject([
        { outcome: "done", reason: "The adviser left the school." },
      ]);
    });
  });

  it("refuses a short reason and keeps the account active", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const target = seed.adviserActor.userId;

      const outcome = await run(
        codeOf(
          deactivateAccount({
            actor: seed.adminActor,
            reason: "left",
            userId: target,
          })
        )
      );

      const user = await db.user.findUniqueOrThrow({ where: { id: target } });

      expect(outcome).toBe("VALIDATION");
      expect(user.deactivatedAt).toBeNull();
    });
  });

  it("refuses the own account", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const own = await run(
        codeOf(
          deactivateAccount({
            actor: seed.adminActor,
            reason: "The admin steps down from the role.",
            userId: seed.adminActor.userId,
          })
        )
      );

      expect(own).toBe("VALIDATION");
      await expect(
        db.userRoleAssignment.count({
          where: { revokedAt: null, role: "ADMIN" },
        })
      ).resolves.toBe(1);
      await expect(
        db.auditEvent.count({ where: { action: "account.deactivated" } })
      ).resolves.toBe(0);
    });
  });

  it("reactivates a deactivated account and writes the audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const target = seed.adviserActor.userId;
      await db.user.update({
        data: { deactivatedAt: new Date(), state: "deactivated" },
        where: { id: target },
      });

      const result = await run(
        reactivateAccount({ actor: seed.adminActor, userId: target })
      );

      const user = await db.user.findUniqueOrThrow({ where: { id: target } });

      const audits = await db.auditEvent.findMany({
        where: { action: "account.reactivated", targetId: target },
      });

      expect(result.active).toBeTruthy();
      expect(user.deactivatedAt).toBeNull();
      expect(user.state).toBe("active");
      expect(audits).toHaveLength(1);
    });
  });

  it("refuses the account list to a role without account: read", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const rows = await run(listPermissionMatrix({ actor: seed.adminActor }));
      await run(
        savePermissionMatrix({
          actor: seed.adminActor,
          rows: grant(rows, "adviser", "account", "read", false),
        })
      );

      const outcome = await run(
        codeOf(listStaffAccounts({ actor: seed.adviserActor }))
      );

      const denials = await db.auditEvent.findMany({
        where: { outcome: "denied" },
      });

      expect(outcome).toBe("FORBIDDEN");
      expect(denials).toHaveLength(1);
      expect(denials[0]?.reason).toBe("no permission");
      expect(denials[0]?.actorId).toBe(seed.adviserActor.userId);
    });
  });
});

describe("permission matrix", () => {
  it("ignores a stored cell outside the current vocabulary", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const stale = await db.permission.create({
        data: { action: "write", resource: "catalog" },
      });

      await db.rolePermission.create({
        data: { allowed: true, permissionId: stale.id, role: "ADMIN" },
      });

      const rows = await run(listPermissionMatrix({ actor: seed.adminActor }));

      expect(rows).toHaveLength(
        roles.length * permissionResources.length * permissionActions.length
      );
      expect(cell(rows, "admin", "account", "read")?.allowed).toBeTruthy();
    });
  });

  it("lists the full 34 resource vocabulary for 5 roles and 25 actions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const rows = await run(listPermissionMatrix({ actor: seed.adminActor }));

      expect({
        actions: permissionActions.length,
        resources: permissionResources.length,
        rows: rows.length,
      }).toStrictEqual({
        actions: 25,
        resources: 34,
        rows: roles.length * 34 * 25,
      });
      expect({
        adminAccountRead: cell(rows, "admin", "account", "read")?.allowed,
        adminPermissionUpdate: cell(rows, "admin", "permission", "update")
          ?.allowed,
        adviserAuditRead: cell(rows, "adviser", "audit", "read")?.allowed,
        studentAccountCreate: cell(rows, "student", "account", "create")
          ?.allowed,
      }).toStrictEqual({
        adminAccountRead: true,
        adminPermissionUpdate: true,
        adviserAuditRead: false,
        studentAccountCreate: false,
      });
    });
  });

  it("blocks a save that would lock out every admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const rows = await run(listPermissionMatrix({ actor: seed.adminActor }));

      const outcome = await run(
        savePermissionMatrix({
          actor: seed.adminActor,
          rows: grant(rows, "admin", "permission", "update", false),
        }).pipe(
          Effect.match({
            onFailure: (error) => `${error.code}:${error.message}`,
            onSuccess: () => "done",
          })
        )
      );

      expect(outcome).toBe("VALIDATION:The save would lock out every admin.");
      await expect(db.rolePermission.count()).resolves.toBe(0);
      await expect(
        db.auditEvent.count({ where: { action: "permission.update" } })
      ).resolves.toBe(0);
    });
  });

  it("saves one cell and writes the audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const rows = await run(listPermissionMatrix({ actor: seed.adminActor }));

      const saved = await run(
        savePermissionMatrix({
          actor: seed.adminActor,
          rows: grant(rows, "student", "term", "update", true),
        })
      );

      const after = await run(listPermissionMatrix({ actor: seed.adminActor }));

      const audits = await db.auditEvent.findMany({
        where: { action: "permission.update" },
      });

      expect(saved).toHaveLength(rows.length);
      expect(cell(after, "student", "term", "update")?.allowed).toBeTruthy();
      expect(cell(after, "student", "account", "create")?.allowed).toBeFalsy();
      expect(audits).toHaveLength(1);
      expect(audits[0]?.outcome).toBe("done");
    });
  });

  it("creates only the permission needed for a changed group grant", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);

      const result = await run(
        savePermissionGroup({
          actor: seed.adminActor,
          rows: [
            {
              action: "update",
              allowed: true,
              resource: "term",
              role: "student",
            },
            {
              action: "create",
              allowed: false,
              resource: "account",
              role: "student",
            },
          ],
        })
      );

      const permissions = await db.permission.findMany({
        select: { action: true, resource: true },
      });

      expect(result.status).toBe("changed");
      expect(permissions).toStrictEqual([
        { action: "update", resource: "term" },
      ]);
    });
  });

  it("refuses the save to a role without permission: update", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedMinimum(db);
      const rows = await run(listPermissionMatrix({ actor: seed.adminActor }));

      const outcome = await run(
        codeOf(savePermissionMatrix({ actor: seed.adviserActor, rows }))
      );

      expect(outcome).toBe("FORBIDDEN");
      await expect(db.rolePermission.count()).resolves.toBe(0);
    });
  });
});
