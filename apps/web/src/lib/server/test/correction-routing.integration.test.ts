import type { Actor } from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import {
  NoticeMailer,
  listStudentNotices,
} from "@catalyst-v2/core/notifications";
import {
  createAccountCorrection,
  listAssignedCorrections,
  listOwnRequests,
  readRequestDetail,
  reviewAccountCorrection,
  verifyCorrectionEmail,
  withdrawRequest,
} from "@catalyst-v2/core/requests";
import type { Database } from "@catalyst-v2/db";
import {
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { Effect, Layer, Option, Schema } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

interface ServerHarness {
  run:
    | (<A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>)
    | undefined;
}

const harness = vi.hoisted<ServerHarness>(() => ({ run: undefined }));

const specs = vi.hoisted(() => ({
  effectResult: "#lib/server/effect-result.server.ts",
  env: "@/env.server",
}));

vi.mock(import(specs.env), () => ({
  ENV: { BETTER_AUTH_URL: "https://catalyst.example.test" },
}));

vi.mock(import(specs.effectResult), () => ({
  runServerEffect: async <A, E>(effect: Effect.Effect<A, E, AppServices>) => {
    const { run } = harness;

    if (run === undefined) {
      throw new Error("Server effect harness is not configured");
    }

    const [outcome] = await Promise.allSettled([run(effect)]);

    if (outcome.status === "fulfilled") {
      return { ok: true as const, value: outcome.value };
    }

    const error: unknown = outcome.reason;

    return { error, ok: false as const };
  },
}));

const { loadCorrections, submitCorrection } =
  await import("@/lib/server/correction-review.server.ts");

const origin = "https://catalyst.example.test";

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

const tokensFrom = (messages: readonly SentMail[]) =>
  messages.flatMap((message) => {
    const matches = [
      ...message.text.matchAll(/token=(?<token>[A-Za-z0-9_-]{43})/gu),
    ];

    return matches.flatMap((match) =>
      match.groups?.["token"] === undefined ? [] : [match.groups["token"]]
    );
  });

const actorFor = (
  user: {
    readonly id: bigint;
    readonly role: Actor["role"];
    readonly slug: string;
  },
  institutionId: string
) =>
  ({
    assignmentId: user.slug,
    role: user.role,
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(user.id),
  }) satisfies Actor;

const createRoleUser = async (
  db: Database,
  input: {
    email: string;
    givenName: string;
    institutionId: bigint;
    role: "adviser" | "auditor" | "company_representative";
    slug: string;
    surname: string;
  }
) =>
  await db.orm.public.User.create({
    email: input.email,
    givenName: input.givenName,
    institutionId: input.institutionId,
    name: `${input.givenName} ${input.surname}`,
    role: input.role,
    slug: input.slug,
    status: "active",
    surname: input.surname,
  });

describe("account correction routing across roles", () => {
  it("keeps staff corrections available to the new Admin after handover and refuses unrelated reviewers", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedAdmin(db);
      const institution = BigInt(base.institutionId);

      const adviser = await createRoleUser(db, {
        email: "adviser-route@test.local",
        givenName: "Avery",
        institutionId: institution,
        role: "adviser",
        slug: "adviser-route",
        surname: "Old",
      });

      await db.orm.public.StaffProfile.create({
        employeeId: "EMP-001",
        slug: "staff-adviser-route",
        userId: adviser.id,
      });

      const auditor = await createRoleUser(db, {
        email: "auditor-route-scope@test.local",
        givenName: "Alex",
        institutionId: institution,
        role: "auditor",
        slug: "auditor-route-scope",
        surname: "Auditor",
      });

      const adviserActor = actorFor(adviser, base.institutionId);
      const auditorActor = actorFor(auditor, base.institutionId);

      const created = await run(
        createAccountCorrection({
          actor: adviserActor,
          draft: {
            email: "adviser-route@test.local",
            employeeId: "EMP-002",
            reason: "HR updated my surname and employee ID",
            surname: "Corrected",
          },
        })
      );

      const originalQueue = await run(
        listAssignedCorrections({ actor: base.actor })
      );

      const oldAdmin = await db.orm.public.User.where({
        id: BigInt(base.actor.userId),
      }).firstOrThrow();

      await db.orm.public.User.where({ id: oldAdmin.id }).updateFirst({
        banReason: "Admin handover",
        banned: true,
        status: "deactivated",
      });

      const successor = await db.orm.public.User.create({
        email: "successor-admin@test.local",
        givenName: "Sam",
        institutionId: institution,
        name: "Sam Admin",
        role: "admin",
        slug: "successor-admin",
        status: "active",
        surname: "Admin",
      });

      const successorActor = actorFor(successor, base.institutionId);

      const oldAdminQueue = await run(
        listAssignedCorrections({ actor: base.actor })
      );

      const auditorQueue = await run(
        listAssignedCorrections({ actor: auditorActor })
      );

      const auditorDenied = await run(
        outcomeOf(
          reviewAccountCorrection({
            actor: auditorActor,
            decision: "approved",
            reason: "Auditor should not review an Adviser correction",
            slug: created.slug,
          })
        )
      );

      const oldAdminDenied = await run(
        outcomeOf(
          reviewAccountCorrection({
            actor: base.actor,
            decision: "approved",
            reason: "The previous Admin handed over the account",
            slug: created.slug,
          })
        )
      );

      const successorQueue = await run(
        listAssignedCorrections({ actor: successorActor })
      );

      const approved = await run(
        reviewAccountCorrection({
          actor: successorActor,
          decision: "approved",
          reason: "HR record confirms the surname and employee ID",
          slug: created.slug,
        })
      );

      const updatedUser = await db.orm.public.User.where({
        id: adviser.id,
      }).firstOrThrow();

      const staffProfile = await db.orm.public.StaffProfile.where({
        userId: adviser.id,
      }).firstOrThrow();

      const request = await db.orm.public.AccountCorrectionRequest.where({
        slug: created.slug,
      }).firstOrThrow();

      const notice = await db.orm.public.Notification.where({
        recipientId: adviser.id,
      }).firstOrThrow();

      expect({
        approved,
        auditorDenied: auditorDenied.code,
        auditorQueue: auditorQueue.map((item) => item.slug),
        notice: notice.title,
        oldAdminDenied: oldAdminDenied.code,
        oldAdminQueue: oldAdminQueue.map((item) => item.slug),
        originalQueue: originalQueue.map((item) => item.slug),
        requestReviewer: request.reviewerId,
        staffEmployeeId: staffProfile.employeeId,
        successorId: successor.id,
        successorQueue: successorQueue.map((item) => item.slug),
        surname: updatedUser.surname,
      }).toStrictEqual({
        approved: "approved",
        auditorDenied: "CONFLICT",
        auditorQueue: [],
        notice: "Account correction approved",
        oldAdminDenied: "CONFLICT",
        oldAdminQueue: [],
        originalQueue: [created.slug],
        requestReviewer: successor.id,
        staffEmployeeId: "EMP-002",
        successorId: successor.id,
        successorQueue: [created.slug],
        surname: "Corrected",
      });
    });
  });

  it("routes representative corrections to the assigned Auditor, follows reassignment and verifies the new email", async () => {
    const sent: SentMail[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedAdmin(db);
        const institution = BigInt(base.institutionId);

        const firstAuditor = await createRoleUser(db, {
          email: "auditor-one@test.local",
          givenName: "Ari",
          institutionId: institution,
          role: "auditor",
          slug: "auditor-one",
          surname: "One",
        });

        const secondAuditor = await createRoleUser(db, {
          email: "auditor-two@test.local",
          givenName: "Bea",
          institutionId: institution,
          role: "auditor",
          slug: "auditor-two",
          surname: "Two",
        });

        const representative = await createRoleUser(db, {
          email: "rep-old@test.local",
          givenName: "Riley",
          institutionId: institution,
          role: "company_representative",
          slug: "rep-route-check",
          surname: "Representative",
        });

        const company = await db.orm.public.Company.create({
          address: "1 Main Street",
          assignedManagerId: firstAuditor.id,
          contactEmail: "company@test.local",
          contactPhone: "+639171234567",
          industry: "Technology",
          institutionId: institution,
          registeredName: "Route Company",
          slug: "route-company",
          source: "employer_registered",
        });

        await db.orm.public.CompanyRepresentative.create({
          companyId: company.id,
          email: representative.email,
          fullName: representative.name,
          isAuthorizedRepresentative: true,
          slug: "route-company-rep",
          userId: representative.id,
        });

        await db.orm.public.Session.create({
          expiresAt: new Date(Date.now() + 86_400_000),
          token: "rep-session-token",
          userId: representative.id,
        });

        const representativeActor = actorFor(
          representative,
          base.institutionId
        );

        const firstAuditorActor = actorFor(firstAuditor, base.institutionId);
        const secondAuditorActor = actorFor(secondAuditor, base.institutionId);

        const created = await run(
          createAccountCorrection({
            actor: representativeActor,
            draft: {
              email: "rep-new@test.local",
              reason: "Company changed my account email address",
            },
          })
        );

        const stored = await db.orm.public.AccountCorrectionRequest.where({
          slug: created.slug,
        }).firstOrThrow();

        const firstQueue = await run(
          listAssignedCorrections({ actor: firstAuditorActor })
        );

        const secondQueueBefore = await run(
          listAssignedCorrections({ actor: secondAuditorActor })
        );

        const adminQueue = await run(
          listAssignedCorrections({ actor: base.actor })
        );

        const adminDenied = await run(
          outcomeOf(
            reviewAccountCorrection({
              actor: base.actor,
              decision: "approved",
              reason: "Admin should not review a representative correction",
              slug: created.slug,
            })
          )
        );

        await db.orm.public.User.where({ id: firstAuditor.id }).updateFirst({
          status: "deactivated",
        });

        await db.orm.public.Company.where({ id: company.id }).updateFirst({
          assignedManagerId: secondAuditor.id,
        });

        const firstQueueAfter = await run(
          listAssignedCorrections({ actor: firstAuditorActor })
        );

        const secondQueueAfter = await run(
          listAssignedCorrections({ actor: secondAuditorActor })
        );

        const firstDenied = await run(
          outcomeOf(
            reviewAccountCorrection({
              actor: firstAuditorActor,
              decision: "approved",
              reason: "The first Auditor is no longer assigned",
              slug: created.slug,
            })
          )
        );

        const clarified = await run(
          reviewAccountCorrection({
            actor: secondAuditorActor,
            decision: "under_review",
            reason: "Confirm the representative email with the company",
            slug: created.slug,
          })
        );

        const oldAddressMail = sent.filter(
          (message) =>
            message.to === "rep-old@test.local" &&
            message.subject === "Account correction needs clarification"
        );

        const blocked = await run(
          reviewAccountCorrection({
            actor: secondAuditorActor,
            baseUrl: "https://catalyst.example.test",
            decision: "approved",
            reason: "Company confirmed the representative email address",
            slug: created.slug,
          })
        );

        const newAddressVerificationMail = sent.filter(
          (message) => message.to === "rep-new@test.local"
        );

        const token = tokensFrom(newAddressVerificationMail)[0] ?? "";

        const beforeProof = await db.orm.public.User.where({
          id: representative.id,
        }).firstOrThrow();

        const verified = await run(verifyCorrectionEmail({ token }));

        const approved = await run(
          reviewAccountCorrection({
            actor: secondAuditorActor,
            decision: "approved",
            reason: "Ownership proved for the representative email",
            slug: created.slug,
          })
        );

        const updated = await db.orm.public.User.where({
          id: representative.id,
        }).firstOrThrow();

        const sessions = await db.orm.public.Session.where({
          userId: representative.id,
        }).all();

        const request = await db.orm.public.AccountCorrectionRequest.where({
          slug: created.slug,
        }).firstOrThrow();

        const approvedMailToNew = sent.filter(
          (message) =>
            message.to === "rep-new@test.local" &&
            message.subject === "Account correction approved"
        );

        const approvedMailToOld = sent.filter(
          (message) =>
            message.to === "rep-old@test.local" &&
            message.subject === "Account correction approved"
        );

        expect({
          adminDenied: adminDenied.code,
          adminQueue: adminQueue.map((item) => item.slug),
          approved,
          approvedMailToNew: approvedMailToNew.length,
          approvedMailToOld: approvedMailToOld.length,
          beforeProofEmail: beforeProof.email,
          blocked,
          clarified,
          email: updated.email,
          emailVerified: updated.emailVerified,
          firstDenied: firstDenied.code,
          firstQueue: firstQueue.map((item) => item.slug),
          firstQueueAfter: firstQueueAfter.map((item) => item.slug),
          oldAddressClarificationMail: oldAddressMail.length,
          requestReviewer: request.reviewerId,
          secondAuditorId: secondAuditor.id,
          secondQueueAfter: secondQueueAfter.map((item) => item.slug),
          secondQueueBefore: secondQueueBefore.map((item) => item.slug),
          sessions: sessions.length,
          storedReviewer: stored.reviewerId === firstAuditor.id,
          tokenPresent: token.length > 0,
          verified,
        }).toStrictEqual({
          adminDenied: "CONFLICT",
          adminQueue: [],
          approved: "approved",
          approvedMailToNew: 1,
          approvedMailToOld: 0,
          beforeProofEmail: "rep-old@test.local",
          blocked: "verification_required",
          clarified: "under_review",
          email: "rep-new@test.local",
          emailVerified: true,
          firstDenied: "CONFLICT",
          firstQueue: [created.slug],
          firstQueueAfter: [],
          oldAddressClarificationMail: 1,
          requestReviewer: secondAuditor.id,
          secondAuditorId: secondAuditor.id,
          secondQueueAfter: [created.slug],
          secondQueueBefore: [],
          sessions: 0,
          storedReviewer: true,
          tokenPresent: true,
          verified: true,
        });
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("keeps one active verification token per request and invalidates the previous token on reissue", async () => {
    const sent: SentMail[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        const base = await seedAdmin(db);
        const institution = BigInt(base.institutionId);

        const adviser = await createRoleUser(db, {
          email: "adviser-token@test.local",
          givenName: "Tess",
          institutionId: institution,
          role: "adviser",
          slug: "adviser-token",
          surname: "Token",
        });

        const adviserActor = actorFor(adviser, base.institutionId);

        const created = await run(
          createAccountCorrection({
            actor: adviserActor,
            draft: {
              email: "adviser-new@test.local",
              reason: "School records updated my email address",
            },
          })
        );

        const first = await run(
          reviewAccountCorrection({
            actor: base.actor,
            baseUrl: "https://catalyst.example.test",
            decision: "approved",
            reason: "School record confirms the new email address",
            slug: created.slug,
          })
        );

        const firstToken = tokensFrom(sent)[0] ?? "";

        const second = await run(
          reviewAccountCorrection({
            actor: base.actor,
            baseUrl: "https://catalyst.example.test",
            decision: "approved",
            reason: "School record confirms the new email address again",
            slug: created.slug,
          })
        );

        const secondToken = tokensFrom(sent)[1] ?? "";

        const request = await db.orm.public.AccountCorrectionRequest.where({
          slug: created.slug,
        }).firstOrThrow();

        const activeTokens = await db.orm.public.Verification.where({
          value: String(request.id),
        }).all();

        const oldVerified = await run(
          verifyCorrectionEmail({ token: firstToken })
        );

        const newVerified = await run(
          verifyCorrectionEmail({ token: secondToken })
        );

        const repeated = await run(
          verifyCorrectionEmail({ token: secondToken })
        );

        const remaining = await db.orm.public.Verification.where({
          value: String(request.id),
        }).all();

        expect({
          activeTokenCount: activeTokens.length,
          differentTokens: firstToken !== secondToken,
          first,
          newVerified,
          oldVerified,
          remaining: remaining.length,
          repeated,
          second,
          tokenLengths: [firstToken.length, secondToken.length],
        }).toStrictEqual({
          activeTokenCount: 1,
          differentTokens: true,
          first: "verification_required",
          newVerified: true,
          oldVerified: false,
          remaining: 0,
          repeated: false,
          second: "verification_required",
          tokenLengths: [43, 43],
        });
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });
});

const decisionRequest = (input: {
  decision: string;
  reason: string;
  slug: string;
}) => {
  const fields = new FormData();

  fields.set("slug", input.slug);
  fields.set("decision", input.decision);
  fields.set("reason", input.reason);

  return new Request("https://catalyst.example.test/admin/corrections", {
    body: fields,
    method: "POST",
  });
};

const seedStudentForActions = async (db: Database, institution: bigint) => {
  const student = await db.orm.public.User.create({
    email: "student-action@test.local",
    givenName: "Dana",
    institutionId: institution,
    name: "Dana Student",
    role: "student",
    slug: "student-action",
    status: "active",
    surname: "Student",
  });

  await db.orm.public.StudentProfile.create({
    studentId: "20260044",
    userId: student.id,
  });

  return student;
};

const actionFailureSchema = Schema.Struct({
  data: Schema.Struct({
    error: Schema.optional(Schema.String),
    slug: Schema.String,
  }),
  status: Schema.Finite,
});

const actionFailureOf = (
  result: Awaited<ReturnType<typeof submitCorrection>>
) => {
  const decoded = Schema.decodeUnknownOption(actionFailureSchema)(result);

  return Option.isSome(decoded)
    ? { status: decoded.value.status, ...decoded.value.data }
    : null;
};

describe("correction review server actions", () => {
  it("confirms the verification step with an absolute link and approves after proof", async () => {
    const sent: SentMail[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        harness.run = run;

        const base = await seedAdmin(db);
        const institution = BigInt(base.institutionId);

        const student = await seedStudentForActions(db, institution);
        const studentActor = actorFor(student, base.institutionId);

        const created = await run(
          createAccountCorrection({
            actor: studentActor,
            draft: {
              email: "student-action-new@test.local",
              reason: "School issued a new student email address",
              studentId: "20260044",
            },
          })
        );

        const queue = await loadCorrections(base.actor);

        const firstApproval = await submitCorrection(
          base.actor,
          decisionRequest({
            decision: "approved",
            reason: "School record confirms the new email address",
            slug: created.slug,
          })
        );

        const verificationMail = sent.find((message) =>
          message.text.includes("/verify-email?token=")
        );

        const token =
          tokensFrom(
            verificationMail === undefined ? [] : [verificationMail]
          )[0] ?? "";

        const verified = await run(verifyCorrectionEmail({ token }));

        const finalApproval = await submitCorrection(
          base.actor,
          decisionRequest({
            decision: "approved",
            reason: "Ownership proved for the new email address",
            slug: created.slug,
          })
        );

        const updated = await db.orm.public.User.where({
          id: student.id,
        }).firstOrThrow();

        expect({
          absoluteLink: verificationMail?.text.includes(
            `${origin}/verify-email?token=`
          ),
          finalApproval,
          firstApproval,
          firstApprovalIsFailure: actionFailureOf(firstApproval) !== null,
          queueSlugs: queue.queue.ok
            ? queue.queue.value.map((item) => item.slug)
            : [],
          sentToNewAddress: sent.some(
            (message) => message.to === "student-action-new@test.local"
          ),
          sentToOldAddress: sent.some(
            (message) => message.to === "student-action@test.local"
          ),
          updatedEmail: updated.email,
          verified,
        }).toStrictEqual({
          absoluteLink: true,
          finalApproval: {
            error: undefined,
            message:
              "Correction approved. The account now uses the reviewed values.",
            slug: created.slug,
          },
          firstApproval: {
            error: undefined,
            message:
              "Approval paused. A one-time link was sent to the proposed email address. The account holder must verify it before the change takes effect.",
            slug: created.slug,
          },
          firstApprovalIsFailure: false,
          queueSlugs: [created.slug],
          sentToNewAddress: true,
          sentToOldAddress: false,
          updatedEmail: "student-action-new@test.local",
          verified: true,
        });
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("records clarification and rejection with history and user notices and denies other reviewers", async () => {
    const sent: SentMail[] = [];

    await withTestDatabase(
      async ({ db, run }) => {
        harness.run = run;

        const base = await seedAdmin(db);
        const institution = BigInt(base.institutionId);

        const student = await seedStudentForActions(db, institution);

        const auditor = await createRoleUser(db, {
          email: "auditor-actions@test.local",
          givenName: "Ari",
          institutionId: institution,
          role: "auditor",
          slug: "auditor-actions",
          surname: "Auditor",
        });

        const studentActor = actorFor(student, base.institutionId);
        const auditorActor = actorFor(auditor, base.institutionId);

        const created = await run(
          createAccountCorrection({
            actor: studentActor,
            draft: {
              reason: "School record updated my surname",
              studentId: "20260044",
              surname: "Corrected",
            },
          })
        );

        const denied = await submitCorrection(
          auditorActor,
          decisionRequest({
            decision: "approved",
            reason: "Auditor should not review a student correction",
            slug: created.slug,
          })
        );

        const badReason = await submitCorrection(
          base.actor,
          decisionRequest({
            decision: "approved",
            reason: "Too short",
            slug: created.slug,
          })
        );

        const clarification = await submitCorrection(
          base.actor,
          decisionRequest({
            decision: "under_review",
            reason: "Attach the school record that shows the corrected surname",
            slug: created.slug,
          })
        );

        const clarificationNotices = await run(
          listStudentNotices({
            actor: studentActor,
            category: null,
            from: null,
            search: null,
            to: null,
            view: null,
          })
        );

        const clarificationDetail = await run(
          readRequestDetail({ actor: studentActor, slug: created.slug })
        );

        const rejection = await submitCorrection(
          base.actor,
          decisionRequest({
            decision: "rejected",
            reason: "The attached record does not match your school file",
            slug: created.slug,
          })
        );

        const finalDetail = await run(
          readRequestDetail({ actor: studentActor, slug: created.slug })
        );

        const ownRequests = await run(
          listOwnRequests({ actor: studentActor, kind: null, status: null })
        );

        const updated = await db.orm.public.User.where({
          id: student.id,
        }).firstOrThrow();

        expect({
          badReason: actionFailureOf(badReason),
          clarification,
          clarificationDetail:
            clarificationDetail.kind === "detail" &&
            clarificationDetail.value.kind === "account_correction"
              ? {
                  changes: clarificationDetail.value.changes,
                  decided: clarificationDetail.value.decidedAt !== null,
                  reviewReason: clarificationDetail.value.reviewReason,
                  status: clarificationDetail.value.status,
                }
              : null,
          sentMail: sent.map((message) => ({
            bodyHasReason:
              message.text.includes(
                "Attach the school record that shows the corrected surname"
              ) ||
              message.text.includes(
                "The attached record does not match your school file"
              ),
            subject: message.subject,
            to: message.to,
          })),
          clarificationNotices: clarificationNotices.items.map((item) => ({
            body: item.body,
            subjectSlug: item.subjectSlug,
            title: item.title,
          })),
          denied: actionFailureOf(denied),
          finalDetail:
            finalDetail.kind === "detail"
              ? {
                  reviewReason: finalDetail.value.reviewReason,
                  status: finalDetail.value.status,
                }
              : null,
          ownRequests: ownRequests.items.map((item) => ({
            detailHref: item.detailHref,
            reference: item.reference,
            status: item.status,
          })),
          rejection,
          surname: updated.surname,
        }).toStrictEqual({
          badReason: {
            error: "Enter a review explanation of 10 to 1,000 characters.",
            slug: created.slug,
            status: 400,
          },
          clarification: {
            error: undefined,
            message:
              "Clarification requested. The account holder can read your question in their notices.",
            slug: created.slug,
          },
          clarificationDetail: {
            changes: [
              {
                field: "surname",
                label: "Surname",
                previous: "Student",
                proposed: "Corrected",
              },
            ],
            decided: true,
            reviewReason:
              "Attach the school record that shows the corrected surname",
            status: "under_review",
          },
          clarificationNotices: [
            {
              body: "Attach the school record that shows the corrected surname",
              subjectSlug: created.slug,
              title: "Account correction needs clarification",
            },
          ],
          denied: {
            error: "The correction request is not available for review.",
            slug: created.slug,
            status: 409,
          },
          finalDetail: {
            reviewReason: "The attached record does not match your school file",
            status: "rejected",
          },
          ownRequests: [
            {
              detailHref: `/student/requests/${created.slug}`,
              reference: created.slug,
              status: "rejected",
            },
          ],
          rejection: {
            error: undefined,
            message:
              "Correction rejected. The account details stayed the same.",
            slug: created.slug,
          },
          sentMail: [
            {
              bodyHasReason: true,
              subject: "Account correction needs clarification",
              to: "student-action@test.local",
            },
            {
              bodyHasReason: true,
              subject: "Account correction rejected",
              to: "student-action@test.local",
            },
          ],
          surname: "Student",
        });
      },
      { noticeMailer: recordingMailer(sent) }
    );
  });

  it("rejects invalid free-text sex in correction requests and accepts Male or Female", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedAdmin(db);
      const institution = BigInt(base.institutionId);
      const student = await seedStudentForActions(db, institution);
      const studentActor = actorFor(student, base.institutionId);

      const rejected = await run(
        outcomeOf(
          createAccountCorrection({
            actor: studentActor,
            draft: {
              reason: "Records office corrected my sex entry",
              sex: "Other",
            },
          })
        )
      );

      const accepted = await run(
        createAccountCorrection({
          actor: studentActor,
          draft: {
            reason: "Records office corrected my sex entry",
            sex: "Male",
          },
        })
      );

      const stored = await db.orm.public.AccountCorrectionRequest.where({
        slug: accepted.slug,
      }).firstOrThrow();

      expect({
        fieldLabels: accepted.fieldLabels,
        proposedChanges: stored.proposedChanges,
        rejected,
      }).toStrictEqual({
        fieldLabels: ["Sex"],
        proposedChanges: { sex: "Male" },
        rejected: {
          code: "VALIDATION",
          message: "Choose Male or Female.",
        },
      });
    });
  });
});

describe("student request center privacy retirement", () => {
  it("hides legacy privacy request rows, details and withdraw actions", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const base = await seedAdmin(db);
      const institution = BigInt(base.institutionId);
      const student = await seedStudentForActions(db, institution);
      const studentActor = actorFor(student, base.institutionId);

      await db.orm.public.PrivacyRequest.create({
        description: "Legacy access request",
        requestType: "access",
        requesterId: student.id,
        slug: "legacy-privacy-request",
        status: "pending",
      });

      const listed = await run(
        listOwnRequests({ actor: studentActor, kind: null, status: null })
      );

      const detail = await run(
        outcomeOf(
          readRequestDetail({
            actor: studentActor,
            slug: "legacy-privacy-request",
          })
        )
      );

      const withdrawn = await run(
        outcomeOf(
          withdrawRequest({
            actor: studentActor,
            slug: "legacy-privacy-request",
          })
        )
      );

      expect({
        detail,
        listed: listed.items.map((item) => ({
          detailHref: item.detailHref,
          kind: item.kind,
        })),
        total: listed.total,
        withdrawn,
      }).toStrictEqual({
        detail: {
          code: "NOT_FOUND",
          message: "The request is not available.",
        },
        listed: [],
        total: 0,
        withdrawn: {
          code: "NOT_FOUND",
          message: "The request is not available.",
        },
      });
    });
  });
});
