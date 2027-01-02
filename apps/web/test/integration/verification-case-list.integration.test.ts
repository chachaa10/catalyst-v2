import type { Actor } from "@catalyst-v2/core/identity";
import { getCase, listCases } from "@catalyst-v2/core/verification";
import type { Database } from "@catalyst-v2/db";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

const seedAuditor = async (
  db: Database,
  institutionId: bigint,
  input: { name: string; slug: string }
) =>
  await db.orm.public.User.create({
    email: `${input.slug}@test.local`,
    givenName: input.name.split(" ")[0] ?? input.name,
    institutionId,
    name: input.name,
    role: "auditor",
    slug: input.slug,
    status: "active",
    surname: "Manager",
  });

const seedCase = async (
  db: Database,
  institutionId: bigint,
  input: {
    assignedManagerId?: bigint | null;
    createdAt: string;
    name: string;
    slug: string;
    status: "draft" | "pending_verification" | "needs_revision" | "rejected";
  }
) =>
  await db.orm.public.Company.create({
    address: "1 Case Street, Taguig",
    assignedManagerId: input.assignedManagerId ?? null,
    contactEmail: "hr@example.test",
    contactPhone: "+63 2 555 0100",
    createdAt: new Date(input.createdAt),
    industry: "Technology",
    institutionId,
    registeredName: input.name,
    slug: input.slug,
    source: "employer_registered",
    status: input.status,
  });

const actorFor = (user: { id: bigint; slug: string }, institutionId: string) =>
  ({
    assignmentId: user.slug,
    role: "auditor",
    scopeId: institutionId,
    scopeType: "institution",
    userId: String(user.id),
  }) satisfies Actor;

describe("verification case list reviewer attribution", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("attributes assigned and latest reviewers and filters by manager visibility", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const institution = BigInt(institutionId);

      const first = await seedAuditor(db, institution, {
        name: "First Manager",
        slug: "first-case-manager",
      });

      const second = await seedAuditor(db, institution, {
        name: "Second Manager",
        slug: "second-case-manager",
      });

      const firstActor = actorFor(first, institutionId);
      const secondActor = actorFor(second, institutionId);

      const assigned = await seedCase(db, institution, {
        assignedManagerId: second.id,
        createdAt: "2026-01-01T00:00:00.000Z",
        name: "Attribution Assigned",
        slug: "attribution-assigned",
        status: "pending_verification",
      });

      await db.orm.public.CompanyVerificationReview.create({
        companyId: assigned.id,
        createdAt: new Date("2026-02-01T00:00:00.000Z"),
        decision: "revision_requested",
        newStatus: "pending_verification",
        reviewerId: first.id,
        slug: "attribution-assigned-review",
      });

      const latest = await seedCase(db, institution, {
        createdAt: "2026-01-02T00:00:00.000Z",
        name: "Attribution Latest",
        slug: "attribution-latest",
        status: "needs_revision",
      });

      await db.orm.public.CompanyVerificationReview.create({
        companyId: latest.id,
        createdAt: new Date("2026-01-03T00:00:00.000Z"),
        decision: "approved",
        newStatus: "verified",
        reviewerId: first.id,
        slug: "attribution-latest-review-old",
      });

      await db.orm.public.CompanyVerificationReview.create({
        companyId: latest.id,
        createdAt: new Date("2026-02-03T00:00:00.000Z"),
        decision: "approved",
        newStatus: "verified",
        reviewerId: second.id,
        slug: "attribution-latest-review-new",
      });

      await seedCase(db, institution, {
        createdAt: "2026-01-03T00:00:00.000Z",
        name: "Attribution Unassigned",
        slug: "attribution-unassigned",
        status: "pending_verification",
      });

      await seedCase(db, institution, {
        createdAt: "2026-01-04T00:00:00.000Z",
        name: "Attribution Unassigned Closed",
        slug: "attribution-unassigned-closed",
        status: "rejected",
      });

      await seedCase(db, institution, {
        createdAt: "2026-01-05T00:00:00.000Z",
        name: "Attribution Unassigned Draft",
        slug: "attribution-unassigned-draft",
        status: "draft",
      });

      const firstList = await run(
        listCases({
          actor: firstActor,
          search: "Attribution",
        })
      );

      const secondList = await run(
        listCases({
          actor: secondActor,
          search: "Attribution",
        })
      );

      const summary = (rows: typeof firstList) =>
        rows.map((row) => ({
          companyManagerId: row.company_managerId,
          companyManagerName: row.company_managerName,
          id: row.id,
        }));

      const latestAsSecond = await run(
        getCase({ actor: secondActor, caseId: "attribution-latest" })
      );

      const assignedAsSecond = await run(
        getCase({ actor: secondActor, caseId: "attribution-assigned" })
      );

      const latestAsFirst = await run(
        outcomeOf(getCase({ actor: firstActor, caseId: "attribution-latest" }))
      );

      const unassignedClosedAsSecond = await run(
        outcomeOf(
          getCase({
            actor: secondActor,
            caseId: "attribution-unassigned-closed",
          })
        )
      );

      expect({
        assignedAsSecond: {
          companyManagerId: assignedAsSecond.company_managerId,
          companyManagerName: assignedAsSecond.company_managerName,
          id: assignedAsSecond.id,
        },
        firstRows: summary(firstList),
        latestAsFirst,
        latestAsSecond: {
          companyManagerId: latestAsSecond.company_managerId,
          companyManagerName: latestAsSecond.company_managerName,
          id: latestAsSecond.id,
        },
        secondRows: summary(secondList),
        unassignedClosedAsSecond,
      }).toStrictEqual({
        assignedAsSecond: {
          companyManagerId: String(second.id),
          companyManagerName: "Second Manager",
          id: "attribution-assigned",
        },
        firstRows: [
          {
            companyManagerId: null,
            companyManagerName: null,
            id: "attribution-unassigned-draft",
          },
          {
            companyManagerId: null,
            companyManagerName: null,
            id: "attribution-unassigned",
          },
        ],
        latestAsFirst: {
          code: "NOT_FOUND",
          message: "Case not found.",
        },
        latestAsSecond: {
          companyManagerId: String(second.id),
          companyManagerName: "Second Manager",
          id: "attribution-latest",
        },
        secondRows: [
          {
            companyManagerId: null,
            companyManagerName: null,
            id: "attribution-unassigned-draft",
          },
          {
            companyManagerId: null,
            companyManagerName: null,
            id: "attribution-unassigned",
          },
          {
            companyManagerId: String(second.id),
            companyManagerName: "Second Manager",
            id: "attribution-latest",
          },
          {
            companyManagerId: String(second.id),
            companyManagerName: "Second Manager",
            id: "attribution-assigned",
          },
        ],
        unassignedClosedAsSecond: {
          code: "NOT_FOUND",
          message: "Case not found.",
        },
      });
    });
  });
});
