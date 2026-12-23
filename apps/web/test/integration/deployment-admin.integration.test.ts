import { deployAdmin } from "@db/deployment-admin";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, withTestDatabase } from "./harness";

const first = {
  email: "head@example.test",
  givenName: "First",
  passwordHash: `${"a".repeat(32)}:${"b".repeat(128)}`,
  surname: "Admin",
};

describe("deployment Admin", () => {
  afterAll(closeTestDatabase);

  it("requires the current Admin and approval", async () => {
    await withTestDatabase(async ({ db }) => {
      const current = await Effect.runPromise(deployAdmin(db, first));
      const next = { ...first, email: "other@example.test" };

      await expect(
        Effect.runPromise(deployAdmin(db, next))
      ).rejects.toBeDefined();
      await expect(
        Effect.runPromise(deployAdmin(db, { ...next, replaces: current.slug }))
      ).rejects.toBeDefined();
    });
  });

  it("provisions once and requires the current Admin and approval for replacement", async () => {
    await withTestDatabase(async ({ db }) => {
      const deploy = async (input: Parameters<typeof deployAdmin>[1]) =>
        await Effect.runPromise(deployAdmin(db, input));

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
});
