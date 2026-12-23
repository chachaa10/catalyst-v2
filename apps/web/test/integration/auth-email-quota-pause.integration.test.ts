import { NoticeMailer, relayEmailJobs } from "@catalyst-v2/core/notifications";
import { Effect, Layer } from "effect";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

import { closeTestDatabase, withTestDatabase } from "./harness";

const sent = vi.hoisted<string[]>(() => []);

const mailerLayer = Layer.succeed(
  NoticeMailer,
  NoticeMailer.of({
    send: (message) =>
      Effect.sync(() => {
        sent.push(message.subject);
      }),
  })
);

const makeJob = async (
  db: Parameters<Parameters<typeof withTestDatabase>[0]>[0]["db"],
  input: {
    lastError?: string;
    nextAttemptAt?: Date;
    payload: Record<string, string>;
    status?: "pending" | "retry";
    subjectType: string;
  }
) =>
  await db.job.create({
    data: {
      jobType: "email_notification",
      lastError: input.lastError ?? null,
      nextAttemptAt: input.nextAttemptAt ?? null,
      payload: input.payload,
      status: input.status ?? "pending",
      subjectId: 1n,
      subjectType: input.subjectType,
    },
  });

describe("authentication email during a provider quota pause", () => {
  afterAll(closeTestDatabase);

  it("still sends authentication OTP while holding bulk notices", async () => {
    sent.length = 0;
    const now = new Date("2030-06-01T09:00:00.000Z");

    await withTestDatabase(
      async ({ db, run }) => {
        await makeJob(db, {
          lastError: "quota",
          nextAttemptAt: new Date("2030-06-01T10:00:00.000Z"),
          payload: { text: "Paused", to: "paused@test.local" },
          status: "retry",
          subjectType: "notification",
        });

        await makeJob(db, {
          payload: {
            category: "authentication",
            subject: "Your verification code",
            text: "123456",
            to: "student@test.local",
          },
          subjectType: "authentication",
        });

        const bulk = await makeJob(db, {
          payload: {
            subject: "Campus announcement",
            template: "student_announcement",
            text: "Read the announcement.",
            to: "everyone@test.local",
          },
          subjectType: "notification",
        });

        await run(relayEmailJobs({ now }));

        const storedBulk = await db.job.findUniqueOrThrow({
          select: { attempts: true, status: true },
          where: { id: bulk.id },
        });

        expect({
          sent,
          storedBulk,
        }).toStrictEqual({
          sent: ["Your verification code"],
          storedBulk: { attempts: 0, status: "pending" },
        });
      },
      { noticeMailer: mailerLayer }
    );
  });
});
