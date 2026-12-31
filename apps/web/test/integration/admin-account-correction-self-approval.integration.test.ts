import {
  listAssignedCorrections,
  reviewAccountCorrection,
} from "@catalyst-v2/core/requests";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

describe("Admin account correction self-approval", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("hides and denies a protected correction requested by the reviewing Admin", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedAdmin(db);

      const admin = await db.orm.public.User.where({
        id: BigInt(base.actor.userId),
      }).firstOrThrow();

      const student = await db.orm.public.User.create({
        email: "self-approval-student@test.local",
        givenName: "Dana",
        institutionId: admin.institutionId,
        name: "Dana Student",
        role: "student",
        slug: "self-approval-student",
        status: "active",
        surname: "Student",
      });

      await db.orm.public.StudentProfile.create({
        studentId: "20260151",
        userId: student.id,
      });

      const request = await db.orm.public.AccountCorrectionRequest.create({
        previousValues: { givenName: "Dana" },
        proposedChanges: { givenName: "Changed" },
        reason: "School record correction requested by the Admin",
        recordVersion: 1,
        requesterId: admin.id,
        reviewerId: admin.id,
        slug: "self-approval-correction",
        status: "pending",
        targetUserId: student.id,
      });

      const queue = await run(listAssignedCorrections({ actor: base.actor }));

      const denied = await run(
        outcomeOf(
          reviewAccountCorrection({
            actor: base.actor,
            decision: "approved",
            reason: "The same Admin must not approve this request",
            slug: request.slug,
          })
        )
      );

      const stored = await db.orm.public.AccountCorrectionRequest.where({
        id: request.id,
      }).firstOrThrow();

      const target = await db.orm.public.User.where({
        id: student.id,
      }).firstOrThrow();

      const approvals = await db.orm.public.AuditLog.where({
        action: "account_correction_request.approved",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      expect({
        approvals,
        denied,
        queue: queue.map((item) => item.slug),
        reviewedAt: stored.reviewedAt,
        status: stored.status,
        targetName: target.givenName,
      }).toStrictEqual({
        approvals: 0,
        denied: {
          code: "CONFLICT",
          message: "A final decision cannot be withdrawn.",
        },
        queue: [],
        reviewedAt: null,
        status: "pending",
        targetName: "Dana",
      });
    });
  });
});
