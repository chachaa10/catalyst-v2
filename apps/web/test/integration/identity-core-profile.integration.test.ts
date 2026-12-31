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

  it("rejects an Admin self-service name change and keeps the stored name", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const current = await run(getActor({ userId: actor.userId }));

      if (current === null) {
        throw new Error("Expected the seeded Admin actor.");
      }

      const outcome = await run(
        outcomeOf(
          updateDisplayName({ actor: current, name: "  Renamed Admin  " })
        )
      );

      const user = await db.orm.public.User.where({
        id: BigInt(actor.userId),
      }).firstOrThrow();

      const auditsRows = await db.orm.public.AuditLog.where({
        action: "account.profile.update",
      }).aggregate((a) => ({ total: a.count() }));

      const audits = auditsRows.total;

      expect({
        audits,
        name: user.name,
        outcome,
      }).toStrictEqual({
        audits: 0,
        name: "Ada Admin",
        outcome: {
          code: "FORBIDDEN",
          message: "You do not have permission for this action.",
        },
      });
    });
  });

  it("updates a non-Admin signed-in account name with an audit row", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);

      const adviser = await db.orm.public.User.create({
        email: "pat-adviser@test.local",
        givenName: "Pat",
        institutionId: BigInt(institutionId),
        name: "Pat Adviser",
        role: "adviser",
        slug: "pat-adviser",
        status: "active",
        surname: "Adviser",
      });

      const current = await run(getActor({ userId: String(adviser.id) }));

      if (current === null) {
        throw new Error("Expected the seeded Adviser actor.");
      }

      const changed = await run(
        updateDisplayName({ actor: current, name: "  Renamed Adviser  " })
      );

      const unchanged = await run(
        updateDisplayName({ actor: current, name: "Renamed Adviser" })
      );

      const user = await db.orm.public.User.where({
        id: adviser.id,
      }).firstOrThrow();

      const audits = await db.orm.public.AuditLog.where({
        action: "account.profile.update",
      })
        .select("action", "actorId", "entityId")
        .all();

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
            actorId: adviser.id,
            entityId: adviser.id,
          },
        ],
        changed: {
          before: "Pat Adviser",
          changed: true,
          email: "pat-adviser@test.local",
          name: "Renamed Adviser",
        },
        name: "Renamed Adviser",
        unchanged: {
          before: "Renamed Adviser",
          changed: false,
          email: "pat-adviser@test.local",
          name: "Renamed Adviser",
        },
      });
    });
  });
});
