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

  it("gives the first accepted invitation a full window after repeated quota refusals", async () => {
    const sent: { token: string; expiresAt: Date; idempotencyKey: string }[] =
      [];

    const start = new Date("2030-01-01T01:00:00.000Z");
    const retryAt = new Date(start.getTime() + 86_400_000);
    const resumedAt = new Date(start.getTime() + 4 * 86_400_000);
    const expectedExpiry = new Date(resumedAt.getTime() + 3 * 86_400_000);
    const email = "quota-first-delivery@test.local";

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      await run(
        inviteStaff({ actor, email, name: "Quota Adviser", role: "adviser" })
      );

      const dispatch = async (now: Date, outcome: "accepted" | "quota") =>
        await run(
          dispatchInvitation({
            now,
            secret: "quota-first-delivery-secret",
            send: (message) =>
              Effect.sync(() => {
                sent.push(message);

                return outcome;
              }),
          })
        );

      await expect(dispatch(start, "quota")).resolves.toBe("quota");
      await expect(
        dispatch(new Date(start.getTime() + 1000), "accepted")
      ).resolves.toBe("idle");
      expect([
        await dispatch(retryAt, "quota"),
        await dispatch(resumedAt, "accepted"),
        await dispatch(resumedAt, "accepted"),
      ]).toStrictEqual(["quota", "accepted", "idle"]);

      const jobs = await db.job.findMany({
        where: { subjectType: "activation" },
      });

      const user = await db.user.findUniqueOrThrow({ where: { email } });

      expect({
        jobStates: jobs.map(({ attempts, status }) => ({ attempts, status })),
        storedExpiry: user.invitationTokenExpiresAt,
        acceptedExpiry: sent[2]?.expiresAt,
        sends: sent.length,
        tokens: new Set(sent.map(({ token }) => token)).size,
        keys: new Set(sent.map(({ idempotencyKey }) => idempotencyKey)).size,
      }).toStrictEqual({
        jobStates: [{ attempts: 3, status: "completed" }],
        storedExpiry: expectedExpiry,
        acceptedExpiry: expectedExpiry,
        sends: 3,
        tokens: 1,
        keys: 1,
      });
    });
  });

  it("reissues an expired prepared link even while its activation job is still waiting in retry", async () => {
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

      const dispatch = (at: Date, outcome: "accepted" | "transient") =>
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

      await expect(run(dispatch(start, "transient"))).resolves.toBe(
        "transient"
      );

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

  it("preserves the prepared link across a worker restart and a later quota refusal", async () => {
    const sent: {
      email: string;
      expiresAt: Date;
      idempotencyKey: string;
      token: string;
    }[] = [];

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

              sent.push(message);

              return Effect.succeed(calls === 2 ? "quota" : "accepted");
            }),
        });

      const crashed = await run(dispatch(start).pipe(Effect.exit));

      const blocked = await run(dispatch(new Date(start.getTime() + 1000)));

      const quota = await run(
        dispatch(new Date(start.getTime() + leaseMs + 1000))
      );

      const resumed = await run(
        dispatch(new Date(start.getTime() + leaseMs + 3_601_000))
      );

      const replay = await run(
        dispatch(new Date(start.getTime() + leaseMs + 86_400_000))
      );

      expect({
        blocked,
        crashed: crashed._tag,
        quota,
        replay,
        resumed,
        sent: sent.map(({ email, expiresAt, idempotencyKey }) => ({
          email,
          expiresAt,
          idempotencyKey,
        })),
      }).toStrictEqual({
        blocked: "idle",
        crashed: "Failure",
        quota: "quota",
        replay: "idle",
        resumed: "accepted",
        sent: [
          {
            email: "restart-key@test.local",
            expiresAt: new Date(start.getTime() + 3 * 86_400_000),
            idempotencyKey: `activation-${String(job.id)}`,
          },
          {
            email: "restart-key@test.local",
            expiresAt: new Date(start.getTime() + 3 * 86_400_000),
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

  it("ignores a stale quota outcome after another worker accepts the same link", async () => {
    const email = "stale-quota@test.local";
    const start = new Date("2030-01-01T01:00:00.000Z");
    const reclaimedAt = new Date(start.getTime() + leaseMs + 1000);
    const expiresAt = new Date(start.getTime() + 3 * 86_400_000);

    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);
      const secret = "stale-quota-secret";
      await run(
        inviteStaff({ actor, email, name: "Stale Quota", role: "adviser" })
      );

      const stale = await run(
        dispatchInvitation({
          now: start,
          secret,
          send: (first) =>
            Effect.promise(async () => {
              const reclaimed = await run(
                dispatchInvitation({
                  now: reclaimedAt,
                  secret,
                  send: (second) => {
                    expect(second).toStrictEqual(first);

                    return Effect.succeed("accepted");
                  },
                })
              );

              expect(reclaimed).toBe("accepted");

              return "quota" as const;
            }),
        })
      );

      const user = await db.user.findUniqueOrThrow({ where: { email } });

      const job = await db.job.findFirstOrThrow({
        where: { subjectType: "activation" },
      });

      expect(stale).toBe("quota");
      expect(user.invitationTokenExpiresAt).toStrictEqual(expiresAt);
      expect(job).toMatchObject({
        attempts: 2,
        lastError: null,
        status: "completed",
      });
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
