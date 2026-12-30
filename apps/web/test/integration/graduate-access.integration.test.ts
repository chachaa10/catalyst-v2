import {
  authorize,
  deactivateExpiredGraduates,
  getActor,
} from "@catalyst-v2/core/identity";
import {
  missingGraduationDates,
  verifyGraduationDate,
} from "@catalyst-v2/core/students";
import { Effect } from "effect";
import { TestClock } from "effect/testing";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, seedAdmin, withTestDatabase } from "./harness";

const atTime = <A, E, R>(now: Date, effect: Effect.Effect<A, E, R>) =>
  TestClock.setTime(now.getTime()).pipe(
    Effect.andThen(effect),
    Effect.provide(TestClock.layer())
  );

describe("Graduate access", () => {
  afterAll(closeTestDatabase);

  it("expires a graduate at Manila midnight on the last day of February once and preserves history", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const seed = await seedAdmin(db);
      const institutionId = BigInt(seed.institutionId);

      const student = await db.orm.public.User.create({
        institutionId,
        slug: "graduate",
        name: "Grace Diaz",
        givenName: "Grace",
        surname: "Diaz",
        email: "graduate@test.local",
        role: "student",
        status: "active",
        emailVerified: true,
      });

      const program = await db.orm.public.Program.create({
        institutionId,
        slug: "graduate-program",
        name: "Graduate Program",
        abbreviation: "GRAD",
        totalYearLevels: 4,
        ojtStartYear: 4,
      });

      const term = await db.orm.public.AcademicTerm.create({
        institutionId,
        slug: "closed-term",
        code: "closed-term",
        name: "Closed term",
        academicYear: "2023-2024",
        semester: "first",
        startDate: "2023-08-01",
        endDate: "2023-12-01",
        status: "closed",
      });

      const enrollment = await db.orm.public.Enrollment.create({
        studentId: student.id,
        programId: program.id,
        termId: term.id,
        slug: "graduate-enrollment",
        yearLevel: 4,
        status: "enrolled",
      });

      await db.orm.public.Session.create({
        userId: student.id,
        token: "graduate-session",
        expiresAt: new Date("2040-01-01"),
      });
      const before = new Date("2032-02-28T15:59:59.999Z");
      const cutoff = new Date("2032-02-28T16:00:00Z");
      const closed = await run(deactivateExpiredGraduates(cutoff));
      const where = { id: enrollment.id };

      await db.orm.public.Enrollment
            .where(where)
            .updateFirst({ status: "graduated" });

      const missing = await run(missingGraduationDates(seed.actor));
      expect(missing.map((row) => row.slug)).toStrictEqual([enrollment.slug]);
      await run(
        atTime(
          before,
          verifyGraduationDate({
            actor: seed.actor,
            slug: enrollment.slug,
            date: "2031-08-31",
            verified: true,
          })
        )
      );
      const graduated = await db.orm.public.Enrollment.firstOrThrow();
      const resolveActor = getActor({ userId: String(student.id) });
      const actor = await run(atTime(before, resolveActor));
      const expired = await run(atTime(cutoff, resolveActor));

      if (!actor) {
        throw new Error("Expected graduate access.");
      }

      const denial = await run(
        atTime(
          before,
          Effect.flip(
            authorize({
              actor,
              resource: "application",
              action: "create",
              targetType: "application",
            })
          )
        )
      );

      const allowed = await run(
        atTime(
          before,
          authorize({
            actor,
            resource: "document",
            action: "download",
            targetType: "document",
          })
        )
      );

      const early = await run(deactivateExpiredGraduates(before));

      const sessions = await db.orm.public.Session.where({ userId: student.id })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const changed = await run(deactivateExpiredGraduates(cutoff));
      const repeated = await run(deactivateExpiredGraduates(cutoff));
      const after = await run(getActor({ userId: actor.userId }));
      const revoked = await db.orm.public.Session.where({ userId: student.id })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const audits = await db.orm.public.AuditLog.where({
        entityId: student.id,
        action: "student.graduate_deactivated",
      })
        .aggregate((a) => ({ total: a.count() }))
        .then((r) => r.total);

      const history = await db.orm.public.Enrollment.firstOrThrow();

      expect({
        expired,
        closed,
        early,
        sessions,
        changed,
        repeated,
        after,
        revoked,
        audits,
      }).toStrictEqual({
        expired: null,
        closed: 0,
        early: 0,
        sessions: 1,
        changed: 1,
        repeated: 0,
        after: null,
        revoked: 0,
        audits: 1,
      });
      expect({
        limited: actor.graduated,
        denied: denial._tag,
        allowed,
      }).toStrictEqual({
        limited: true,
        denied: "IdentityForbiddenError",
        allowed: "document:download",
      });
      expect(history).toStrictEqual(graduated);
    });
  });
});
