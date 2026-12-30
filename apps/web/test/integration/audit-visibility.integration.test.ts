import { listAudit as listAcademicsAudit } from "@catalyst-v2/core/academics";
import {
  auditForTarget,
  exportAudit,
  listAudit,
  recordAuditEvent,
} from "@catalyst-v2/core/audit";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

describe("Admin audit visibility", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("excludes private records and strips private metadata and reasons", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await run(
        recordAuditEvent({
          action: "account.created",
          actorId: actor.userId,
          actorRole: actor.role,
          metadata: {
            nested: { password: "secret", safe: "keep", token: "abc" },
            otp: "123456",
            password: "secret",
            studentId: "20260001",
          },
          outcome: "done",
          reason: "Created student account",
          targetId: "student-user",
          targetType: "user",
        })
      );
      await run(
        recordAuditEvent({
          action: "term.restored",
          actorId: actor.userId,
          actorRole: actor.role,
          outcome: "done",
          reason: "Restored archived term",
          targetId: "term-1",
          targetType: "academic_term",
        })
      );
      await run(
        recordAuditEvent({
          action: "placement.end",
          actorId: actor.userId,
          actorRole: actor.role,
          outcome: "denied",
          reason: "no permission",
          targetId: "placement-denied",
          targetType: "placement",
        })
      );
      await run(
        recordAuditEvent({
          action: "placement.end",
          actorId: actor.userId,
          actorRole: actor.role,
          outcome: "done",
          reason: "Private student detail",
          targetId: "placement-private",
          targetType: "placement",
        })
      );

      const privateRows = [
        {
          action: "file.read",
          entitySlug: "file-1",
          entityType: "file",
          newValues: { outcome: "done", path: "private/evidence.pdf" },
          reason: "Private file note",
        },
        {
          action: "journal.create",
          entitySlug: "journal-1",
          entityType: "daily_journal",
          newValues: { outcome: "done", body: "Private journal entry" },
          reason: "Private journal",
        },
        {
          action: "inbox.message.send",
          entitySlug: "message-1",
          entityType: "thread_message",
          newValues: { outcome: "done", body: "Private message" },
          reason: "Private message",
        },
        {
          action: "privacy_request.submit",
          entitySlug: "privacy-1",
          entityType: "privacy_request",
          newValues: { outcome: "done", details: "Private case details" },
          reason: "Private privacy case",
        },
        {
          action: "application.submit",
          entitySlug: "application-1",
          entityType: "application",
          newValues: { outcome: "done", coverNote: "Private cover note" },
          reason: "Private application detail",
        },
        {
          action: "student_record.read",
          entitySlug: "student-1",
          entityType: "student",
          newValues: { outcome: "done", read: "student_record" },
          reason: "Private student record",
        },
      ];

      await db.auditLog.createMany({
        data: privateRows.map((row) => ({
          ...row,
          actorId: BigInt(actor.userId),
          actorRole: actor.role,
        })),
      });

      const page = await run(listAudit({ actor, filter: {}, limit: 100 }));

      expect(
        page.rows.map((row) => ({
          action: row.action,
          metadata: row.metadata,
          reason: row.reason,
          targetType: row.targetType,
        }))
      ).toStrictEqual([
        {
          action: "placement.end",
          metadata: null,
          reason: "no permission",
          targetType: "placement",
        },
        {
          action: "term.restored",
          metadata: null,
          reason: "Restored archived term",
          targetType: "academic_term",
        },
        {
          action: "account.created",
          metadata: {
            nested: { safe: "keep" },
            studentId: "20260001",
          },
          reason: "Created student account",
          targetType: "user",
        },
      ]);

      const csv = await run(
        exportAudit({ actor, filter: {}, reason: "Review audit visibility" })
      );

      expect({
        containsAccount: csv.includes("account.created"),
        containsTerm: csv.includes("term.restored"),
        containsDeniedPlacement: csv.includes("placement-denied"),
        containsPrivatePlacement: csv.includes("placement-private"),
        containsFile: csv.includes("file-1"),
        containsJournal: csv.includes("journal-1"),
        containsMessage: csv.includes("message-1"),
        containsPrivacy: csv.includes("privacy-1"),
        containsApplication: csv.includes("application-1"),
        containsStudent: csv.includes("student-1"),
        containsSecret: csv.includes("secret"),
      }).toStrictEqual({
        containsAccount: true,
        containsTerm: true,
        containsDeniedPlacement: true,
        containsPrivatePlacement: false,
        containsFile: false,
        containsJournal: false,
        containsMessage: false,
        containsPrivacy: false,
        containsApplication: false,
        containsStudent: false,
        containsSecret: false,
      });
    });
  });

  it("rejects private target type and action filters for list and export", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const privateFilters = [
        { targetType: "file" },
        { targetType: "daily_journal" },
        { targetType: "communication_thread" },
        { targetType: "privacy_request" },
        { targetType: "student" },
        { action: "journal.create" },
        { action: "inbox.message.send" },
        { action: "file.read" },
      ];

      const results = await run(
        Effect.forEach((filter: (typeof privateFilters)[number]) =>
          Effect.gen(function* privateFilterCheck() {
            const listed = yield* outcomeOf(listAudit({ actor, filter }));

            const exported = yield* outcomeOf(
              exportAudit({
                actor,
                filter,
                reason: "Attempt private export",
              })
            );

            return {
              exported: exported.code,
              filter,
              listed: listed.code,
            };
          })
        )(privateFilters)
      );

      expect({
        results,
        exportedRows: await db.auditLog.findMany({
          where: { action: "audit.export" },
        }),
      }).toStrictEqual({
        exportedRows: [],
        results: privateFilters.map((filter) => ({
          exported: "FORBIDDEN",
          filter,
          listed: "FORBIDDEN",
        })),
      });
    });
  });

  it("keeps administrative operations, configuration, delivery and access events", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const allowed = [
        { action: "account.created", entityType: "user", slug: "user-1" },
        {
          action: "term.restored",
          entityType: "academic_term",
          slug: "term-1",
        },
        { action: "section.update", entityType: "section", slug: "section-1" },
        { action: "notice.resend", entityType: "user", slug: "notice-1" },
        {
          action: "announcement.post",
          entityType: "announcement",
          slug: "announcement-1",
        },
        { action: "audit.export", entityType: "audit", slug: "audit-1" },
        {
          action: "recruitment.decide",
          entityType: "company",
          slug: "company-1",
        },
      ];

      await db.auditLog.createMany({
        data: allowed.map((row) => ({
          action: row.action,
          actorId: BigInt(actor.userId),
          actorRole: actor.role,
          entitySlug: row.slug,
          entityType: row.entityType,
          newValues: { outcome: "done" },
          reason: "Administrative operation",
        })),
      });

      const page = await run(listAudit({ actor, filter: {}, limit: 100 }));

      expect(page.rows.map((row) => row.action).toSorted()).toStrictEqual(
        allowed.map((row) => row.action).toSorted()
      );
    });
  });

  it("hides verification notes and sanitizes auditForTarget on company history", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await db.auditLog.createMany({
        data: [
          {
            action: "company.verified",
            actorId: BigInt(actor.userId),
            actorRole: actor.role,
            entitySlug: "company-audit",
            entityType: "company",
            newValues: { outcome: "done" },
            reason: "Verified company",
          },
          {
            action: "company.archive",
            actorId: BigInt(actor.userId),
            actorRole: actor.role,
            entitySlug: "company-audit",
            entityType: "company",
            newValues: {
              internalNote: "secret note",
              outcome: "done",
              password: "secret",
              status: "archived",
            },
            reason: "Archived company",
          },
          {
            action: "verification.registration.note",
            actorId: BigInt(actor.userId),
            actorRole: actor.role,
            entitySlug: "company-audit",
            entityType: "company",
            newValues: { note: "internal note", outcome: "done" },
            reason: "internal note",
          },
        ],
      });

      const rows = await run(
        auditForTarget({
          actor,
          targetId: "company-audit",
          targetType: "company",
        })
      );

      expect({
        actions: rows.map((row) => row.action).toSorted(),
        archiveMetadata: rows.find((row) => row.action === "company.archive")
          ?.metadata,
        reasons: rows
          .map((row) => row.reason ?? "")
          .toSorted((left, right) => left.localeCompare(right)),
      }).toStrictEqual({
        actions: ["company.archive", "company.verified"],
        archiveMetadata: { status: "archived" },
        reasons: ["Archived company", "Verified company"],
      });
    });
  });

  it("denies private targets for auditForTarget", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const privateTargetTypes = [
        "file",
        "daily_journal",
        "communication_thread",
        "thread_message",
        "privacy_request",
        "student",
      ];

      const outcomes = await run(
        Effect.forEach((targetType: string) =>
          outcomeOf(
            auditForTarget({
              actor,
              targetId: "private-target",
              targetType,
            })
          )
        )(privateTargetTypes)
      );

      expect(outcomes.map((outcome) => outcome.code)).toStrictEqual(
        privateTargetTypes.map(() => "FORBIDDEN")
      );
    });
  });

  it("applies Admin visibility and sanitization to academics audit history", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await db.auditLog.createMany({
        data: [
          {
            action: "term.update",
            actorId: BigInt(actor.userId),
            actorRole: actor.role,
            entitySlug: "term-audit",
            entityType: "academic_term",
            newValues: { outcome: "done" },
            reason: "OTP 123456 issued to student",
          },
          {
            action: "profile.skills.update",
            actorId: BigInt(actor.userId),
            actorRole: actor.role,
            entitySlug: "term-audit",
            entityType: "academic_term",
            newValues: { outcome: "done" },
            reason: "Private profile change",
          },
          {
            action: "journal.create",
            actorId: BigInt(actor.userId),
            actorRole: actor.role,
            entitySlug: "journal-audit",
            entityType: "daily_journal",
            newValues: { outcome: "done" },
            reason: "Private journal",
          },
        ],
      });

      const rows = await run(
        listAcademicsAudit({
          actor,
          targetId: "term-audit",
          targetType: "academic_term",
        })
      );

      const privateOutcome = await run(
        outcomeOf(
          listAcademicsAudit({
            actor,
            targetId: "journal-audit",
            targetType: "daily_journal",
          })
        )
      );

      expect({
        privateCode: privateOutcome.code,
        rows: rows.map((row) => ({ action: row.action, reason: row.reason })),
      }).toStrictEqual({
        privateCode: "FORBIDDEN",
        rows: [{ action: "term.update", reason: null }],
      });
    });
  });
});
