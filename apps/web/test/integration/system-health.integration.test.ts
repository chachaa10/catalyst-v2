import { readSystemHealth } from "@catalyst-v2/core/notifications";
import { afterAll, describe, it, expect } from "vite-plus/test";

import {
  seedAdmin,
  closeTestDatabase,
  withTestDatabase,
  outcomeOf,
} from "./harness";

describe("Admin system health", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("keeps real zeros when the backup source is disconnected and denies other roles", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const health = await run(readSystemHealth(actor));
      expect(health).toMatchObject({
        database: "Connected",
        email: null,
        used: 0,
        limit: 400,
        queued: 0,
        failed: 0,
        processing: "Idle",
        storageBytes: "0",
        backup: null,
      });

      const denied = await run(
        outcomeOf(readSystemHealth({ ...actor, role: "adviser" }))
      );

      expect(denied.code).toBe("FORBIDDEN");
      await expect(db.systemSetting.count()).resolves.toBe(0);
    });
  });

  it("keeps zero mail counts when storage metadata is unavailable", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      await db.$executeRaw`SAVEPOINT storage_outage`;
      await db.$executeRaw`ALTER TABLE files RENAME TO unavailable_files`;
      const result = await run(readSystemHealth(actor));
      await db.$executeRaw`ROLLBACK TO SAVEPOINT storage_outage`;
      expect(result).toMatchObject({
        database: "Connected",
        queued: 0,
        failed: 0,
        storageBytes: null,
      });
    });
  });

  it("reports delivery failures, dispatch usage, expired leases and the last successful backup without consuming jobs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const now = new Date();
      await db.systemSetting.createMany({
        data: [
          { settingKey: "email.daily_limit", settingValue: 75 },
          {
            settingKey: "backup.last_success_at",
            settingValue: now.toISOString(),
          },
        ],
      });

      const mail = {
        jobType: "email_notification" as const,
        subjectId: 1n,
        subjectType: "notice",
      };

      await db.job.createMany({
        data: [
          { ...mail, status: "completed", completedAt: now },
          { ...mail, status: "retry" },
          { ...mail, status: "pending" },
          { ...mail, status: "failed", lastError: "mail_auth_failed" },
          {
            ...mail,
            jobType: "file_scan",
            status: "processing",
            leaseExpiresAt: new Date(0),
          },
        ],
      });
      await db.file.create({
        data: {
          slug: "sample",
          originalFilename: "sample.txt",
          mimeType: "text/plain",
          storageKey: "private/sample",
          sizeBytes: 123n,
          uploadedById: BigInt(actor.userId),
        },
      });
      const health = await run(readSystemHealth(actor));
      expect(health).toMatchObject({
        email: "Authentication failed",
        used: 1,
        limit: 75,
        queued: 2,
        failed: 1,
        processing: "Expired lease",
        storageBytes: "123",
        backup: now.toISOString(),
      });
      await expect(db.job.count()).resolves.toBe(5);
    });
  });
});
