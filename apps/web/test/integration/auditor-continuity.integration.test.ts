import { readFileSync } from "node:fs";

import type { Actor } from "@catalyst-v2/core/identity";
import {
  deactivateAccount,
  getActor,
  reactivateAccount,
} from "@catalyst-v2/core/identity";
import {
  adminVerificationAssignments,
  decideRegistration,
  registrationPreview,
  registrationReview,
  submitVerification,
  sweepVerification,
  updateVerification,
  verificationQueue,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { all, or } from "../orm-client";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";
import type { TestSuite } from "./harness";

const image = (index: number) =>
  readFileSync(
    new URL(`../registration-${index}.jpg`, import.meta.url)
  ).toString("base64");

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  institutionId: string
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(user.id),
  }) satisfies Actor;

const seedAuditor = async (
  db: Database,
  institutionId: bigint,
  input: { email: string; name: string; slug: string }
) =>
  await db.orm.public.User.create({
    email: input.email,
    givenName: input.name.split(" ")[0] ?? input.name,
    institutionId,
    name: input.name,
    role: "auditor",
    slug: input.slug,
    status: "active",
    surname: input.name.split(" ").at(-1) ?? input.name,
  });

const seedStudent = async (
  db: Database,
  institutionId: bigint,
  input: { email: string; name: string; slug: string }
) =>
  await db.orm.public.User.create({
    email: input.email,
    givenName: input.name.split(" ")[0] ?? input.name,
    institutionId,
    name: input.name,
    role: "student",
    slug: input.slug,
    status: "active",
    surname: input.name.split(" ").at(-1) ?? input.name,
  });

const submit = async (
  run: TestSuite["run"],
  input: {
    applicantId: string;
    companyName: string;
    institutionId: string;
    reference: string;
  }
) =>
  await run(
    submitVerification({
      applicantId: input.applicantId,
      city: "City",
      companyName: input.companyName,
      duplicates: [],
      industry: "Tech",
      institutionId: input.institutionId,
      kind: "registration",
      organizationType: "Private",
      provided: [],
      province: "Province",
      reference: input.reference,
      required: ["business", "authority"],
    })
  );

const registrationFields = (companyName: string) => ({
  address: "1 Main Street",
  authority: image(1),
  branches: "East",
  business: image(1),
  city: "City",
  companyName,
  contactEmail: "cedar@test.local",
  contactPhone: "12345",
  declaration: "Confirmed",
  fullName: "Cedar Owner",
  industry: "Tech",
  jobTitle: "Director",
  organizationType: "Private",
  province: "Province",
  registrationNumber: "CEDAR-125",
});

const createRegistrationVersion = async (
  db: Database,
  input: {
    companyName: string;
    institutionId: bigint;
    reference: string;
    slug: string;
  }
) => {
  const company = await db.orm.public.Company.create({
    address: "1 Main Street",
    contactEmail: "cedar@test.local",
    contactPhone: "12345",
    industry: "Tech",
    institutionId: input.institutionId,
    registeredName: input.companyName,
    slug: input.slug,
    source: "employer_registered",
    status: "draft",
  });

  await db.orm.public.RegistrationVersion.create({
    companyId: company.id,
    payload: JSON.stringify(registrationFields(input.companyName)),
    reference: input.reference,
    revision: 1,
  });

  return company;
};

describe("Admin verification reassignment", () => {
  afterAll(closeTestDatabase);

  it("shows only company name, assigned Auditor and review status and denies Admin decisions or evidence", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: admin, institutionId } = await seedAdmin(db);

      const auditorOne = await seedAuditor(db, BigInt(institutionId), {
        email: "auditor-one@test.local",
        name: "Auditor One",
        slug: "auditor-one",
      });

      const auditorTwo = await seedAuditor(db, BigInt(institutionId), {
        email: "auditor-two@test.local",
        name: "Auditor Two",
        slug: "auditor-two",
      });

      const student = await seedStudent(db, BigInt(institutionId), {
        email: "student@test.local",
        name: "Student One",
        slug: "student-one",
      });

      const first = actorOf(auditorOne, "auditor", institutionId);
      const second = actorOf(auditorTwo, "auditor", institutionId);
      const applicant = actorOf(student, "student", institutionId);
      const reference = "ADMIN-MINIMAL-125";

      await submit(run, {
        applicantId: applicant.userId,
        companyName: "Cedar Works",
        institutionId,
        reference,
      });
      await createRegistrationVersion(db, {
        companyName: "Cedar Works",
        institutionId: BigInt(institutionId),
        reference,
        slug: "cedar-works-125",
      });

      const claimed = await run(
        updateVerification(first, { action: "claim", reference })
      );

      const noted = await run(
        updateVerification(first, {
          action: "note",
          reference,
          text: "Internal secret note",
        })
      );

      const firstReview = await run(registrationReview(first, reference));

      const firstPreview = await run(
        registrationPreview(first, reference, 1, "business")
      );

      const before = await run(adminVerificationAssignments({ actor: admin }));

      const row = before.requests.find(
        (request) => request.reference === reference
      );

      const denied = await run(
        outcomeOf(adminVerificationAssignments({ actor: first }))
      );

      const adminReview = await run(registrationReview(admin, reference));

      const adminPreview = await run(
        registrationPreview(admin, reference, 1, "business")
      );

      const adminDecide = await run(
        decideRegistration(admin, {
          action: "approve",
          category: "",
          confirmed: true,
          evidence: "",
          feedback: Object.fromEntries(
            Object.keys(registrationFields("Cedar Works")).map((key) => [
              key,
              "",
            ])
          ),
          notes: "",
          reference,
          revision: 1,
          source: "",
          summary: "",
        })
      );

      const adminApprove = await run(
        updateVerification(admin, { action: "approve", reference })
      );

      const reassigned = await run(
        updateVerification(admin, {
          action: "reassign",
          reference,
          target: second.userId,
        })
      );

      const oldReview = await run(registrationReview(first, reference));

      const oldPreview = await run(
        registrationPreview(first, reference, 1, "business")
      );

      const oldApprove = await run(
        updateVerification(first, { action: "approve", reference })
      );

      const newReview = await run(registrationReview(second, reference));

      const newPreview = await run(
        registrationPreview(second, reference, 1, "business")
      );

      const after = await run(adminVerificationAssignments({ actor: admin }));
      const serialized = JSON.stringify(before);

      expect({
        adminApproval: adminApprove,
        adminDecide,
        adminPreview,
        adminReview,
        claimed,
        denied: denied.code,
        firstPreview: firstPreview !== null,
        firstReview: firstReview !== null,
        noted,
        oldApprove,
        previewAfterReassignment: {
          next: newPreview !== null,
          previous: oldPreview === null,
        },
        reassigned,
        reviewAfterReassignment: {
          next: newReview !== null,
          previous: oldReview === null,
        },
        row,
        serialized: {
          applicant: serialized.includes("student@test.local"),
          business: serialized.includes(
            registrationFields("Cedar Works").business
          ),
          note: serialized.includes("Internal secret note"),
        },
      }).toStrictEqual({
        adminApproval: false,
        adminDecide: false,
        adminPreview: null,
        adminReview: null,
        claimed: true,
        denied: "FORBIDDEN",
        firstPreview: true,
        firstReview: true,
        noted: true,
        oldApprove: false,
        previewAfterReassignment: { next: true, previous: true },
        reassigned: true,
        reviewAfterReassignment: { next: true, previous: true },
        row: {
          assignedAuditorId: first.userId,
          assignedAuditorName: "Auditor One",
          companyName: "Cedar Works",
          reference,
          status: "reviewing",
        },
        serialized: { applicant: false, business: false, note: false },
      });
      expect(
        after.requests.find((request) => request.reference === reference)
      ).toStrictEqual({
        assignedAuditorId: second.userId,
        assignedAuditorName: "Auditor Two",
        companyName: "Cedar Works",
        reference,
        status: "reviewing",
      });
    });
  });

  it("refuses the last active Auditor without changing work or access", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: admin, institutionId } = await seedAdmin(db);

      const auditor = await seedAuditor(db, BigInt(institutionId), {
        email: "last-auditor@test.local",
        name: "Last Auditor",
        slug: "last-auditor",
      });

      const student = await seedStudent(db, BigInt(institutionId), {
        email: "last-student@test.local",
        name: "Last Student",
        slug: "last-student",
      });

      const auditorActor = actorOf(auditor, "auditor", institutionId);
      const applicant = actorOf(student, "student", institutionId);
      const reference = "LAST-AUDITOR-125";

      await submit(run, {
        applicantId: applicant.userId,
        companyName: "Blocked Deactivation Co",
        institutionId,
        reference,
      });
      await run(
        updateVerification(auditorActor, { action: "claim", reference })
      );
      await run(
        updateVerification(auditorActor, {
          action: "note",
          reference,
          text: "Saved review progress",
        })
      );
      await db.orm.public.Session.create({
        expiresAt: new Date(Date.now() + 86_400_000),
        token: "last-auditor-session",
        userId: auditor.id,
      });

      const requestBefore =
        await db.orm.public.VerificationRequest.where(all()).firstOrThrow();

      const eventCountBefore = await db.orm.public.VerificationEvent.where(
        all()
      )
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const outcome = await run(
        outcomeOf(
          deactivateAccount({
            actor: admin,
            reason: "Auditor left the school.",
            userId: String(auditor.id),
          })
        )
      );

      const requestAfter =
        await db.orm.public.VerificationRequest.where(all()).firstOrThrow();

      const userAfter = await db.orm.public.User.where({
        id: auditor.id,
      }).firstOrThrow();

      expect({
        events: await db.orm.public.VerificationEvent.where(all())
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        notice: await db.orm.public.Notification.where({
          recipientId: BigInt(admin.userId),
          title: "Company Auditor deactivated",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        outcome,
        request: {
          ownerId: requestAfter.ownerId,
          status: requestAfter.status,
          version: requestAfter.version,
        },
        sessionCount: await db.orm.public.Session.where({ userId: auditor.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        user: { banned: userAfter.banned, status: userAfter.status },
      }).toStrictEqual({
        events: eventCountBefore,
        notice: 0,
        outcome: {
          code: "CONFLICT",
          message: "You cannot deactivate the last active auditor.",
        },
        request: {
          ownerId: auditor.id,
          status: "reviewing",
          version: requestBefore.version,
        },
        sessionCount: 1,
        user: { banned: false, status: "active" },
      });
    });
  });

  it("revokes access and returns unfinished work when one of two Auditors deactivates", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: admin, institutionId } = await seedAdmin(db);

      const leaving = await seedAuditor(db, BigInt(institutionId), {
        email: "leaving-auditor@test.local",
        name: "Leaving Auditor",
        slug: "leaving-auditor",
      });

      const remaining = await seedAuditor(db, BigInt(institutionId), {
        email: "remaining-auditor@test.local",
        name: "Remaining Auditor",
        slug: "remaining-auditor",
      });

      const student = await seedStudent(db, BigInt(institutionId), {
        email: "continuity-student@test.local",
        name: "Continuity Student",
        slug: "continuity-student",
      });

      const leavingActor = actorOf(leaving, "auditor", institutionId);
      const remainingActor = actorOf(remaining, "auditor", institutionId);
      const applicant = actorOf(student, "student", institutionId);
      const activeReference = "CONTINUITY-ACTIVE-125";
      const revisionReference = "CONTINUITY-REVISION-125";

      await submit(run, {
        applicantId: applicant.userId,
        companyName: "Active Work Co",
        institutionId,
        reference: activeReference,
      });
      await createRegistrationVersion(db, {
        companyName: "Active Work Co",
        institutionId: BigInt(institutionId),
        reference: activeReference,
        slug: "active-work-co-125",
      });
      await submit(run, {
        applicantId: applicant.userId,
        companyName: "Waiting Work Co",
        institutionId,
        reference: revisionReference,
      });

      const activeClaim = await run(
        updateVerification(leavingActor, {
          action: "claim",
          reference: activeReference,
        })
      );

      const activeNote = await run(
        updateVerification(leavingActor, {
          action: "note",
          reference: activeReference,
          text: "Preserved note",
        })
      );

      const revisionClaim = await run(
        updateVerification(leavingActor, {
          action: "claim",
          reference: revisionReference,
        })
      );

      const returned = await run(
        updateVerification(leavingActor, {
          action: "revision",
          reference: revisionReference,
          text: "Correct the evidence",
        })
      );

      const previewBefore = await run(
        registrationPreview(leavingActor, activeReference, 1, "business")
      );

      await db.orm.public.VerificationRequest.where({
        reference: activeReference,
      }).updateFirst({ activityAt: new Date(Date.now() - 4 * 86_400_000) });
      await run(sweepVerification());

      const reminderBefore = await db.orm.public.Notification.where({
        recipientId: leaving.id,
        title: "Review this request before automatic release",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      await db.orm.public.Session.createAll([
        {
          expiresAt: new Date(Date.now() + 86_400_000),
          token: "leaving-own-session",
          userId: leaving.id,
        },
        {
          expiresAt: new Date(Date.now() + 86_400_000),
          impersonatedById: leaving.id,
          token: "leaving-impersonation-session",
          userId: student.id,
        },
      ]);
      await db.orm.public.User.where({ id: leaving.id }).updateFirst({
        invitationTokenExpiresAt: new Date(Date.now() + 86_400_000),
        invitationTokenHash: "pending-link-hash",
      });
      await db.orm.public.Verification.create({
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
        identifier: "reset-password:continuity",
        value: String(leaving.id),
      });

      const outcome = await run(
        deactivateAccount({
          actor: admin,
          reason: "Auditor left the school.",
          userId: String(leaving.id),
        })
      );

      const storedUser = await db.orm.public.User.where({
        id: leaving.id,
      }).firstOrThrow();

      const sessions = await db.orm.public.Session.where((x) =>
        or(x.impersonatedById.eq(leaving.id), x.userId.eq(leaving.id))
      )
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const linkTokens = await db.orm.public.Verification.where({
        value: String(leaving.id),
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const actorAfter = await run(getActor({ userId: String(leaving.id) }));

      const activeRequest = await db.orm.public.VerificationRequest.where({
        reference: activeReference,
      }).firstOrThrow();

      const revisionRequest = await db.orm.public.VerificationRequest.where({
        reference: revisionReference,
      }).firstOrThrow();

      const events = await db.orm.public.VerificationEvent.where({
        reference: activeReference,
      })
        .orderBy((x) => x.id.asc())
        .all();

      const reminderAfter = await db.orm.public.Notification.where({
        recipientId: leaving.id,
        title: "Review this request before automatic release",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const adminNotice = await db.orm.public.Notification.where({
        recipientId: BigInt(admin.userId),
        title: "Company Auditor deactivated",
      }).firstOrThrow();

      const revisionQueue = await run(
        verificationQueue(remainingActor, { view: "revision" })
      );

      const unassignedQueue = await run(
        verificationQueue(remainingActor, { view: "unassigned" })
      );

      const previewAfter = await run(
        registrationPreview(leavingActor, activeReference, 1, "business")
      );

      const reviewAfter = await run(
        registrationReview(leavingActor, activeReference)
      );

      const deactivatedApprove = await run(
        updateVerification(leavingActor, {
          action: "approve",
          reference: activeReference,
        })
      );

      const reclaimed = await run(
        updateVerification(remainingActor, {
          action: "claim",
          reference: activeReference,
        })
      );

      const noteEvent = events.find((event) => event.action === "note");
      const releaseEvent = events.find((event) => event.action === "release");

      expect({
        activeRequest: {
          activityAt: activeRequest.activityAt,
          completedAt: activeRequest.completedAt,
          ownerId: activeRequest.ownerId,
          reminded: activeRequest.reminded,
          status: activeRequest.status,
        },
        adminNotice: {
          bodyHasName: adminNotice.body?.includes("Leaving Auditor") ?? false,
          recipientId: adminNotice.recipientId,
        },
        afterAccess: {
          actor: actorAfter,
          preview: previewAfter,
          review: reviewAfter,
        },
        deactivatedApprove,
        events: {
          note: noteEvent
            ? { action: noteEvent.action, text: noteEvent.text }
            : null,
          release: releaseEvent
            ? {
                action: releaseEvent.action,
                ownerId: releaseEvent.ownerId,
                previousOwner: releaseEvent.previousOwner,
              }
            : null,
        },
        initial: {
          activeClaim,
          activeNote,
          previewBefore: previewBefore !== null,
          reminderBefore,
          returned,
          revisionClaim,
        },
        outcome,
        reclaimed,
        remindersAfter: reminderAfter,
        revisionQueue: revisionQueue.rows.map((row) => ({
          claimable: row.claimable,
          reference: row.reference,
        })),
        revisionRequest: {
          activityAt: revisionRequest.activityAt,
          completedAt: revisionRequest.completedAt,
          ownerId: revisionRequest.ownerId,
          reminded: revisionRequest.reminded,
          status: revisionRequest.status,
        },
        stored: {
          links: linkTokens,
          sessions,
          user: {
            banned: storedUser.banned,
            invitationTokenExpiresAt: storedUser.invitationTokenExpiresAt,
            invitationTokenHash: storedUser.invitationTokenHash,
            status: storedUser.status,
          },
        },
        unassignedQueue: unassignedQueue.rows.map((row) => ({
          claimable: row.claimable,
          reference: row.reference,
        })),
      }).toStrictEqual({
        activeRequest: {
          activityAt: null,
          completedAt: null,
          ownerId: null,
          reminded: false,
          status: "submitted",
        },
        adminNotice: { bodyHasName: true, recipientId: BigInt(admin.userId) },
        afterAccess: { actor: null, preview: null, review: null },
        deactivatedApprove: false,
        events: {
          note: { action: "note", text: "Preserved note" },
          release: {
            action: "release",
            ownerId: null,
            previousOwner: leaving.id,
          },
        },
        initial: {
          activeClaim: true,
          activeNote: true,
          previewBefore: true,
          reminderBefore: 1,
          returned: true,
          revisionClaim: true,
        },
        outcome: { active: false, userId: String(leaving.id) },
        reclaimed: true,
        remindersAfter: 0,
        revisionQueue: [{ claimable: false, reference: revisionReference }],
        revisionRequest: {
          activityAt: null,
          completedAt: null,
          ownerId: null,
          reminded: false,
          status: "revision",
        },
        stored: {
          links: 0,
          sessions: 0,
          user: {
            banned: true,
            invitationTokenExpiresAt: null,
            invitationTokenHash: null,
            status: "deactivated",
          },
        },
        unassignedQueue: [{ claimable: true, reference: activeReference }],
      });
      expect(adminNotice.body).toContain("1 unfinished verification request");
      expect(adminNotice.body).toContain("1 applicant revision");

      await run(
        reactivateAccount({
          actor: admin,
          userId: String(leaving.id),
        })
      );

      const resubmitted = await run(
        updateVerification(applicant, {
          action: "resubmit",
          reference: revisionReference,
          text: "Corrected evidence",
        })
      );

      const afterResubmit = await db.orm.public.VerificationRequest.where({
        reference: revisionReference,
      }).firstOrThrow();

      const queueAfterResubmit = await run(
        verificationQueue(remainingActor, { view: "unassigned" })
      );

      const resubmittedRow = queueAfterResubmit.rows.find(
        (row) => row.reference === revisionReference
      );

      expect({
        ownerId: afterResubmit.ownerId,
        queueRow: resubmittedRow
          ? {
              claimable: resubmittedRow.claimable,
              myStatus: resubmittedRow.myStatus,
            }
          : null,
        resubmitted,
        status: afterResubmit.status,
      }).toStrictEqual({
        ownerId: null,
        queueRow: { claimable: true, myStatus: null },
        resubmitted: true,
        status: "resubmitted",
      });
    });
  });

  it("serializes two concurrent Auditor deactivations so one active Auditor remains", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor: admin, institutionId } = await seedAdmin(db);

      const first = await seedAuditor(db, BigInt(institutionId), {
        email: "race-auditor-one@test.local",
        name: "Race Auditor One",
        slug: "race-auditor-one",
      });

      const second = await seedAuditor(db, BigInt(institutionId), {
        email: "race-auditor-two@test.local",
        name: "Race Auditor Two",
        slug: "race-auditor-two",
      });

      const student = await seedStudent(db, BigInt(institutionId), {
        email: "race-student@test.local",
        name: "Race Student",
        slug: "race-student",
      });

      const firstActor = actorOf(first, "auditor", institutionId);
      const secondActor = actorOf(second, "auditor", institutionId);
      const applicant = actorOf(student, "student", institutionId);
      const firstReference = "RACE-ONE-125";
      const secondReference = "RACE-TWO-125";

      await submit(run, {
        applicantId: applicant.userId,
        companyName: "Race One Co",
        institutionId,
        reference: firstReference,
      });
      await submit(run, {
        applicantId: applicant.userId,
        companyName: "Race Two Co",
        institutionId,
        reference: secondReference,
      });
      await run(
        updateVerification(firstActor, {
          action: "claim",
          reference: firstReference,
        })
      );
      await run(
        updateVerification(secondActor, {
          action: "claim",
          reference: secondReference,
        })
      );
      const reason = "Concurrent Auditor deactivation test reason.";

      const outcomes = await run(
        Effect.all(
          [
            outcomeOf(
              deactivateAccount({
                actor: admin,
                reason,
                userId: String(first.id),
              })
            ),
            outcomeOf(
              deactivateAccount({
                actor: admin,
                reason,
                userId: String(second.id),
              })
            ),
          ],
          { concurrency: 2 }
        )
      );

      const active = await db.orm.public.User.where({
        role: "auditor",
        status: "active",
      }).firstOrThrow();

      const deactivated = await db.orm.public.User.where({
        role: "auditor",
        status: "deactivated",
      }).firstOrThrow();

      const deactivatedReference =
        deactivated.id === first.id ? firstReference : secondReference;

      const activeReference =
        active.id === first.id ? firstReference : secondReference;

      const activeRequest = await db.orm.public.VerificationRequest.where({
        reference: activeReference,
      }).firstOrThrow();

      const deactivatedRequest = await db.orm.public.VerificationRequest.where({
        reference: deactivatedReference,
      }).firstOrThrow();

      expect({
        activeAuditors: await db.orm.public.User.where({
          banned: false,
          role: "auditor",
          status: "active",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        activeRequest: {
          ownerId: activeRequest.ownerId,
          status: activeRequest.status,
        },
        deactivatedRequest: {
          ownerId: deactivatedRequest.ownerId,
          status: deactivatedRequest.status,
        },
        notices: await db.orm.public.Notification.where({
          recipientId: BigInt(admin.userId),
          title: "Company Auditor deactivated",
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
        outcomes: {
          conflicts: outcomes.filter((outcome) => outcome.code === "CONFLICT"),
          successes: outcomes.filter((outcome) => outcome.code === "ok"),
        },
      }).toStrictEqual({
        activeAuditors: 1,
        activeRequest: { ownerId: active.id, status: "reviewing" },
        deactivatedRequest: { ownerId: null, status: "submitted" },
        notices: 1,
        outcomes: {
          conflicts: [
            {
              code: "CONFLICT",
              message: "You cannot deactivate the last active auditor.",
            },
          ],
          successes: [{ code: "ok", message: "" }],
        },
      });
    });
  });
});
