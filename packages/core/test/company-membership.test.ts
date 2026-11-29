import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { deliverNoticeOutbox } from "../src/modules/notifications/notifications.public";
import {
  decideMembership,
  listCompanyPlacements,
  listOwnMemberships,
  requestMembership,
} from "../src/modules/organizations/organizations.public";
import { withTestDatabase } from "./harness/database";
import type { TestSuite } from "./harness/database";
import { seedMinimum, uniqueSlug } from "./harness/fixtures";
import { createActor } from "./harness/recruitment-fixtures";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const messageOf = <A, E extends { message: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.message,
      onSuccess: () => "done",
    })
  );

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

const seedCompany = async (suite: TestSuite, name = unique("Company")) => {
  const { db } = suite;
  const school = await seedMinimum(db);
  const company = await db.company.create({
    data: {
      slug: uniqueSlug("company"),
      address: `${unique("address")} Street, Cebu City`,
      contactEmail: `${unique("contact")}@test.local`,
      contactName: "Casey Contact",
      createdById: school.adminActor.userId,
      id: unique("company"),
      industry: "Construction",
      name,
      status: "approved",
    },
    select: { id: true, name: true },
  });
  return { company, school };
};

const seedEmployer = (
  suite: TestSuite,
  companyId: string,
  name = "Eve Employer"
) =>
  createActor(suite.db, {
    name,
    role: UserRole.EMPLOYER,
    scopeId: companyId,
    scopeType: RoleScope.COMPANY,
  });

const adminNotices = async (suite: TestSuite, template: string) => {
  await suite.run(deliverNoticeOutbox({ now: new Date(Date.now() + 60_000) }));
  return suite.db.notification.findMany({
    orderBy: { createdAt: "asc" },
    select: { payload: true, relatedId: true, relatedType: true, userId: true },
    where: { template },
  });
};

const variablesOf = (row: { payload: unknown }): Record<string, string> => {
  const payload = row.payload as { variables?: Record<string, string> } | null;
  return payload?.variables ?? {};
};

describe("membership request", () => {
  it("queues one admin notice and refuses a duplicate request", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { company } = await seedCompany(suite);
      const employer = await seedEmployer(suite, company.id);

      const row = await run(
        requestMembership({
          actor: employer,
          actorName: "Eve Employer",
          companyId: company.id,
        })
      );

      expect(row.status).toBe("pending");
      expect(row.companyName).toBe(company.name);
      expect(row.userName).toBe("Eve Employer");
      expect(await db.companyMembership.count()).toBe(1);
      const audits = await db.auditEvent.findMany({
        select: { action: true, actorId: true },
        where: { targetType: "membership" },
      });
      expect(audits).toEqual([
        { action: "membership.request", actorId: employer.userId },
      ]);
      const notices = await adminNotices(suite, "admin_membership_request");
      expect(notices).toHaveLength(1);
      expect(notices[0]?.relatedId).toBe(row.id);
      expect(notices[0]?.relatedType).toBe("membership");
      expect(variablesOf(notices[0] ?? { payload: null })).toEqual({
        company: company.name,
        employer: "Eve Employer",
      });

      const duplicate = await run(
        messageOf(
          requestMembership({
            actor: employer,
            actorName: "Eve Employer",
            companyId: company.id,
          })
        )
      );

      expect(duplicate).toBe(
        "A membership request for this company already waits for the Admin."
      );
      expect(await db.companyMembership.count()).toBe(1);
    }));

  it("answers an active membership without a new row", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { company } = await seedCompany(suite);
      const employer = await seedEmployer(suite, company.id);
      await db.companyMembership.create({
        data: {
          companyId: company.id,
          decidedAt: new Date(),
          decidedById: "admin-1",
          status: "active",
          userId: employer.userId,
        },
      });

      const row = await run(
        requestMembership({ actor: employer, companyId: company.id })
      );

      expect(row.status).toBe("active");
      expect(await db.companyMembership.count()).toBe(1);
      expect(
        await db.auditEvent.count({ where: { action: "membership.request" } })
      ).toBe(0);
      expect(await db.outboxEvent.count()).toBe(0);
    }));

  it("lets the Admin decide a waiting request", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { company, school } = await seedCompany(suite);
      const employer = await seedEmployer(suite, company.id);
      const requested = await run(
        requestMembership({
          actor: employer,
          actorName: "Eve Employer",
          companyId: company.id,
        })
      );

      const decided = await run(
        decideMembership({
          actor: school.adminActor,
          decision: "approve",
          membershipId: requested.id,
          reason: "",
        })
      );

      expect(decided.status).toBe("active");
      const own = await run(listOwnMemberships({ actor: employer }));
      expect(own.map((row) => row.id)).toEqual([requested.id]);
      expect(own[0]?.status).toBe("active");
      const audits = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        select: { action: true },
        where: { targetType: "membership" },
      });
      expect(audits.map((row) => row.action)).toEqual([
        "membership.request",
        "membership.decide",
      ]);
    }));

  it("keeps a non-employer and a stranger out", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { company, school } = await seedCompany(suite);
      const deactivated = await seedEmployer(suite, company.id, "Dana Gone");
      await db.user.update({
        data: { deactivatedAt: new Date(), state: "deactivated" },
        where: { id: deactivated.userId },
      });

      const auditor = await run(
        codeOf(
          requestMembership({
            actor: school.auditorActor,
            companyId: company.id,
          })
        )
      );
      const closed = await run(
        codeOf(requestMembership({ actor: deactivated, companyId: company.id }))
      );

      expect(auditor).toBe("FORBIDDEN");
      expect(closed).toBe("FORBIDDEN");
      expect(await db.companyMembership.count()).toBe(0);
    }));
});

describe("company placements", () => {
  it("shows the own company rows with the narrow fields", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { company, school } = await seedCompany(suite);
      const other = await seedCompany(suite);
      const employer = await seedEmployer(suite, company.id);
      await db.companyMembership.create({
        data: {
          companyId: company.id,
          status: "active",
          userId: employer.userId,
        },
      });
      // The employer holds one own company and no access to the other one.
      const studentId = "12345003";
      await db.user.create({
        data: {
          email: `student-${studentId}@test.local`,
          emailVerified: true,
          id: `student-${studentId}`,
          name: "Sam Student",
          state: "active",
        },
      });
      const profile = await db.studentProfile.create({
        data: {
          email: `student-${studentId}@test.local`,
          firstName: "Sam",
          lastName: "Student",
          programId: school.programId,
          studentId,
          userId: `student-${studentId}`,
          yearLevel: 4,
        },
        select: { id: true },
      });
      const enrollment = await db.courseEnrollment.create({
        data: {
          profileId: profile.id,
          sectionCourseId: school.sectionCourseId,
          termId: school.termId,
        },
        select: { id: true },
      });
      const ownClearance = await db.placementClearance.create({
        data: {
          adviserId: school.adviserActor.userId,
          companyId: company.id,
          enrollmentId: enrollment.id,
          status: "cleared",
        },
        select: { id: true },
      });
      const otherClearance = await db.placementClearance.create({
        data: {
          adviserId: school.adviserActor.userId,
          companyId: other.company.id,
          enrollmentId: enrollment.id,
          status: "cleared",
        },
        select: { id: true },
      });
      const own = await db.placement.create({
        data: {
          adviserId: school.adviserActor.userId,
          clearanceId: ownClearance.id,
          companyId: company.id,
          companyName: company.name,
          courseHours: null,
          endsAt: new Date(Date.now() + 60 * 86_400_000),
          profileId: profile.id,
          programId: school.programId,
          sectionCourseCode: "BSCE3A",
          sectionCourseId: school.sectionCourseId,
          startsAt: new Date(Date.now() - 30 * 86_400_000),
          status: "active",
          studentName: "Sam Student",
          supervisorName: "Robin Supervisor",
          termId: school.termId,
        },
        select: { id: true },
      });
      // A second student hosts at the other company.
      const otherStudentId = "12345004";
      await db.user.create({
        data: {
          email: `student-${otherStudentId}@test.local`,
          emailVerified: true,
          id: `student-${otherStudentId}`,
          name: "Other Student",
          state: "active",
        },
      });
      const otherProfile = await db.studentProfile.create({
        data: {
          email: `student-${otherStudentId}@test.local`,
          firstName: "Other",
          lastName: "Student",
          programId: school.programId,
          studentId: otherStudentId,
          userId: `student-${otherStudentId}`,
          yearLevel: 3,
        },
        select: { id: true },
      });
      await db.placement.create({
        data: {
          adviserId: school.adviserActor.userId,
          clearanceId: otherClearance.id,
          companyId: other.company.id,
          companyName: other.company.name,
          courseHours: null,
          endsAt: new Date(Date.now() + 60 * 86_400_000),
          profileId: otherProfile.id,
          programId: school.programId,
          sectionCourseCode: "BSCE3A",
          sectionCourseId: school.sectionCourseId,
          startsAt: new Date(Date.now() - 20 * 86_400_000),
          status: "active",
          studentName: "Sam Student",
          supervisorName: "Robin Sem",
          termId: school.termId,
        },
        select: { id: true },
      });

      const rows = await run(
        listCompanyPlacements({ actor: employer, search: "" })
      );

      expect(rows.map((row) => row.id)).toEqual([own.id]);
      expect(rows[0]).toEqual({
        companyName: company.name,
        endsAt: expect.any(String),
        id: own.id,
        programCode: "BSCE",
        startedAt: expect.any(String),
        status: "active",
        studentName: "Sam Student",
        supervisorName: "Robin Supervisor",
        yearLevel: 4,
      });
      expect(Object.keys(rows[0] ?? {}).toSorted()).toEqual([
        "companyName",
        "endsAt",
        "id",
        "programCode",
        "startedAt",
        "status",
        "studentName",
        "supervisorName",
        "yearLevel",
      ]);
      const searched = await run(
        listCompanyPlacements({ actor: employer, search: "Nobody" })
      );
      expect(searched).toHaveLength(0);
    }));

  it("refuses another company and writes a denial row", () =>
    withTestDatabase(async (suite) => {
      const { db, run } = suite;
      const { school } = await seedCompany(suite);
      const other = await seedCompany(suite);
      const employer = await seedEmployer(suite, other.company.id);

      const refused = await run(
        codeOf(listCompanyPlacements({ actor: employer, search: "" }))
      );
      const auditor = await run(
        codeOf(
          listCompanyPlacements({ actor: school.auditorActor, search: "" })
        )
      );

      expect(refused).toBe("FORBIDDEN");
      expect(auditor).toBe("FORBIDDEN");
      const denials = await db.auditEvent.findMany({
        select: { action: true, actorId: true, outcome: true, reason: true },
        where: { action: "placement.read", outcome: "denied" },
      });
      expect(denials).toEqual([
        {
          action: "placement.read",
          actorId: employer.userId,
          outcome: "denied",
          reason: "out of scope",
        },
        {
          action: "placement.read",
          actorId: school.auditorActor.userId,
          outcome: "denied",
          reason: "no permission",
        },
      ]);
      expect(await db.placement.count()).toBe(0);
    }));
});
