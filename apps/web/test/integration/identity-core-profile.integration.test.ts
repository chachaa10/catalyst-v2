import { getActor, updateDisplayName } from "@catalyst-v2/core/identity";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

describe("account profile display name", () => {
  afterAll(closeTestDatabase);

  it("updates the signed-in account name with an audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const current = await run(getActor({ userId: actor.userId }));

      if (current === null) {
        throw new Error("Expected the seeded Admin actor.");
      }

      const changed = await run(
        updateDisplayName({ actor: current, name: "  Renamed Admin  " })
      );

      const unchanged = await run(
        updateDisplayName({ actor: current, name: "Renamed Admin" })
      );

      const user = await db.user.findUniqueOrThrow({
        where: { id: BigInt(actor.userId) },
      });

      const audits = await db.auditLog.findMany({
        select: { action: true, actorId: true, entityId: true },
        where: { action: "account.profile.update" },
      });

      expect({
        audits: audits.map((audit) => ({
          action: audit.action,
          actorId: audit.actorId,
          entityId: audit.entityId,
        })),
        changed,
        name: user.name,
        unchanged,
      }).toStrictEqual({
        audits: [
          {
            action: "account.profile.update",
            actorId: BigInt(actor.userId),
            entityId: BigInt(actor.userId),
          },
        ],
        changed: {
          before: "Ada Admin",
          changed: true,
          email: "ada-admin@test.local",
          name: "Renamed Admin",
        },
        name: "Renamed Admin",
        unchanged: {
          before: "Renamed Admin",
          changed: false,
          email: "ada-admin@test.local",
          name: "Renamed Admin",
        },
      });
    });
  });

  it("requires account update permission before saving", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await db.permissionGrant.create({
        data: {
          action: "update",
          allowed: false,
          resource: "account",
          role: "admin",
        },
      });

      const current = await run(getActor({ userId: actor.userId }));

      if (current === null) {
        throw new Error("Expected the seeded Admin actor.");
      }

      const outcome = await run(
        outcomeOf(updateDisplayName({ actor: current, name: "Blocked Admin" }))
      );

      const user = await db.user.findUniqueOrThrow({
        where: { id: BigInt(actor.userId) },
      });

      expect({
        name: user.name,
        outcome,
      }).toStrictEqual({
        name: "Ada Admin",
        outcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
      });
    });
  });
});
