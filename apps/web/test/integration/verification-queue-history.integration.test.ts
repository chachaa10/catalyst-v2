import { createAppLayer } from "@catalyst-v2/core/layers";
import {
  submitVerification,
  sweepVerification,
  updateVerification,
} from "@catalyst-v2/core/verification";
import { createPrismaClient } from "@db/index";
import { all } from "../orm-client";
import { ManagedRuntime } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { testDatabaseUrl } from "./env";

const db = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });
const runtime = ManagedRuntime.make(createAppLayer(db));
const run = runtime.runPromise;

const sorted = (values: readonly string[]) =>
  [...values].toSorted((left, right) => left.localeCompare(right));

const sortedUnique = (values: readonly (string | null)[]) =>
  sorted([...new Set(values.map((value) => value ?? ""))]);

const fixture = async (prefix: string) => {
  const institution = await db.orm.public.Institution.create({
    name: prefix,
    slug: prefix,
  });

  const institutionId = String(institution.id);

  const user = async <
    R extends "auditor" | "student" | "admin" | "company_representative",
  >(
    key: string,
    role: R
  ) => {
    const slug = `${prefix}-${key}`;

    const row = await db.orm.public.User.create({
      email: `${slug}@example.org`,
      givenName: slug,
      institutionId: institution.id,
      name: slug,
      role,
      slug,
      status: "active",
      surname: slug,
    });

    return {
      assignmentId: slug,
      role,
      scopeId: institutionId,
      scopeType: "institution" as const,
      userId: String(row.id),
    };
  };

  const first = await user("one", "auditor");
  const second = await user("two", "auditor");
  const admin = await user("admin", "admin");
  const applicant = await user("applicant", "student");
  const reference = `${prefix}-registration`;

  await run(
    submitVerification({
      applicantId: applicant.userId,
      city: "City",
      companyName: "Example",
      duplicates: [],
      industry: "Tech",
      institutionId,
      kind: "registration",
      organizationType: "Private",
      provided: [],
      province: "Province",
      reference,
      required: ["identity"],
    })
  );

  const act = async (
    actor: typeof first | typeof admin,
    action: Parameters<typeof updateVerification>[1]["action"],
    input?: { target?: string; text?: string }
  ) => {
    const command: Parameters<typeof updateVerification>[1] = {
      action,
      reference,
      target: input?.target,
      text: input?.text,
    };

    return await run(updateVerification(actor, command));
  };

  return { act, admin, first, reference, second };
};

describe("verification queue history and outbox", () => {
  afterAll(async () => {
    await runtime.dispose();
    await db.close();
  });

  it("records ownership audit and history values and queues notice jobs", async () => {
    const { act, admin, first, reference, second } =
      await fixture("queue-history");

    const claimed = await act(first, "claim");

    const reassigned = await act(admin, "reassign", {
      target: second.userId,
      text: "Workload balance",
    });

    expect([claimed, reassigned]).toStrictEqual([true, true]);

    await db.orm.public.VerificationRequest.where(all()).updateFirst({
      activityAt: new Date(Date.now() - 6 * 86_400_000),
    });

    await run(sweepVerification());

    const audits = await db.orm.public.AuditLog.where((x) =>
      x.action.in([
        "verification.claim",
        "verification.reassign",
        "verification.release",
      ])
    )
      .where({ entitySlug: reference })
      .orderBy((x) => x.id.asc())
      .all();

    expect(
      audits.map((row) => ({
        action: row.action,
        actorId: row.actorId === null ? null : String(row.actorId),
        actorRole: row.actorRole,
        entityType: row.entityType,
        newValues: row.newValues,
        previousValues: row.previousValues,
        reason: row.reason,
      }))
    ).toStrictEqual([
      {
        action: "verification.claim",
        actorId: first.userId,
        actorRole: "auditor",
        entityType: "verification_request",
        newValues: {
          outcome: "done",
          ownerId: first.userId,
          status: "reviewing",
        },
        previousValues: { ownerId: null, status: "submitted" },
        reason: null,
      },
      {
        action: "verification.reassign",
        actorId: admin.userId,
        actorRole: "admin",
        entityType: "verification_request",
        newValues: {
          outcome: "done",
          ownerId: second.userId,
          status: "reviewing",
        },
        previousValues: { ownerId: first.userId, status: "reviewing" },
        reason: "Workload balance",
      },
      {
        action: "verification.release",
        actorId: null,
        actorRole: "system",
        entityType: "verification_request",
        newValues: {
          outcome: "done",
          ownerId: null,
          status: "submitted",
        },
        previousValues: { ownerId: second.userId, status: "reviewing" },
        reason: null,
      },
    ]);

    const events = await db.orm.public.VerificationEvent.where((x) =>
      x.action.in(["claim", "reassign", "release"])
    )
      .orderBy((x) => x.id.asc())
      .all();

    expect(
      events.map((row) => ({
        action: row.action,
        newValues: row.newValues,
        ownerId: row.ownerId === null ? null : String(row.ownerId),
        previousOwner:
          row.previousOwner === null ? null : String(row.previousOwner),
        previousValues: row.previousValues,
        reason: row.reason,
      }))
    ).toStrictEqual([
      {
        action: "claim",
        newValues: { ownerId: first.userId, status: "reviewing" },
        ownerId: first.userId,
        previousOwner: null,
        previousValues: { ownerId: null, status: "submitted" },
        reason: null,
      },
      {
        action: "reassign",
        newValues: { ownerId: second.userId, status: "reviewing" },
        ownerId: second.userId,
        previousOwner: first.userId,
        previousValues: { ownerId: first.userId, status: "reviewing" },
        reason: "Workload balance",
      },
      {
        action: "release",
        newValues: { ownerId: null, status: "submitted" },
        ownerId: null,
        previousOwner: second.userId,
        previousValues: { ownerId: second.userId, status: "reviewing" },
        reason: null,
      },
    ]);

    const notices = await db.orm.public.Notification.where({
      subjectSlug: reference,
    })
      .select(
        "body",
        "notificationType",
        "recipientId",
        "slug",
        "subjectSlug",
        "subjectType",
        "title"
      )
      .orderBy((x) => x.id.asc())
      .all();

    expect({
      bodies: notices.map((row) => row.body),
      recipientIds: sortedUnique(notices.map((row) => String(row.recipientId))),
      subjectTypes: sortedUnique(notices.map((row) => row.subjectType)),
      titles: notices.map((row) => row.title),
      types: sortedUnique(notices.map((row) => row.notificationType)),
    }).toStrictEqual({
      bodies: [reference, reference, reference, reference],
      recipientIds: sorted([first.userId, second.userId]),
      subjectTypes: ["verification_request"],
      titles: [
        "Verification request: claim",
        "Verification request: reassign",
        "Verification request: reassign",
        "Verification request: release",
      ],
      types: ["company_verification"],
    });

    const jobs = await db.orm.public.Job.where((x) =>
      x.subjectSlug.in(notices.map((row) => row.slug))
    )
      .where({ subjectType: "notification" })
      .all();

    expect({
      count: jobs.length,
      ids: jobs
        .map((row) => row.idempotencyKey)
        .every((key) => key?.startsWith("notification:") === true),
      statuses: sortedUnique(jobs.map((row) => row.status)),
      types: sortedUnique(jobs.map((row) => row.jobType)),
    }).toStrictEqual({
      count: 4,
      ids: true,
      statuses: ["pending"],
      types: ["email_notification"],
    });
  });
});
