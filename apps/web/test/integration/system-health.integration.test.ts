import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  observeSystemHealth,
  readSystemHealth,
} from "@catalyst-v2/core/notifications";
import { createPrismaClient } from "@db/index";
import { Effect, ManagedRuntime } from "effect";
import { afterAll, describe, it, expect } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import {
  seedAdmin,
  closeTestDatabase,
  withTestDatabase,
  outcomeOf,
} from "./harness";
import { truncateTestDatabase } from "./truncate";

describe("Admin system health", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("races worker observations, keeps open episodes across unknown readings and alerts again only after recovery", async () => {
    const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
    const runtime = ManagedRuntime.make(createAppLayer(db));

    try {
      await truncateTestDatabase(db);
      const { actor } = await seedAdmin(db);

      const observe = async () => {
        await runtime.runPromise(observeSystemHealth());
      };

      const fail = async () =>
        await db.orm.public.SystemSetting.upsert({
          create: {
            settingKey: "backup.last_failure_at",
            settingValue: "2026-01-02T00:00:00Z",
          },
          update: { settingValue: "2026-01-02T00:00:00Z" },
          conflictOn: ["settingKey"],
        });

      await fail();
      await runtime.runPromise(
        Effect.all([observeSystemHealth(), observeSystemHealth()], {
          concurrency: 2,
        })
      );
      await observe();
      await db.orm.public.SystemSetting.where({
        settingKey: "backup.last_failure_at",
      }).deleteFirst();
      await observe();
      await fail();
      await observe();

      const count = async () =>
        await db.orm.public.Notification.where({
          recipientId: BigInt(actor.userId),
          subjectType: "system_health",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total);

      await expect(count()).resolves.toBe(1);
      await db.orm.public.SystemSetting.create({
        settingKey: "backup.last_success_at",
        settingValue: "2026-01-03T00:00:00Z",
      });
      await observe();
      await db.orm.public.SystemSetting.where({
        settingKey: "backup.last_failure_at",
      }).updateFirst({ settingValue: "2026-01-04T00:00:00Z" });
      await observe();
      await expect(count()).resolves.toBe(2);
      await expect(
        db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(0);
    } finally {
      await truncateTestDatabase(db);
      await runtime.dispose();
      await db.close();
    }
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
      await expect(
        db.orm.public.SystemSetting.aggregate((a) => ({
          total: a.count(),
        })).then((r) => r.total)
      ).resolves.toBe(0);
    });
  });

  it("keeps zero mail counts when storage metadata is unavailable", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      await db.execute(
        db.raw.sql`SAVEPOINT storage_outage`.affectedCount().build()
      );
      await db.execute(
        db.raw.sql`ALTER TABLE files RENAME TO unavailable_files`
          .affectedCount()
          .build()
      );
      const result = await run(readSystemHealth(actor));
      await db.execute(
        db.raw.sql`ROLLBACK TO SAVEPOINT storage_outage`.affectedCount().build()
      );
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
      await db.orm.public.SystemSetting.createAll([
        { settingKey: "email.daily_limit", settingValue: 75 },
        {
          settingKey: "backup.last_success_at",
          settingValue: now.toISOString(),
        },
      ]);

      const mail = {
        jobType: "email_notification" as const,
        subjectId: 1n,
        subjectType: "notice",
      };

      await db.orm.public.Job.createAll([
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
      ]);
      await db.orm.public.File.create({
        slug: "sample",
        originalFilename: "sample.txt",
        mimeType: "text/plain",
        storageKey: "private/sample",
        sizeBytes: 123n,
        uploadedById: BigInt(actor.userId),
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
      await expect(
        db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(5);
      await db.orm.public.File.where({ slug: "sample" }).updateFirst({
        sizeBytes: 8_589_934_592n,
      });
      await db.orm.public.SystemSetting.where({
        settingKey: "email.daily_limit",
      }).updateFirst({ settingValue: 1 });
      await db.orm.public.Job.create({
        ...mail,
        status: "failed",
        lastError: "mail_auth_failed",
      });
      await run(observeSystemHealth());
      await run(observeSystemHealth());
      const observed = await run(readSystemHealth(actor));

      const rows = await db.orm.public.Notification.where({
        recipientId: BigInt(actor.userId),
      })
        .orderBy((x) => x.subjectSlug.asc())
        .all();

      expect(observed.alerts).toHaveLength(5);
      expect(rows.map((row) => row.subjectSlug)).toStrictEqual([
        "delivery",
        "outage",
        "processing",
        "quota",
        "storage",
      ]);
      await expect(
        db.orm.public.Job.aggregate((a) => ({ total: a.count() })).then(
          (r) => r.total
        )
      ).resolves.toBe(6);
    });
  });
});
