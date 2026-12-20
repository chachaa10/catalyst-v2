import {
  ApplicationValidationError,
  compareStudentOffers,
} from "@catalyst-v2/core/applications";
import type { Actor } from "@catalyst-v2/core/identity";
import {
  NotificationValidationError,
  sendInboxMessage,
} from "@catalyst-v2/core/notifications";
import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { mapModuleFailure } from "@/lib/server/module-error-mapping.server";

const studentActorFor = (userId: string, slug: string) =>
  ({
    assignmentId: slug,
    role: "student",
    scopeId: "main",
    scopeType: "institution",
    userId,
  }) satisfies Actor;

describe("module error mapping at the transport boundary", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("maps an application validation failure and keeps its copy", async () => {
    await withTestDatabase(async ({ db, run }) => {
      await seedAdmin(db);

      const user = await db.user.create({
        data: {
          email: "typed-errors-applications@test.local",
          givenName: "Ada",
          name: "Ada Applicant",
          role: "student",
          slug: "typed-errors-applicant",
          status: "active",
          surname: "Applicant",
        },
      });

      const actor = studentActorFor(String(user.id), user.slug);

      const failure = await run(
        compareStudentOffers({
          actor,
          offerIds: ["offer-1", "offer-2", "offer-3", "offer-4"],
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      if (!(failure instanceof ApplicationValidationError)) {
        throw new TypeError("Expected an application validation error.");
      }

      expect({
        hasMessage: Object.hasOwn(failure, "message"),
        reason: failure.reason,
        tag: failure._tag,
        transient: failure.transient,
      }).toStrictEqual({
        hasMessage: false,
        reason: "offer_compare_limit",
        tag: "ApplicationValidationError",
        transient: false,
      });

      expect(mapModuleFailure(failure)).toStrictEqual({
        code: "VALIDATION",
        fieldErrors: { offerIds: "Choose up to 3 offers to compare." },
        message: "Choose up to 3 offers to compare.",
      });
    });
  });

  it("maps a notification validation failure and keeps its copy", async () => {
    await withTestDatabase(async ({ db, run }) => {
      await seedAdmin(db);

      const user = await db.user.create({
        data: {
          email: "typed-errors-notifications@test.local",
          givenName: "Nina",
          name: "Nina Notified",
          role: "student",
          slug: "typed-errors-notified",
          status: "active",
          surname: "Notified",
        },
      });

      const actor = studentActorFor(String(user.id), user.slug);

      const failure = await run(
        sendInboxMessage({
          actor,
          attachments: [],
          body: "   ",
          nonce: null,
          now: new Date("2026-06-01T12:00:00.000Z"),
          threadSlug: "thread-1",
        }).pipe(
          Effect.match({
            onFailure: (error) => error,
            onSuccess: () => null,
          })
        )
      );

      if (!(failure instanceof NotificationValidationError)) {
        throw new TypeError("Expected a notification validation error.");
      }

      expect({
        hasMessage: Object.hasOwn(failure, "message"),
        reason: failure.reason,
        tag: failure._tag,
        transient: failure.transient,
      }).toStrictEqual({
        hasMessage: false,
        reason: "message_required",
        tag: "NotificationValidationError",
        transient: false,
      });

      expect(mapModuleFailure(failure)).toStrictEqual({
        code: "VALIDATION",
        fieldErrors: { body: "Enter a message." },
        message: "Enter a message.",
      });
    });
  });
});
