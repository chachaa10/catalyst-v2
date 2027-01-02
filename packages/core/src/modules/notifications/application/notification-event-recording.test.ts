import type { AuditInput, AuditRow } from "@core/modules/audit/audit.public";
import {
  AuditDatabaseError,
  AuditRepository,
  auditDatabaseError,
} from "@core/modules/audit/audit.public";
import { NotificationDatabaseError } from "@core/modules/notifications/application/notification-errors";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { recordNotificationAudits } from "./notification-event-recording";

const firstEvent: AuditInput = {
  action: "inbox.thread.start",
  actorId: "7",
  actorRole: "student",
  metadata: {
    audienceId: "3",
    subjectSlug: "notice-1",
    subjectType: "announcement",
  },
  outcome: "done",
  targetId: "inbox-1",
  targetType: "communication_thread",
};

const secondEvent: AuditInput = {
  action: "inbox.message.send",
  actorId: "7",
  actorRole: "student",
  metadata: { attachmentCount: 0 },
  outcome: "done",
  targetId: "msg-1",
  targetType: "thread_message",
};

const events = [firstEvent, secondEvent];

const auditRow = (input: AuditInput) =>
  ({
    action: input.action,
    actorId: input.actorId,
    actorName: null,
    actorRole: input.actorRole,
    archivedAt: null,
    createdAt: new Date("2026-06-01T00:00:00.000Z"),
    id: "audit-1",
    metadata: input.metadata ?? null,
    outcome: input.outcome,
    reason: input.reason ?? null,
    requestId: input.requestId ?? null,
    targetId: input.targetId ?? null,
    targetType: input.targetType,
  }) satisfies AuditRow;

const repositoryWith = (
  append: (input: AuditInput) => Effect.Effect<AuditRow, AuditDatabaseError>
) =>
  AuditRepository.of({
    append,
    appendMany: (inputs) => Effect.forEach(inputs, append, { concurrency: 1 }),
    archiveBefore: () => Effect.succeed(0),
    forTarget: () => Effect.succeed([]),
    list: () => Effect.succeed({ rows: [], total: 0 }),
  });

describe("notification audit recording", () => {
  it("replays audit descriptors in order through the audit facade", async () => {
    const appended: AuditInput[] = [];

    await Effect.runPromise(
      recordNotificationAudits(events, "send_question").pipe(
        Effect.provideService(
          AuditRepository,
          repositoryWith((input) =>
            Effect.sync(() => {
              appended.push(input);

              return auditRow(input);
            })
          )
        )
      )
    );

    expect(appended).toStrictEqual(events);
  });

  it("maps an audit failure to a notification database error", async () => {
    const failure = await Effect.runPromise(
      recordNotificationAudits(events, "send_message").pipe(
        Effect.provideService(
          AuditRepository,
          repositoryWith(() =>
            Effect.fail(auditDatabaseError("append_audit_row"))
          )
        ),
        Effect.match({
          onFailure: (error) => error,
          onSuccess: () => null,
        })
      )
    );

    expect(failure).toBeInstanceOf(NotificationDatabaseError);

    if (!(failure instanceof NotificationDatabaseError)) {
      return;
    }

    expect({
      reason: failure.reason,
      transient: failure.transient,
      wrapped: failure.cause instanceof AuditDatabaseError,
    }).toStrictEqual({
      reason: "send_message",
      transient: true,
      wrapped: true,
    });
  });

  it("does not write when the port returns no descriptors", async () => {
    let calls = 0;

    await Effect.runPromise(
      recordNotificationAudits([], "resend_notice").pipe(
        Effect.provideService(
          AuditRepository,
          repositoryWith(() =>
            Effect.sync(() => {
              calls += 1;

              return auditRow(firstEvent);
            })
          )
        )
      )
    );

    expect(calls).toBe(0);
  });
});
