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

      const admin = await db.user.findUniqueOrThrow({
        where: { id: BigInt(base.actor.userId) },
      });

      const student = await db.user.create({
        data: {
          email: "self-approval-student@test.local",
          givenName: "Dana",
          institutionId: admin.institutionId,
          name: "Dana Student",
          role: "student",
          slug: "self-approval-student",
          status: "active",
          surname: "Student",
        },
      });

      await db.studentProfile.create({
        data: { studentId: "20260151", userId: student.id },
      });

      const request = await db.accountCorrectionRequest.create({
        data: {
          previousValues: { givenName: "Dana" },
          proposedChanges: { givenName: "Changed" },
          reason: "School record correction requested by the Admin",
          recordVersion: 1,
          requesterId: admin.id,
          reviewerId: admin.id,
          slug: "self-approval-correction",
          status: "pending",
          targetUserId: student.id,
        },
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

      const stored = await db.accountCorrectionRequest.findUniqueOrThrow({
        where: { id: request.id },
      });

      const target = await db.user.findUniqueOrThrow({
        where: { id: student.id },
      });

      const approvals = await db.auditLog.count({
        where: { action: "account_correction_request.approved" },
      });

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
