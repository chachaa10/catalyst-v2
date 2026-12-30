import {
  activateInvitation,
  dispatchInvitation,
  inviteStaff,
  reissueInvitation,
} from "@catalyst-v2/core/identity";
import {
  NoticeMailer,
  notificationUnavailableError,
  relayDueNotices,
  readSystemHealth,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { Effect, Exit, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const leaseMs = 5 * 60_000;

const relayPolicy = {
  baseDelay: "1 millis",
  retries: 0,
  timeout: "100 millis",
} as const;

const dispatchPause = (now: Date, outcome: "accepted" | "quota") =>
  dispatchInvitation({
    now,
    secret: "pause-secret",
    send: () => Effect.succeed(outcome),
  });

const seedNoticeJob = async (
  db: Database,
  recipientId: string,
  input: {
    nextAttemptAt?: Date | null;
    slug: string;
    template: string;
  }
) => {
  const notification = await db.orm.public.Notification.create({
    body: "Notice body",
    notificationType:
      input.template === "student_announcement" ? "announcement" : "deadline",
    recipientId: BigInt(recipientId),
    slug: input.slug,
    title: `Notice ${input.slug}`,
  });

  return await db.orm.public.Job.create({
    idempotencyKey: `notification:${input.slug}`,
    jobType: "email_notification",
    nextAttemptAt: input.nextAttemptAt ?? null,
    payload: {
      recipientEmail: "recipient@test.local",
      template: input.template,
      variables: {},
    },
    status: "pending",
    subjectId: notification.id,
    subjectSlug: notification.slug,
    subjectType: "notification",
  });
};

const mailerLayer = (
  sent: string[],
  onSend?: () => "accepted" | "quota" | "auth"
) =>
  Layer.succeed(
    NoticeMailer,
    NoticeMailer.of({
      send: (message, options) =>
        Effect.suspend(() => {
          const outcome = onSend?.() ?? "accepted";

          if (outcome === "auth") {
            return Effect.fail(
              notificationUnavailableError({
                detail: "Sensitive provider detail",
                reason: "mail_auth_failed",
                transient: false,
              })
            );
          }

          if (outcome === "quota") {
            return Effect.fail(
              notificationUnavailableError({
                detail: "Daily user sending limit exceeded",
                reason: "mail_quota_exceeded",
                transient: false,
              })
            );
          }

          sent.push(
            `notification:${message.to}:${options?.idempotencyKey ?? ""}`
          );

          return Effect.void;
        }),
    })
  );

describe("invitation durable queue", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("reports mail authentication failure without exposing provider details", async () => {
    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);

        const job = await seedNoticeJob(db, actor.userId, {
          slug: "auth-failure",
          template: "student_announcement",
        });

        await run(relayDueNotices({ now: new Date() }));
        const health = await run(readSystemHealth(actor));
        expect(health).toMatchObject({
          email: "Authentication failed",
          failed: 1,
        });

        const stored = await db.orm.public.Job.where({
          id: job.id,
        }).firstOrThrow();

        expect(stored.lastError).toBe("mail_auth_failed");
      },
      {
        noticeMailer: mailerLayer([], () => "auth"),
        noticeMailerPolicy: relayPolicy,
      }
    );
  });

  it("sends invitations before routine notices and urgent notices before invitations", async () => {
    const sent: string[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2030-01-01T01:00:00.000Z");

        await run(
          inviteStaff({
            actor,
            email: "priority@test.local",
            name: "Priority Adviser",
            role: "adviser",
          })
        );

        await seedNoticeJob(db, actor.userId, {
          nextAttemptAt: now,
          slug: "priority-routine",
          template: "student_announcement",
        });

        const invitationMessages: string[] = [];

        const dispatch = () =>
          dispatchInvitation({
            now,
            secret: "priority-secret",
            send: (message) =>
              Effect.sync(() => {
                invitationMessages.push(message.email);
                sent.push(`activation:${message.idempotencyKey}`);

                return "accepted" as const;
              }),
          });

        const held = await run(relayDueNotices({ now }));
        const accepted = await run(dispatch());
        const after = await run(relayDueNotices({ now }));

        expect({
          accepted,
          after,
          held,
          invitationMessages,
          order: sent.map((entry) => entry.split(":")[0]),
        }).toStrictEqual({
          accepted: "accepted",
          after: { failed: 0, sent: 1 },
          held: { failed: 0, sent: 0 },
          invitationMessages: ["priority@test.local"],
          order: ["activation", "notification"],
        });
      },
      { noticeMailer: mailerLayer(sent), noticeMailerPolicy: relayPolicy }
    );
  });

  it("holds an invitation behind a higher priority urgent notice", async () => {
    const sent: string[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2030-01-01T01:00:00.000Z");

        await run(
          inviteStaff({
            actor,
            email: "urgent@test.local",
            name: "Urgent Adviser",
            role: "adviser",
          })
        );
        await seedNoticeJob(db, actor.userId, {
          nextAttemptAt: now,
          slug: "priority-urgent",
          template: "admin_data_request",
        });

        const invitationMessages: string[] = [];

        const dispatch = () =>
          dispatchInvitation({
            now,
            secret: "priority-secret",
            send: (message) =>
              Effect.sync(() => {
                invitationMessages.push(message.email);

                return "accepted" as const;
              }),
          });

        expect([
          await run(dispatch()),
          await run(relayDueNotices({ now })),
          await run(dispatch()),
          await run(relayDueNotices({ now })),
        ]).toStrictEqual([
          "idle",
          { failed: 0, sent: 1 },
          "accepted",
          { failed: 0, sent: 0 },
        ]);
        expect(invitationMessages).toStrictEqual(["urgent@test.local"]);
      },
      { noticeMailer: mailerLayer(sent), noticeMailerPolicy: relayPolicy }
    );
  });

  it("pauses invitations when a notice hits the provider quota and pauses notices for an invitation quota", async () => {
    const start = new Date("2030-01-01T01:00:00.000Z");
    const sent: string[] = [];
    let failNoticeQuota = true;

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);

        await run(
          inviteStaff({
            actor,
            email: "paused@test.local",
            name: "Paused Adviser",
            role: "adviser",
          })
        );
        await run(
          inviteStaff({
            actor,
            email: "paused-second@test.local",
            name: "Paused Second Adviser",
            role: "adviser",
          })
        );
        await seedNoticeJob(db, actor.userId, {
          nextAttemptAt: start,
          slug: "pause-notice",
          template: "admin_data_request",
        });

        const noticeQuota = await run(relayDueNotices({ now: start }));
        const heldInvitation = await run(dispatchPause(start, "accepted"));
        const resumedAt = new Date(start.getTime() + 3_600_000);

        const resumedNoticeQuota = await run(
          relayDueNotices({ now: resumedAt })
        );

        const resumedInvitation = await run(
          dispatchPause(resumedAt, "accepted")
        );

        const quotaAt = new Date(start.getTime() + 7_200_000);
        const invitationQuota = await run(dispatchPause(quotaAt, "quota"));
        await seedNoticeJob(db, actor.userId, {
          nextAttemptAt: quotaAt,
          slug: "pause-invitation-notice",
          template: "admin_data_request",
        });

        const heldNotice = await run(
          relayDueNotices({ now: new Date(quotaAt.getTime() + 1000) })
        );

        const resumedNotice = await run(
          relayDueNotices({
            now: new Date(quotaAt.getTime() + 3_600_000),
          })
        );

        expect({
          heldInvitation,
          heldNotice,
          invitationQuota,
          noticeQuota,
          resumedInvitation,
          resumedNotice,
          resumedNoticeQuota,
          sent,
        }).toStrictEqual({
          heldInvitation: "idle",
          heldNotice: { failed: 0, sent: 0 },
          invitationQuota: "quota",
          noticeQuota: { failed: 1, sent: 0 },
          resumedInvitation: "accepted",
          resumedNotice: { failed: 0, sent: 1 },
          resumedNoticeQuota: { failed: 0, sent: 1 },
          sent: [
            "notification:recipient@test.local:notification:pause-notice",
            "notification:recipient@test.local:notification:pause-invitation-notice",
          ],
        });
      },
      {
        noticeMailer: mailerLayer(sent, () =>
          failNoticeQuota ? ((failNoticeQuota = false), "quota") : "accepted"
        ),
        noticeMailerPolicy: relayPolicy,
      }
    );
  });

  it("reclaims a crashed invitation lease without sending while the lease is live or twice after completion", async () => {
    const sent: { email: string; token: string }[] = [];

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const start = new Date();

      await run(
        inviteStaff({
          actor,
          email: "restart@test.local",
          name: "Restart Adviser",
          role: "adviser",
        })
      );

      let attempts = 0;

      const dispatch = (now: Date) =>
        dispatchInvitation({
          now,
          secret: "restart-secret",
          send: (message) =>
            Effect.suspend(() => {
              attempts += 1;

              if (attempts === 1) {
                return Effect.die(new Error("worker stopped"));
              }

              sent.push({ email: message.email, token: message.token });

              return Effect.succeed("accepted" as const);
            }),
        });

      const crashed = await run(dispatch(start).pipe(Effect.exit));

      const job = await db.orm.public.Job.where({
        subjectType: "activation",
      }).firstOrThrow();

      const whileLeased = await run(dispatch(new Date(start.getTime() + 1000)));

      const reclaimed = await run(
        dispatch(new Date(start.getTime() + leaseMs + 1000))
      );

      const replay = await run(
        dispatch(new Date(start.getTime() + leaseMs + 86_400_000))
      );

      const completed = await db.orm.public.Job.where({
        id: job.id,
      }).firstOrThrow();

      expect({
        completed: {
          attempts: completed.attempts,
          status: completed.status,
        },
        crashed: Exit.isFailure(crashed),
        job: {
          leaseHeld:
            job.leaseExpiresAt !== null &&
            job.leaseExpiresAt.getTime() > start.getTime(),
          status: job.status,
        },
        reclaimed,
        replay,
        sentTo: sent.map((message) => message.email),
        whileLeased,
      }).toStrictEqual({
        completed: { attempts: 2, status: "completed" },
        crashed: true,
        job: { leaseHeld: true, status: "processing" },
        reclaimed: "accepted",
        replay: "idle",
        sentTo: ["restart@test.local"],
        whileLeased: "idle",
      });

      await expect(
        run(
          activateInvitation({
            token: sent[0]?.token ?? "",
            password: "Restart-test-123!",
          })
        )
      ).resolves.toBeTruthy();
    });
  });

  it("deduplicates repeated corrections and keeps only the newest reissued link valid", async () => {
    const sent: { email: string; token: string }[] = [];

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const now = new Date();
      const email = "old-address@test.local";
      const corrected = "new-address@test.local";

      await run(
        inviteStaff({
          actor,
          email,
          name: "Corrected Adviser",
          role: "adviser",
        })
      );

      const dispatch = () =>
        dispatchInvitation({
          now,
          secret: "correction-secret",
          send: (message) =>
            Effect.sync(() => {
              sent.push({ email: message.email, token: message.token });

              return "accepted" as const;
            }),
        });

      const first = await run(dispatch());

      const reissued = await run(
        reissueInvitation({ actor, email, correctedEmail: corrected })
      );

      const repeated = await run(
        reissueInvitation({
          actor,
          email: corrected,
          correctedEmail: corrected,
        })
      );

      const jobsBeforeDispatch = await db.orm.public.Job.where({
        subjectType: "activation",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const second = await run(dispatch());
      const replay = await run(dispatch());

      expect({
        first,
        jobsBeforeDispatch,
        reissued,
        repeated,
        replay,
        second,
        sent: sent.map((message) => message.email),
      }).toStrictEqual({
        first: "accepted",
        jobsBeforeDispatch: 2,
        reissued: true,
        repeated: true,
        replay: "idle",
        second: "accepted",
        sent: [email, corrected],
      });

      expect([
        await run(
          activateInvitation({
            token: sent[0]?.token ?? "",
            password: "Correction-test-123!",
          })
        ),
        await run(
          activateInvitation({
            token: sent[1]?.token ?? "",
            password: "Correction-test-123!",
          })
        ),
      ]).toStrictEqual([false, true]);
    });
  });

  it("refuses to send an expired link and lets a fresh reissue replace it", async () => {
    const sent: { token: string; expiresAt: Date }[] = [];
    const start = new Date(Date.now() - 4 * 86_400_000);
    const now = new Date();

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const email = "expired@test.local";

      await run(
        inviteStaff({
          actor,
          email,
          name: "Expired Adviser",
          role: "adviser",
        })
      );

      const dispatch = (at: Date, outcome: "accepted" | "transient") =>
        dispatchInvitation({
          now: at,
          secret: "expiry-secret",
          send: (message) =>
            Effect.sync(() => {
              sent.push({
                expiresAt: message.expiresAt,
                token: message.token,
              });

              return outcome;
            }),
        });

      const transient = await run(dispatch(start, "transient"));
      const expired = await run(dispatch(now, "accepted"));

      const failedJob = await db.orm.public.Job.where({
        subjectType: "activation",
      }).firstOrThrow();

      const oldToken = sent[0]?.token ?? "";

      const reissued = await run(
        reissueInvitation({ actor, email, correctedEmail: email })
      );

      const fresh = await run(dispatch(now, "accepted"));

      expect({
        expired,
        failedJob: {
          lastError: failedJob.lastError,
          status: failedJob.status,
        },
        fresh,
        transient,
        reissued,
        sentCount: sent.length,
      }).toStrictEqual({
        expired: "idle",
        failedJob: { lastError: "reissue", status: "failed" },
        fresh: "accepted",
        transient: "transient",
        reissued: true,
        sentCount: 2,
      });

      expect([
        await run(
          activateInvitation({
            token: oldToken,
            password: "Expiry-test-123!",
          })
        ),
        await run(
          activateInvitation({
            token: sent[1]?.token ?? "",
            password: "Expiry-test-123!",
          })
        ),
      ]).toStrictEqual([false, true]);
    });
  });

  it("shares the configured daily bulk limit across notices and invitations", async () => {
    const sent: string[] = [];
    const invitations: string[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2030-01-01T01:00:00.000Z");

        await db.orm.public.SystemSetting.create({
          settingKey: "email.daily_limit",
          settingValue: 1,
        });
        await run(
          inviteStaff({
            actor,
            email: "daily@test.local",
            name: "Daily Adviser",
            role: "adviser",
          })
        );
        await seedNoticeJob(db, actor.userId, {
          nextAttemptAt: now,
          slug: "daily-notice",
          template: "admin_data_request",
        });

        const notice = await run(relayDueNotices({ now }));

        const blockedInvitation = await run(
          dispatchInvitation({
            now,
            secret: "daily-secret",
            send: () =>
              Effect.sync(() => {
                invitations.push("invitation");

                return "accepted" as const;
              }),
          })
        );

        const nextDay = await run(
          dispatchInvitation({
            now: new Date(now.getTime() + 86_400_000),
            secret: "daily-secret",
            send: () =>
              Effect.sync(() => {
                invitations.push("invitation");

                return "accepted" as const;
              }),
          })
        );

        expect({
          blockedInvitation,
          invitations,
          nextDay,
          notice,
          sent,
        }).toStrictEqual({
          blockedInvitation: "idle",
          invitations: ["invitation"],
          nextDay: "accepted",
          notice: { failed: 0, sent: 1 },
          sent: ["notification:recipient@test.local:notification:daily-notice"],
        });
      },
      { noticeMailer: mailerLayer(sent), noticeMailerPolicy: relayPolicy }
    );
  });
});
