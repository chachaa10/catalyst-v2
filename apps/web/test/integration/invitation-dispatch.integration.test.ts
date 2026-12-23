import {
  activateInvitation,
  dispatchInvitation,
  inviteStaff,
  reissueInvitation,
} from "@catalyst-v2/core/identity";
import {
  NoticeMailer,
  relayDueNotices,
  relayEmailJobs,
} from "@catalyst-v2/core/notifications";
import type { Database } from "@catalyst-v2/db";
import { Effect, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const leaseMs = 5 * 60_000;

const seedNoticeJob = async (
  db: Database,
  recipientId: string,
  input: { nextAttemptAt?: Date | null; slug: string; template: string }
) => {
  const notification = await db.notification.create({
    data: {
      body: "Notice body",
      notificationType:
        input.template === "student_announcement" ? "announcement" : "deadline",
      recipientId: BigInt(recipientId),
      slug: input.slug,
      title: `Notice ${input.slug}`,
    },
  });

  return await db.job.create({
    data: {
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
    },
  });
};

const mailerLayer = (sent: string[]) =>
  Layer.succeed(
    NoticeMailer,
    NoticeMailer.of({
      send: (message, options) =>
        Effect.sync(() => {
          sent.push(
            `notification:${message.to}:${options?.idempotencyKey ?? ""}`
          );
        }),
    })
  );

describe("invitation dispatch and restart", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("reissues an expired link even while its activation job is still waiting in retry", async () => {
    const sent: { token: string; expiresAt: Date }[] = [];
    const start = new Date(Date.now() - 4 * 86_400_000);
    const now = new Date();

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const email = "retry-expired@test.local";

      await run(
        inviteStaff({
          actor,
          email,
          name: "Retry Expired Adviser",
          role: "adviser",
        })
      );

      const dispatch = (at: Date, outcome: "accepted" | "quota") =>
        dispatchInvitation({
          now: at,
          secret: "retry-expired-secret",
          send: (message) =>
            Effect.sync(() => {
              sent.push({
                expiresAt: message.expiresAt,
                token: message.token,
              });

              return outcome;
            }),
        });

      await expect(run(dispatch(start, "quota"))).resolves.toBe("quota");

      const retryJob = await db.job.findFirstOrThrow({
        where: { subjectType: "activation" },
      });

      expect(retryJob.status).toBe("retry");

      const reissued = await run(
        reissueInvitation({ actor, email, correctedEmail: email })
      );

      const fresh = await run(dispatch(now, "accepted"));

      expect({ fresh, reissued, sentCount: sent.length }).toStrictEqual({
        fresh: "accepted",
        reissued: true,
        sentCount: 2,
      });

      expect(sent[1]?.expiresAt.getTime()).toBeGreaterThan(now.getTime());

      expect([
        await run(
          activateInvitation({
            token: sent[0]?.token ?? "",
            password: "Retry-expired-123!",
          })
        ),
        await run(
          activateInvitation({
            token: sent[1]?.token ?? "",
            password: "Retry-expired-123!",
          })
        ),
      ]).toStrictEqual([false, true]);
    });
  });

  it("reuses one activation job and one idempotency key across a worker restart", async () => {
    const sent: { email: string; idempotencyKey: string; token: string }[] = [];
    let calls = 0;

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const start = new Date();

      await run(
        inviteStaff({
          actor,
          email: "restart-key@test.local",
          name: "Restart Key Adviser",
          role: "adviser",
        })
      );

      const job = await db.job.findFirstOrThrow({
        where: { subjectType: "activation" },
      });

      const dispatch = (now: Date) =>
        dispatchInvitation({
          now,
          secret: "restart-key-secret",
          send: (message) =>
            Effect.suspend(() => {
              calls += 1;

              if (calls === 1) {
                return Effect.die(new Error("worker stopped"));
              }

              sent.push({
                email: message.email,
                idempotencyKey: message.idempotencyKey,
                token: message.token,
              });

              return Effect.succeed("accepted" as const);
            }),
        });

      const crashed = await run(dispatch(start).pipe(Effect.exit));

      const blocked = await run(dispatch(new Date(start.getTime() + 1000)));

      const resumed = await run(
        dispatch(new Date(start.getTime() + leaseMs + 1000))
      );

      const replay = await run(
        dispatch(new Date(start.getTime() + leaseMs + 86_400_000))
      );

      expect({
        blocked,
        crashed: crashed._tag,
        replay,
        resumed,
        sent: sent.map(({ email, idempotencyKey }) => ({
          email,
          idempotencyKey,
        })),
      }).toStrictEqual({
        blocked: "idle",
        crashed: "Failure",
        replay: "idle",
        resumed: "accepted",
        sent: [
          {
            email: "restart-key@test.local",
            idempotencyKey: `activation-${String(job.id)}`,
          },
        ],
      });

      await expect(
        run(
          activateInvitation({
            token: sent[0]?.token ?? "",
            password: "Restart-key-123!",
          })
        )
      ).resolves.toBeTruthy();
    });
  });

  it("orders authentication, urgent notice, invitation and routine notice under a shared daily limit", async () => {
    const sent: string[] = [];
    const invitations: string[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor } = await seedAdmin(db);
        const now = new Date("2030-01-01T01:00:00.000Z");
        const nextDay = new Date(now.getTime() + 86_400_000);
        const thirdDay = new Date(now.getTime() + 2 * 86_400_000);

        await run(
          inviteStaff({
            actor,
            email: "cross-class@test.local",
            name: "Cross Class Adviser",
            role: "adviser",
          })
        );
        await seedNoticeJob(db, actor.userId, {
          nextAttemptAt: now,
          slug: "cross-routine",
          template: "student_announcement",
        });
        await seedNoticeJob(db, actor.userId, {
          nextAttemptAt: now,
          slug: "cross-urgent",
          template: "admin_data_request",
        });
        await db.job.create({
          data: {
            idempotencyKey: "otp:cross-class",
            jobType: "email_notification",
            nextAttemptAt: now,
            payload: { code: "123456", recipientEmail: "otp@test.local" },
            status: "pending",
            subjectId: BigInt(actor.userId),
            subjectType: "otp",
          },
        });

        const dispatch = (at: Date) =>
          dispatchInvitation({
            dailyLimit: 1,
            now: at,
            secret: "cross-class-secret",
            send: (message) =>
              Effect.sync(() => {
                invitations.push(message.email);
                sent.push(`activation:${message.idempotencyKey}`);

                return "accepted" as const;
              }),
          });

        const results = {
          auth: await run(relayEmailJobs({ dailyLimit: 1, now })),
          urgent: await run(relayDueNotices({ dailyLimit: 1, now })),
          invitationBlocked: await run(dispatch(now)),
          routineBlocked: await run(relayDueNotices({ dailyLimit: 1, now })),
          invitationNextDay: await run(dispatch(nextDay)),
          routineNextDay: await run(
            relayDueNotices({ dailyLimit: 1, now: nextDay })
          ),
          routineThirdDay: await run(
            relayDueNotices({ dailyLimit: 1, now: thirdDay })
          ),
        };

        expect({
          invitations,
          results,
          sentOrder: sent.map((entry) => entry.split(":")[0]),
        }).toStrictEqual({
          invitations: ["cross-class@test.local"],
          results: {
            auth: { failed: 0, sent: 1 },
            invitationBlocked: "idle",
            invitationNextDay: "accepted",
            routineBlocked: { failed: 0, sent: 0 },
            routineNextDay: { failed: 0, sent: 0 },
            routineThirdDay: { failed: 0, sent: 1 },
            urgent: { failed: 0, sent: 1 },
          },
          sentOrder: [
            "notification",
            "notification",
            "activation",
            "notification",
          ],
        });

        expect([sent[0], sent[1], sent[3]]).toStrictEqual([
          "notification:otp@test.local:otp:cross-class",
          "notification:recipient@test.local:notification:cross-urgent",
          "notification:recipient@test.local:notification:cross-routine",
        ]);
      },
      {
        noticeMailer: mailerLayer(sent),
        noticeMailerPolicy: {
          baseDelay: "1 millis",
          retries: 0,
          timeout: "100 millis",
        },
      }
    );
  });

  it("holds an ambiguous provider result for reconciliation and still delivers the next invitation", async () => {
    const sent: string[] = [];

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const now = new Date("2030-01-01T01:00:00.000Z");

      await run(
        inviteStaff({
          actor,
          email: "ambiguous@test.local",
          name: "Ambiguous Adviser",
          role: "adviser",
        })
      );
      await run(
        inviteStaff({
          actor,
          email: "next-invitation@test.local",
          name: "Next Adviser",
          role: "adviser",
        })
      );

      const dispatch = (outcome: "uncertain" | "accepted") =>
        dispatchInvitation({
          now,
          secret: "ambiguous-secret",
          send: (message) =>
            Effect.sync(() => {
              sent.push(message.email);

              return outcome;
            }),
        });

      const ambiguous = await run(dispatch("uncertain"));
      const next = await run(dispatch("accepted"));
      const replay = await run(dispatch("accepted"));

      const jobs = await db.job.findMany({
        orderBy: { id: "asc" },
        where: { subjectType: "activation" },
      });

      expect({
        ambiguous,
        jobs: jobs.map(({ lastError, status }) => ({ lastError, status })),
        next,
        replay,
        sent,
      }).toStrictEqual({
        ambiguous: "uncertain",
        jobs: [
          { lastError: "uncertain", status: "failed" },
          { lastError: null, status: "completed" },
        ],
        next: "accepted",
        replay: "idle",
        sent: ["ambiguous@test.local", "next-invitation@test.local"],
      });
    });
  });
});
