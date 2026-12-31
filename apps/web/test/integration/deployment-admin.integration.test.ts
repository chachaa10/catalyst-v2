import { Buffer } from "node:buffer";

import {
  deactivateAccount,
  deployAdmin,
  inviteStaff,
} from "@catalyst-v2/core/identity";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const first = {
  email: "head@example.test",
  givenName: "First",
  passwordHash: `${"a".repeat(32)}:${"b".repeat(128)}`,
  surname: "Admin",
};

describe("deployment Admin", () => {
  afterAll(closeTestDatabase);

  it("requires the current Admin and approval", async () => {
    await withTestDatabase(async ({ run }) => {
      const current = await run(deployAdmin(first));
      const next = { ...first, email: "other@example.test" };

      await expect(run(deployAdmin(next))).rejects.toBeDefined();
      await expect(
        run(deployAdmin({ ...next, replaces: current.slug }))
      ).rejects.toBeDefined();
    });
  });

  it("provisions once and requires the current Admin and approval for replacement", async () => {
    await withTestDatabase(async ({ run }) => {
      const deploy = async (input: Parameters<typeof deployAdmin>[0]) =>
        await run(deployAdmin(input));

      const current = await deploy(first);
      await expect(deploy(first)).resolves.toStrictEqual(current);

      const next = {
        ...first,
        email: "next@example.test",
        givenName: "Next",
        passwordHash: `${"b".repeat(32)}:${"c".repeat(128)}`,
      };

      const transfer = {
        ...next,
        replaces: current.slug,
        authorization: "School approval 123",
      };

      const successor = await deploy(transfer);
      expect(successor.email).toBe(next.email);
      expect(successor.id).not.toBe(current.id);
      await expect(
        deploy({ ...transfer, email: "other@example.test" })
      ).rejects.toBeDefined();
      await expect(deploy(next)).resolves.toStrictEqual(successor);
    });
  });

  it("generates public Admin slugs with at least 128 random bits", async () => {
    await withTestDatabase(async ({ run }) => {
      const current = await run(deployAdmin(first));

      expect(current.slug).toMatch(/^[A-Za-z0-9_-]{22,}$/u);
      expect(
        Buffer.from(current.slug, "base64url").length
      ).toBeGreaterThanOrEqual(16);
    });
  });

  it("revokes the previous Admin sessions during a protected handover", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const current = await run(deployAdmin(first));

      await db.orm.public.Session.create({
        expiresAt: new Date(Date.now() + 60_000),
        token: "handover-session-token",
        userId: current.id,
      });

      const successor = await run(
        deployAdmin({
          ...first,
          authorization: "School approval 123",
          email: "successor@example.test",
          givenName: "Successor",
          passwordHash: `${"c".repeat(32)}:${"d".repeat(128)}`,
          replaces: current.slug,
        })
      );

      const previous = await db.orm.public.User.where({
        id: current.id,
      }).first();

      const created = await db.orm.public.User.where({
        id: successor.id,
      }).first();

      const auditRows = await db.orm.public.AuditLog.where((x) =>
        x.action.in(["admin_provisioned", "admin_handover"])
      )
        .select("action")
        .orderBy((x) => x.id.asc())
        .all();

      expect({
        activeAccounts: await db.orm.public.Account.where({
          providerId: "credential",
          userId: successor.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        auditActions: auditRows.map((row) => row.action),
        previousBanned: previous?.banned,
        previousReason: previous?.banReason,
        previousSessions: await db.orm.public.Session.where({
          userId: current.id,
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        previousStatus: previous?.status,
        successorRole: created?.role,
        successorStatus: created?.status,
      }).toStrictEqual({
        activeAccounts: 1,
        auditActions: ["admin_provisioned", "admin_handover"],
        previousBanned: true,
        previousReason: "Admin handover",
        previousSessions: 0,
        previousStatus: "deactivated",
        successorRole: "admin",
        successorStatus: "active",
      });
    });
  });

  it("rejects Admin invitations and self-deactivation", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const invitation = await run(
        outcomeOf(
          inviteStaff({
            actor,
            email: "second-admin@example.test",
            name: "Second Admin",
            role: "admin",
          })
        )
      );

      const deactivation = await run(
        outcomeOf(
          deactivateAccount({
            actor,
            reason: "Attempting to remove my own access.",
            userId: actor.userId,
          })
        )
      );

      expect({
        activeAdmins: await db.orm.public.User.where({
          role: "admin",
          status: "active",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        adminAccounts: await db.orm.public.User.where({ role: "admin" })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        deactivation,
        invitation,
      }).toStrictEqual({
        activeAdmins: 1,
        adminAccounts: 1,
        deactivation: {
          code: "VALIDATION",
          message: "You cannot change your own account.",
        },
        invitation: {
          code: "VALIDATION",
          message: "Choose an OJT Adviser or Company Auditor.",
        },
      });
    });
  });
});
