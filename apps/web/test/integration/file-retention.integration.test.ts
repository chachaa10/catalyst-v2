import { FileStorage, purgeExpiredFiles } from "@catalyst-v2/core/documents";
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { withTestDatabase } from "./harness";

const dayMs = 86_400_000;

const seedOwner = async (db: Database) => {
  const institution = await db.institution.create({
    data: { name: "Retention College", slug: "retention-college" },
  });

  const user = await db.user.create({
    data: {
      email: "retention-admin@test.local",
      givenName: "Ada",
      institutionId: institution.id,
      name: "Ada Admin",
      role: "admin",
      slug: "retention-admin",
      status: "active",
      surname: "Admin",
    },
  });

  return { institution, user };
};

const seedFile = async (
  db: Database,
  uploadedById: bigint,
  input: {
    retentionExpiresAt?: Date | null;
    slug: string;
    storageKey: string;
  }
) => {
  const data = {
    mimeType: "application/pdf",
    originalFilename: `${input.slug}.pdf`,
    scanStatus: "pending" as const,
    sizeBytes: 1024n,
    slug: input.slug,
    storageKey: input.storageKey,
    uploadedById,
  };

  if (input.retentionExpiresAt === undefined) {
    return await db.file.create({ data });
  }

  return await db.file.create({
    data: {
      ...data,
      retentionExpiresAt: input.retentionExpiresAt,
    },
  });
};

describe("file retention", () => {
  it("defaults new file retention to 365 days and keeps explicit null", async () => {
    await withTestDatabase(async ({ db }) => {
      const { user } = await seedOwner(db);

      const created = await seedFile(db, user.id, {
        slug: "default-retention",
        storageKey: "files/2026/06/default-retention",
      });

      const legacy = await seedFile(db, user.id, {
        retentionExpiresAt: null,
        slug: "legacy-retention",
        storageKey: "files/2026/06/legacy-retention",
      });

      expect(created.retentionExpiresAt).toBeInstanceOf(Date);
      expect(legacy.retentionExpiresAt).toBeNull();

      const expiresAt = created.retentionExpiresAt;

      const retentionDays =
        expiresAt === null
          ? 0
          : (expiresAt.getTime() - created.createdAt.getTime()) / dayMs;

      expect(retentionDays).toBeGreaterThan(364);
      expect(retentionDays).toBeLessThan(366);
    });
  });

  it("removes only unreferenced expired files and skips referenced ones", async () => {
    const deletedKeys: string[] = [];

    const storage = Layer.succeed(
      FileStorage,
      FileStorage.of({
        delete: (key) =>
          Effect.sync(() => {
            deletedKeys.push(key);
          }),
        downloadLink: () => Effect.die("unexpected storage download link"),
        upload: () => Effect.die("unexpected storage upload"),
      })
    );

    await withTestDatabase(
      async ({ db, run }) => {
        const { user } = await seedOwner(db);
        const now = new Date();
        const past = new Date(now.getTime() - dayMs);
        const future = new Date(now.getTime() + dayMs);

        await seedFile(db, user.id, {
          retentionExpiresAt: past,
          slug: "expired-free",
          storageKey: "files/2026/06/expired-free",
        });

        const referenced = await seedFile(db, user.id, {
          retentionExpiresAt: past,
          slug: "expired-linked",
          storageKey: "files/2026/06/expired-linked",
        });

        await seedFile(db, user.id, {
          retentionExpiresAt: future,
          slug: "active-file",
          storageKey: "files/2026/06/active-file",
        });

        await seedFile(db, user.id, {
          retentionExpiresAt: null,
          slug: "legacy-null",
          storageKey: "files/2026/06/legacy-null",
        });

        const announcement = await db.announcement.create({
          data: {
            authorId: user.id,
            body: "Announcement body",
            scopeType: "system_wide",
            slug: "retention-announcement",
            title: "Retention announcement",
          },
        });

        await db.announcementFile.create({
          data: {
            announcementId: announcement.id,
            fileId: referenced.id,
          },
        });

        const result = await run(purgeExpiredFiles({ limit: 10, now }));

        expect(result).toStrictEqual({ removed: 1, skipped: 0 });
        expect(deletedKeys).toStrictEqual(["files/2026/06/expired-free"]);

        const remaining = await db.file.findMany({
          select: { slug: true },
          where: {
            slug: {
              in: [
                "expired-free",
                "expired-linked",
                "active-file",
                "legacy-null",
              ],
            },
          },
        });

        expect(remaining.map((row) => row.slug).toSorted()).toStrictEqual([
          "active-file",
          "expired-linked",
          "legacy-null",
        ]);
      },
      { fileStorage: storage }
    );
  });
});
