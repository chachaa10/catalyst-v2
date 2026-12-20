import type { Database } from "@catalyst-v2/db";
import { createAppLayer } from "@core/layers";
import type { AppLayerOptions, ResiliencePolicy } from "@core/layers";
import {
  NoticeMailer,
  notificationUnavailableError,
} from "@core/modules/notifications/notifications.public";
import type { NoticeMailerContract } from "@core/modules/notifications/notifications.public";
import { Effect, Layer, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

const fakeDatabase = Schema.decodeUnknownSync(
  Schema.declare<Database>(
    (value): value is Database => typeof value === "object" && value !== null
  )
)({});

const message = {
  subject: "Subject",
  text: "Body",
  to: "student@test.local",
};

const fastPolicy = (overrides?: Partial<ResiliencePolicy>) =>
  ({
    baseDelay: "1 millis",
    retries: 2,
    timeout: "100 millis",
    ...overrides,
  }) satisfies ResiliencePolicy;

const runSend = (
  contract: NoticeMailerContract,
  policy: ResiliencePolicy,
  options?: Omit<AppLayerOptions, "noticeMailer" | "noticeMailerPolicy">
) => {
  const layer = createAppLayer(fakeDatabase, {
    ...options,
    noticeMailer: Layer.succeed(NoticeMailer, NoticeMailer.of(contract)),
    noticeMailerPolicy: policy,
  });

  return Effect.gen(function* sendNoticeProgram() {
    const mailer = yield* NoticeMailer;

    return yield* mailer.send(message);
  }).pipe(
    Effect.provide(layer),
    Effect.match({
      onFailure: (error) => ({
        detail: error.detail ?? null,
        reason: error.reason,
        tag: error._tag,
        transient: error.transient,
      }),
      onSuccess: () => null,
    })
  );
};

describe("Resilient NoticeMailer decorator", () => {
  it("times out a slow call and interrupts the source", async () => {
    let interrupted = false;

    const result = await Effect.runPromise(
      runSend(
        {
          send: () =>
            Effect.sleep("200 millis").pipe(
              Effect.as(undefined),
              Effect.onInterrupt(() =>
                Effect.sync(() => {
                  interrupted = true;
                })
              )
            ),
        },
        fastPolicy({ retries: 0, timeout: "10 millis" })
      )
    );

    expect({ interrupted, result }).toStrictEqual({
      interrupted: true,
      result: {
        detail: null,
        reason: "mail_delivery_failed",
        tag: "NotificationUnavailableError",
        transient: true,
      },
    });
  });

  it("retries transient failures and succeeds on a later attempt", async () => {
    let attempts = 0;

    const result = await Effect.runPromise(
      runSend(
        {
          send: () =>
            Effect.suspend(() => {
              attempts += 1;

              return attempts < 3
                ? Effect.fail(
                    notificationUnavailableError({
                      detail: "same detail",
                      reason: "mail_delivery_failed",
                      transient: true,
                    })
                  )
                : Effect.void;
            }),
        },
        fastPolicy()
      )
    );

    expect({ attempts, result }).toStrictEqual({ attempts: 3, result: null });
  });

  it("does not retry a permanent failure with the same detail text", async () => {
    let attempts = 0;

    const result = await Effect.runPromise(
      runSend(
        {
          send: () =>
            Effect.suspend(() => {
              attempts += 1;

              return Effect.fail(
                notificationUnavailableError({
                  detail: "same detail",
                  reason: "mail_delivery_failed",
                  transient: false,
                })
              );
            }),
        },
        fastPolicy()
      )
    );

    expect({ attempts, result }).toStrictEqual({
      attempts: 1,
      result: {
        detail: "same detail",
        reason: "mail_delivery_failed",
        tag: "NotificationUnavailableError",
        transient: false,
      },
    });
  });

  it("returns the last error after retries are exhausted", async () => {
    let attempts = 0;

    const result = await Effect.runPromise(
      runSend(
        {
          send: () =>
            Effect.suspend(() => {
              attempts += 1;

              return Effect.fail(
                notificationUnavailableError({
                  detail: "still failing",
                  reason: "mail_delivery_failed",
                  transient: true,
                })
              );
            }),
        },
        fastPolicy()
      )
    );

    expect({ attempts, result }).toStrictEqual({
      attempts: 3,
      result: {
        detail: "still failing",
        reason: "mail_delivery_failed",
        tag: "NotificationUnavailableError",
        transient: true,
      },
    });
  });
});
