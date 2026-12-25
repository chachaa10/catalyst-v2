import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import type { Actor } from "@catalyst-v2/core/identity";
import { createAppLayer } from "@catalyst-v2/core/layers";
import { archiveCompany } from "@catalyst-v2/core/organizations";
import {
  authorityDesk,
  authorityReview,
  decideAuthority,
  issueAuthorityEmail,
  requestAuthority,
  updateVerification,
  verificationQueue,
} from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { Effect, ManagedRuntime } from "effect";
import { afterAll, describe, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";
import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";
import { truncateTestDatabase } from "./truncate";

const authorityEvidence = readFileSync(
  new URL("../registration-1.jpg", import.meta.url)
).toString("base64");

const actorOf = (
  user: { id: bigint; slug: string },
  role: Actor["role"],
  scopeId: string,
  scopeType: Actor["scopeType"]
) =>
  ({
    assignmentId: user.slug,
    role,
    scopeId,
    scopeType,
    userId: String(user.id),
  }) satisfies Actor;

const seedAuthorityWorld = async (db: Database, prefix: string) => {
  const { actor: adminActor, institutionId } = await seedAdmin(db);
  const institution = BigInt(institutionId);

  const makeUser = async (
    key: string,
    role: "auditor" | "company_representative"
  ) =>
    await db.user.create({
      data: {
        email: `${prefix}-${key}@authority.test`,
        givenName: key,
        institutionId: institution,
        name: `${key} Authority`,
        role,
        slug: `${prefix}-${key}`,
        status: "active",
        surname: "User",
      },
    });

  const auditor = await makeUser("auditor", "auditor");
  const outgoing = await makeUser("outgoing", "company_representative");
  const incoming = await makeUser("incoming", "company_representative");

  const company = await db.company.create({
    data: {
      address: "Cebu City",
      contactEmail: outgoing.email,
      contactPhone: "12345",
      employerUserId: outgoing.id,
      industry: "Retail",
      institutionId: institution,
      registeredName: `${prefix} Authority Company`,
      slug: `${prefix}-authority-company`,
      source: "employer_registered",
      status: "verified",
    },
  });

  await db.companyRepresentative.create({
    data: {
      companyId: company.id,
      email: outgoing.email,
      fullName: outgoing.name,
      isAuthorizedRepresentative: true,
      jobTitle: "Director",
      slug: `${prefix}-outgoing-representative`,
      status: "active",
      userId: outgoing.id,
    },
  });

  return {
    adminActor,
    auditor,
    auditorActor: actorOf(auditor, "auditor", institutionId, "institution"),
    company,
    incoming,
    incomingActor: actorOf(
      incoming,
      "company_representative",
      institutionId,
      "institution"
    ),
    institution,
    outgoing,
    outgoingActor: actorOf(
      outgoing,
      "company_representative",
      company.slug,
      "company"
    ),
  };
};

const requestInput = (companySlug: string) => ({
  company: companySlug,
  evidence: authorityEvidence,
  field: "authority" as const,
  reason: "Take over the company.",
  value: "",
});

describe("authority workflow audit, notices and decisions", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("records audit rows, history values, notice outbox jobs and email jobs", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedAuthorityWorld(db, "authority-audit");

      const proof = await run(
        issueAuthorityEmail(world.outgoingActor, "new-owner@authority.test")
      );

      assert.ok(proof !== null);

      const emailJobs = await db.job.findMany({
        where: { subjectType: "authority_email_verification" },
      });

      assert.equal(emailJobs.length, 1);
      assert.equal(emailJobs[0]?.jobType, "email_notification");
      assert.ok(JSON.stringify(emailJobs[0]?.payload).includes(proof));

      const issueAudits = await db.auditLog.count({
        where: {
          action: "verification.authority.issue_email_code",
          entityId: world.company.id,
          entityType: "company",
        },
      });

      assert.equal(issueAudits, 1);

      const reference =
        (await run(
          requestAuthority(
            world.incomingActor,
            requestInput(world.company.slug)
          )
        )) ?? "";

      assert.ok(reference.length > 0);

      const submitAudit = await db.auditLog.findFirstOrThrow({
        where: {
          action: "verification.replacement.submit",
          entityId: world.company.id,
          entityType: "company",
        },
      });

      assert.equal(submitAudit.actorId, world.incoming.id);
      assert.partialDeepStrictEqual(submitAudit.previousValues, {
        employerUserId: String(world.outgoing.id),
        field: "authority",
      });
      assert.partialDeepStrictEqual(submitAudit.newValues, {
        field: "authority",
        kind: "replacement",
        outcome: "done",
        reference,
        status: "submitted",
      });

      const submitEvent = await db.verificationEvent.findFirstOrThrow({
        where: { action: "submit", reference },
      });

      assert.partialDeepStrictEqual(submitEvent.previousValues, {
        employerUserId: String(world.outgoing.id),
      });
      assert.partialDeepStrictEqual(submitEvent.newValues, {
        field: "authority",
        kind: "replacement",
        status: "submitted",
      });

      const requestNotices = await db.notification.findMany({
        where: {
          recipientId: world.outgoing.id,
          subjectSlug: reference,
        },
      });

      assert.equal(requestNotices.length, 1);
      assert.equal(requestNotices[0]?.subjectType, "verification_request");

      const requestNoticeJobs = await db.job.count({
        where: {
          subjectId: requestNotices[0]?.id,
          subjectType: "notification",
        },
      });

      assert.equal(requestNoticeJobs, 1);

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference,
        })
      );

      const review = await run(authorityReview(world.auditorActor, reference));

      assert.ok(review !== null);

      const approved = await run(
        decideAuthority(
          world.auditorActor,
          reference,
          "approve",
          "Successor approved."
        )
      );

      assert.equal(approved, true);

      const decisionAudit = await db.auditLog.findFirstOrThrow({
        where: {
          action: "verification.authority.approve",
          entityId: world.company.id,
          entityType: "company",
        },
      });

      assert.equal(decisionAudit.actorId, world.auditor.id);
      assert.partialDeepStrictEqual(decisionAudit.previousValues, {
        field: "authority",
        from: String(world.outgoing.id),
        status: "reviewing",
      });
      assert.partialDeepStrictEqual(decisionAudit.newValues, {
        decision: "approve",
        field: "authority",
        outcome: "done",
        status: "approved",
        to: String(world.incoming.id),
      });

      const decisionEvent = await db.verificationEvent.findFirstOrThrow({
        where: { action: "approve", reference },
      });

      assert.partialDeepStrictEqual(decisionEvent.previousValues, {
        field: "authority",
        from: String(world.outgoing.id),
        status: "reviewing",
      });
      assert.partialDeepStrictEqual(decisionEvent.newValues, {
        field: "authority",
        ownerId: String(world.auditor.id),
        status: "approved",
        to: String(world.incoming.id),
      });

      const applicantNotices = await db.notification.findMany({
        where: {
          recipientId: world.incoming.id,
          subjectSlug: reference,
        },
      });

      assert.ok(applicantNotices.length > 0);

      const decisionJobs = await db.job.count({
        where: {
          subjectId: { in: applicantNotices.map((row) => row.id) },
          subjectType: "notification",
        },
      });

      assert.equal(decisionJobs, applicantNotices.length);

      const company = await db.company.findUniqueOrThrow({
        where: { id: world.company.id },
      });

      assert.equal(company.employerUserId, world.incoming.id);

      assert.equal(
        await db.companyRepresentative.count({
          where: {
            companyId: world.company.id,
            isAuthorizedRepresentative: true,
            status: "active",
            userId: world.incoming.id,
          },
        }),
        1
      );
    });
  });

  it("requires a rejection category and blocks a new attempt after a serious finding", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedAuthorityWorld(db, "authority-reject");

      const reference =
        (await run(
          requestAuthority(
            world.incomingActor,
            requestInput(world.company.slug)
          )
        )) ?? "";

      assert.ok(reference.length > 0);

      await run(
        updateVerification(world.auditorActor, {
          action: "claim",
          reference,
        })
      );

      const missingCategory = await run(
        decideAuthority(
          world.auditorActor,
          reference,
          "reject",
          "Documents do not match."
        )
      );

      assert.equal(missingCategory, false);

      const invalidCategory = await run(
        decideAuthority(
          world.auditorActor,
          reference,
          "reject",
          "Documents do not match.",
          "Not a real category"
        )
      );

      assert.equal(invalidCategory, false);

      const pendingAfterInvalid =
        await db.verificationRequest.findUniqueOrThrow({
          where: { reference },
        });

      assert.equal(pendingAfterInvalid.status, "reviewing");

      const rejected = await run(
        decideAuthority(
          world.auditorActor,
          reference,
          "reject",
          "Documents do not match.",
          "Suspected fraud"
        )
      );

      assert.equal(rejected, true);

      const desk = await db.registrationDesk.findUniqueOrThrow({
        where: { applicantId: world.incoming.id },
      });

      assert.equal(desk.blocked, true);

      const rejectAudit = await db.auditLog.findFirstOrThrow({
        where: {
          action: "verification.authority.reject",
          entityId: world.company.id,
          entityType: "company",
        },
      });

      assert.partialDeepStrictEqual(rejectAudit.previousValues, {
        status: "reviewing",
      });
      assert.partialDeepStrictEqual(rejectAudit.newValues, {
        category: "Suspected fraud",
        decision: "reject",
        outcome: "done",
        status: "rejected",
      });

      const rejectEvent = await db.verificationEvent.findFirstOrThrow({
        where: { action: "reject", reference },
      });

      assert.partialDeepStrictEqual(rejectEvent.newValues, {
        category: "Suspected fraud",
        status: "rejected",
      });
      assert.ok(rejectEvent.reason?.includes("Suspected fraud") === true);

      const nextAttempt = await run(
        requestAuthority(world.incomingActor, requestInput(world.company.slug))
      );

      assert.equal(nextAttempt, null);

      const deskAfter = await db.registrationDesk.findUniqueOrThrow({
        where: { applicantId: world.incoming.id },
      });

      assert.equal(deskAfter.blocked, true);
      assert.equal(
        await db.verificationRequest.count({
          where: {
            applicantId: world.incoming.id,
            completedAt: null,
            kind: { in: ["claim", "replacement", "change"] },
          },
        }),
        0
      );
    });
  });

  it("derives queue location and organization fields from the company", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const world = await seedAuthorityWorld(db, "authority-queue");

      await db.verificationRequest.create({
        data: {
          applicantId: world.outgoing.id,
          city: "Cebu City",
          companyName: world.company.registeredName,
          completedAt: new Date(),
          duplicates: [],
          industry: "Retail",
          institutionId: world.institution,
          kind: "registration",
          missing: [],
          organizationType: "Corporation",
          province: "Cebu",
          reference: "authority-queue-profile",
          status: "approved",
        },
      });

      await db.registrationVersion.create({
        data: {
          companyId: world.company.id,
          payload: JSON.stringify({
            city: "Cebu City",
            organizationType: "Corporation",
            province: "Cebu",
          }),
          reference: "authority-queue-profile",
          revision: 1,
        },
      });

      const reference =
        (await run(
          requestAuthority(
            world.incomingActor,
            requestInput(world.company.slug)
          )
        )) ?? "";

      assert.ok(reference.length > 0);

      const queue = await run(
        verificationQueue(world.auditorActor, { kind: "replacement" })
      );

      const row = queue.rows.find((item) => item.reference === reference);

      assert.partialDeepStrictEqual(row, {
        city: "Cebu City",
        companyName: world.company.registeredName,
        industry: "Retail",
        kind: "replacement",
        organizationType: "Corporation",
        province: "Cebu",
      });

      const desk = await run(
        authorityDesk(
          world.incomingActor,
          world.company.registeredName.slice(0, 8)
        )
      );

      assert.ok(
        desk?.some((host) => host.slug === world.company.slug) === true
      );
    });
  });
});

describe("authority request archive race", () => {
  it("never leaves a new authority request on an archived company", async () => {
    const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
    const runtime = ManagedRuntime.make(createAppLayer(client));

    try {
      await truncateTestDatabase(client);
      const world = await seedAuthorityWorld(client, "authority-race");

      const [archiveResult, requestResult] = await Promise.all([
        runtime.runPromise(
          Effect.result(
            archiveCompany({
              actor: world.auditorActor,
              companyId: world.company.slug,
              reason: "Race archive",
            })
          )
        ),
        runtime.runPromise(
          Effect.result(
            requestAuthority(
              world.incomingActor,
              requestInput(world.company.slug)
            )
          )
        ),
      ]);

      const companyAfter = await client.company.findUniqueOrThrow({
        where: { id: world.company.id },
      });

      const pendingRequests = await client.verificationRequest.count({
        where: {
          completedAt: null,
          institutionId: world.institution,
          kind: { in: ["claim", "replacement", "change"] },
        },
      });

      const archived = companyAfter.archivedAt !== null;

      assert.equal(archived && pendingRequests > 0, false);
      assert.equal(
        archiveResult._tag === "Success" || requestResult._tag === "Success",
        true
      );
    } finally {
      await truncateTestDatabase(client);
      await runtime.dispose();
      await client.$disconnect();
    }
  });
});
