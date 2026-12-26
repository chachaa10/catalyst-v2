import type { Actor } from "@catalyst-v2/core/identity";
import {
  NoticeMailer,
  listStudentNotices,
} from "@catalyst-v2/core/notifications";
import {
  createAccountCorrection,
  listAssignedCorrections,
  reviewAccountCorrection,
  verifyCorrectionEmail,
} from "@catalyst-v2/core/requests";
import type { Database } from "@catalyst-v2/db";
import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { Effect, Layer } from "effect";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

const mailFailure = vi.hoisted<{ cause: Error | undefined }>(() => ({
  cause: undefined,
}));

const specs = vi.hoisted(() => ({
  env: "@/env.server",
  mail: "#lib/mail.server.ts",
}));

vi.mock(import(specs.env), () => ({
  ENV: { BETTER_AUTH_URL: "https://catalyst.example.test" },
}));

vi.mock(import(specs.mail), async (importOriginal) => {
  const actual = await importOriginal<typeof import("#lib/mail.server.js")>();

  return {
    ...actual,
    sendMail: async () => {
      await Promise.resolve();

      if (mailFailure.cause !== undefined) {
        throw mailFailure.cause;
      }

      return "accepted";
    },
  };
});

const { MailError } = await import("#lib/mail.server.ts");

const { GmailNoticeMailer } =
  await import("#lib/server/notice-mailer.server.ts");

const sendWithFailure = async (
  code: string,
  message: string,
  responseCode?: number
) => {
  mailFailure.cause = new MailError({
    code,
    message,
    responseCode,
    response:
      responseCode === undefined ? undefined : `${responseCode} ${message}`,
    retryable: true,
  });

  return await Effect.runPromise(
    Effect.gen(function* sendNotice() {
      const mailer = yield* NoticeMailer;

      return yield* Effect.flip(
        mailer.send({
          subject: "Account correction approved",
          text: "The approved values are now on your account.",
          to: "student-4@test.local",
        })
      );
    }).pipe(Effect.provide(GmailNoticeMailer))
  );
};

interface SentMail {
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

const recordingMailer = (sent: SentMail[]) =>
  Layer.succeed(
    NoticeMailer,
    NoticeMailer.of({
      send: (message) =>
        Effect.sync(() => {
          sent.push({
            subject: message.subject,
            text: message.text,
            to: message.to,
          });
        }),
    })
  );

const tokenFrom = (messages: readonly SentMail[]) => {
  for (const message of messages) {
    const match = /\/verify-email\?token=(?<token>[A-Za-z0-9_-]{43})/u.exec(
      message.text
    );

    const token = match?.groups?.["token"];

    if (token !== undefined) {
      return token;
    }
  }

  return "";
};

const seedStudent = async (db: Database) => {
  const { actor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const student = await db.user.create({
    data: {
      email: "student-4@test.local",
      givenName: "Dana",
      institutionId: institution,
      name: "Dana Student",
      role: "student",
      slug: "student-4",
      status: "active",
      surname: "Student",
    },
  });

  await db.studentProfile.create({
    data: { studentId: "20260004", userId: student.id },
  });

  return {
    actor,
    institution,
    institutionId,
    student,
    studentActor: {
      assignmentId: student.slug,
      role: "student",
      scopeId: institutionId,
      scopeType: "institution",
      userId: String(student.id),
    } satisfies Actor,
  };
};

const auditActionsFor = async (db: Database) => {
  const rows = await db.auditLog.findMany({
    orderBy: { id: "asc" },
    where: { action: { startsWith: "account_correction_request." } },
  });

  return rows.map((row) => row.action);
};

describe("account correction email ownership", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("keeps the old address until one-time proof, then notifies the new address", async () => {
    const sent: SentMail[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedStudent(db);
        const newEmail = "new-owner@test.local";

        const created = await run(
          createAccountCorrection({
            actor: base.studentActor,
            draft: {
              email: newEmail,
              givenName: "Dana",
              reason: "School record updated my email address",
              studentId: "20260004",
              surname: "Student",
            },
          })
        );

        const blocked = await run(
          reviewAccountCorrection({
            actor: base.actor,
            baseUrl: "https://catalyst.example.test",
            decision: "approved",
            reason: "School record confirms the new email address",
            slug: created.slug,
          })
        );

        const request = await db.accountCorrectionRequest.findUniqueOrThrow({
          where: { slug: created.slug },
        });

        const beforeProof = await db.user.findUniqueOrThrow({
          where: { id: base.student.id },
        });

        const token = tokenFrom(sent);

        const expired = await run(
          verifyCorrectionEmail({
            now: new Date(Date.now() + 2 * 86_400_000),
            token,
          })
        );

        const verified = await run(verifyCorrectionEmail({ token }));
        const repeated = await run(verifyCorrectionEmail({ token }));

        const proved = await db.accountCorrectionRequest.findUniqueOrThrow({
          where: { slug: created.slug },
        });

        const beforeApproval = await db.user.findUniqueOrThrow({
          where: { id: base.student.id },
        });

        await run(
          reviewAccountCorrection({
            actor: base.actor,
            decision: "approved",
            reason: "Ownership proved and school record updated",
            slug: created.slug,
          })
        );

        const afterApproval = await db.user.findUniqueOrThrow({
          where: { id: base.student.id },
        });

        const notices = await run(
          listStudentNotices({
            actor: base.studentActor,
            category: null,
            from: null,
            search: null,
            to: null,
            view: null,
          })
        );

        const auditActions = await auditActionsFor(db);

        expect({
          afterApproval: {
            email: afterApproval.email,
            emailVerified: afterApproval.emailVerified,
          },
          audit: {
            approved: auditActions.includes(
              "account_correction_request.approved"
            ),
            requested: auditActions.includes(
              "account_correction_request.email_verification_requested"
            ),
            verified: auditActions.includes(
              "account_correction_request.email_verified"
            ),
          },
          beforeApproval: {
            email: beforeApproval.email,
            verifiedAt: proved.newEmailVerifiedAt !== null,
          },
          beforeProof: beforeProof.email,
          blocked,
          createdStatus: request.status,
          expired,
          noticeTitles: notices.items.map((item) => item.title),
          repeated,
          sent: {
            approvalToNewAddress: sent.some(
              (message) =>
                message.to === newEmail && message.subject.includes("approved")
            ),
            neverToOldAddress: sent.every(
              (message) => message.to !== "student-4@test.local"
            ),
            verificationToNewAddress: sent.some(
              (message) => message.to === newEmail && token.length > 0
            ),
          },
          verified,
        }).toStrictEqual({
          afterApproval: {
            email: newEmail,
            emailVerified: true,
          },
          audit: {
            approved: true,
            requested: true,
            verified: true,
          },
          beforeApproval: {
            email: "student-4@test.local",
            verifiedAt: true,
          },
          beforeProof: "student-4@test.local",
          blocked: "verification_required",
          createdStatus: "pending",
          expired: false,
          noticeTitles: ["Account correction approved"],
          repeated: false,
          sent: {
            approvalToNewAddress: true,
            neverToOldAddress: true,
            verificationToNewAddress: true,
          },
          verified: true,
        });
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("records clarification, rejection and decisions for history and notices", async () => {
    const sent: SentMail[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedStudent(db);
        const newEmail = "clarified@test.local";

        const created = await run(
          createAccountCorrection({
            actor: base.studentActor,
            draft: {
              email: newEmail,
              givenName: "Dana",
              reason: "Submitting the corrected school email",
              studentId: "20260004",
              surname: "Student",
            },
          })
        );

        const clarified = await run(
          reviewAccountCorrection({
            actor: base.actor,
            decision: "under_review",
            reason: "Attach proof that the school issued this email",
            slug: created.slug,
          })
        );

        const clarificationNotices = await run(
          listStudentNotices({
            actor: base.studentActor,
            category: null,
            from: null,
            search: null,
            to: null,
            view: null,
          })
        );

        const clarificationMailCount = sent.length;

        const corrected = await run(
          reviewAccountCorrection({
            actor: base.actor,
            baseUrl: "https://catalyst.example.test",
            decision: "approved",
            reason: "School issued the corrected email address",
            slug: created.slug,
          })
        );

        const token = tokenFrom(sent);
        const verified = await run(verifyCorrectionEmail({ token }));

        const approved = await run(
          reviewAccountCorrection({
            actor: base.actor,
            decision: "approved",
            reason: "Ownership proved after clarification",
            slug: created.slug,
          })
        );

        const rejectedCreated = await run(
          createAccountCorrection({
            actor: base.studentActor,
            draft: {
              email: "rejected@test.local",
              givenName: "Dana",
              reason: "Trying an email the school did not issue",
              studentId: "20260004",
              surname: "Student",
            },
          })
        );

        const rejected = await run(
          reviewAccountCorrection({
            actor: base.actor,
            decision: "rejected",
            reason: "School records do not confirm this change",
            slug: rejectedCreated.slug,
          })
        );

        const finalUser = await db.user.findUniqueOrThrow({
          where: { id: base.student.id },
        });

        const finalRequest =
          await db.accountCorrectionRequest.findUniqueOrThrow({
            where: { slug: created.slug },
          });

        const rejectedRequest =
          await db.accountCorrectionRequest.findUniqueOrThrow({
            where: { slug: rejectedCreated.slug },
          });

        const auditActions = await auditActionsFor(db);

        expect({
          approved,
          audit: {
            approved: auditActions.filter(
              (action) => action === "account_correction_request.approved"
            ).length,
            clarified: auditActions.includes(
              "account_correction_request.under_review"
            ),
            rejected: auditActions.includes(
              "account_correction_request.rejected"
            ),
            verified: auditActions.includes(
              "account_correction_request.email_verified"
            ),
          },
          clarificationNotices: clarificationNotices.items.map(
            (item) => item.title
          ),
          clarificationMails: clarificationMailCount,
          clarified,
          corrected,
          email: finalUser.email,
          finalReason: finalRequest.reviewReason,
          finalStatus: finalRequest.status,
          rejected,
          rejectedReason: rejectedRequest.reviewReason,
          rejectedStatus: rejectedRequest.status,
          verified,
        }).toStrictEqual({
          approved: "approved",
          audit: {
            approved: 1,
            clarified: true,
            rejected: true,
            verified: true,
          },
          clarificationNotices: ["Account correction needs clarification"],
          clarificationMails: 1,
          clarified: "under_review",
          corrected: "verification_required",
          email: newEmail,
          finalReason: "Ownership proved after clarification",
          finalStatus: "approved",
          rejected: "rejected",
          rejectedReason: "School records do not confirm this change",
          rejectedStatus: "rejected",
          verified: true,
        });
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("routes corrections only to the assigned Admin or Auditor reviewer", async () => {
    const sent: SentMail[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const { actor: adminActor, institutionId } = await seedAdmin(db);
        const institution = BigInt(institutionId);

        const auditor = await db.user.create({
          data: {
            email: "auditor-route@test.local",
            givenName: "Avery",
            institutionId: institution,
            name: "Avery Auditor",
            role: "auditor",
            slug: "auditor-route",
            status: "active",
            surname: "Auditor",
          },
        });

        const representative = await db.user.create({
          data: {
            email: "rep-old@test.local",
            givenName: "Riley",
            institutionId: institution,
            name: "Riley Representative",
            role: "company_representative",
            slug: "rep-route",
            status: "active",
            surname: "Representative",
          },
        });

        const auditorActor = {
          assignmentId: auditor.slug,
          role: "auditor",
          scopeId: institutionId,
          scopeType: "institution",
          userId: String(auditor.id),
        } satisfies Actor;

        await db.accountCorrectionRequest.create({
          data: {
            previousValues: { email: "rep-old@test.local" },
            proposedChanges: { email: "rep-new@test.local" },
            reason: "Company changed contact email",
            recordVersion: 1,
            requesterId: representative.id,
            reviewerId: auditor.id,
            slug: "correction-rep-email",
            status: "pending",
            targetUserId: representative.id,
          },
        });

        const auditorQueue = await run(
          listAssignedCorrections({ actor: auditorActor })
        );

        const adminQueue = await run(
          listAssignedCorrections({ actor: adminActor })
        );

        const adminDenied = await run(
          reviewAccountCorrection({
            actor: adminActor,
            decision: "approved",
            reason: "Admin should not review an Auditor assignment",
            slug: "correction-rep-email",
          }).pipe(
            Effect.match({
              onFailure: (error) => error._tag,
              onSuccess: (value) => value,
            })
          )
        );

        const blocked = await run(
          reviewAccountCorrection({
            actor: auditorActor,
            baseUrl: "https://catalyst.example.test",
            decision: "approved",
            reason: "Company record confirms the new contact email",
            slug: "correction-rep-email",
          })
        );

        const token = tokenFrom(sent);
        const verified = await run(verifyCorrectionEmail({ token }));

        const approved = await run(
          reviewAccountCorrection({
            actor: auditorActor,
            decision: "approved",
            reason: "Ownership proved for the company contact email",
            slug: "correction-rep-email",
          })
        );

        const updated = await db.user.findUniqueOrThrow({
          where: { id: representative.id },
        });

        const notices = await db.notification.findMany({
          where: { recipientId: representative.id },
        });

        expect({
          adminDenied,
          adminQueue: adminQueue.map((item) => item.slug),
          approved,
          auditorQueue: auditorQueue.map((item) => item.slug),
          blocked,
          email: updated.email,
          notices: notices.map((notice) => notice.title),
          verified,
        }).toStrictEqual({
          adminDenied: "RequestConflictError",
          adminQueue: [],
          approved: "approved",
          auditorQueue: ["correction-rep-email"],
          blocked: "verification_required",
          email: "rep-new@test.local",
          notices: ["Account correction approved"],
          verified: true,
        });
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });
});

describe("correction notice delivery classification", () => {
  it("holds ambiguous deliveries for reconciliation and retries only transient failures", async () => {
    const uncertain = await sendWithFailure(
      "ETIMEDOUT",
      "Connection timed out"
    );

    const transient = await sendWithFailure(
      "EAI_AGAIN",
      "Temporary DNS failure"
    );

    const quota = await sendWithFailure(
      "EENVELOPE",
      "Daily sending quota exceeded",
      452
    );

    mailFailure.cause = undefined;

    expect({
      quota: { reason: quota.reason, transient: quota.transient },
      transient: { reason: transient.reason, transient: transient.transient },
      uncertain: { reason: uncertain.reason, transient: uncertain.transient },
    }).toStrictEqual({
      quota: { reason: "mail_quota_exceeded", transient: false },
      transient: { reason: "mail_delivery_failed", transient: true },
      uncertain: { reason: "mail_delivery_failed", transient: false },
    });
  });
});
