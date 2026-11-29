/**
 * A student reads only a published posting for the own program in the active
 * term, whether the list or one id answers the read.
 */
import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  getPosting,
  listPostingPrograms,
} from "../src/modules/internships/internships.public";
import { seedEmployer } from "./harness/companies-fixtures";
import { withTestDatabase } from "./harness/database";
import { uniqueSlug } from "./harness/fixtures";
import { createActor } from "./harness/recruitment-fixtures";
import { seedApplicant } from "./harness/workflow-fixtures";

const codeOf = <A, E extends { code: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.match({
      onFailure: (error) => error.code,
      onSuccess: () => "done",
    })
  );

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/** One published posting in another program of the same school. */
const seedForeignPosting = async (
  db: Database,
  seed: {
    adminActor: { userId: string };
    institutionId: string;
    termId: string;
  }
) => {
  const programId = unique("program");
  await db.program.create({
    data: {
      code: unique("BS"),
      id: programId,
      institutionId: seed.institutionId,
      name: "BS Information Systems",
      ojtStartYear: 3,
    },
  });
  const companyId = unique("company");
  await db.company.create({
    data: {
      slug: uniqueSlug("company"),
      address: "1 Other Street",
      contactEmail: `${companyId}@test.local`,
      contactName: "Other Contact",
      createdById: seed.adminActor.userId,
      id: companyId,
      industry: "Information technology",
      name: unique("Other Company"),
      status: "approved",
    },
  });
  const posting = await db.posting.create({
    data: {
      slug: uniqueSlug("posting"),
      applicationDeadline: new Date(Date.now() + 14 * 86_400_000),
      companyId,
      createdById: seed.adminActor.userId,
      description: "Support the internal systems team.",
      endsAt: new Date(Date.now() + 200 * 86_400_000),
      location: "Cebu City",
      programId,
      slots: 1,
      startsAt: new Date(),
      status: "published",
      termId: seed.termId,
      title: "Systems intern",
      workMode: "onsite",
    },
    select: { id: true },
  });
  return { companyId, postingId: posting.id, programId };
};

describe("a posting read", () => {
  it("lists the programs for an employer that may post", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);
      const employer = await seedEmployer(db, seed.companyId);

      const programs = await run(
        listPostingPrograms({ actor: employer.actor })
      );

      expect(programs.some((row) => row.id === seed.programId)).toBe(true);
      expect(programs.every((row) => row.code.length > 0)).toBe(true);
    }));

  it("refuses the program list for a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);

      const outcome = await run(
        listPostingPrograms({ actor: seed.student }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    }));

  it("shows the posting to the hiring employer", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);
      const employer = await seedEmployer(db, seed.companyId);

      const posting = await run(
        getPosting({ actor: employer.actor, postingId: seed.postingId })
      );

      expect(posting.id).toBe(seed.postingId);
      expect(posting.companyId).toBe(seed.companyId);
    }));

  it("refuses the posting to another employer", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);
      const other = await createActor(db, {
        name: "Other Employer",
        role: UserRole.EMPLOYER,
        scopeId: unique("company"),
        scopeType: RoleScope.COMPANY,
      });

      const outcome = await run(
        getPosting({ actor: other, postingId: seed.postingId }).pipe(codeOf)
      );

      expect(outcome).toBe("FORBIDDEN");
    }));

  it("shows the posting to a student in its program", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);

      const posting = await run(
        getPosting({ actor: seed.student, postingId: seed.postingId })
      );

      expect(posting.id).toBe(seed.postingId);
    }));

  it("hides another program's posting from a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);
      const foreign = await seedForeignPosting(db, seed);

      const outcome = await run(
        getPosting({ actor: seed.student, postingId: foreign.postingId }).pipe(
          codeOf
        )
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("hides a draft posting of the own program from a student", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);
      const draft = await db.posting.create({
        data: {
          slug: uniqueSlug("posting"),
          applicationDeadline: new Date(Date.now() + 14 * 86_400_000),
          companyId: seed.companyId,
          createdById: seed.adminActor.userId,
          description: "A draft that no student may read yet.",
          endsAt: new Date(Date.now() + 200 * 86_400_000),
          location: "Cebu City",
          programId: seed.programId,
          slots: 1,
          startsAt: new Date(),
          status: "draft",
          termId: seed.termId,
          title: "Draft intern",
          workMode: "onsite",
        },
        select: { id: true },
      });

      const outcome = await run(
        getPosting({ actor: seed.student, postingId: draft.id }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));

  it("answers not found for an unknown posting", () =>
    withTestDatabase(async ({ db, run }) => {
      const seed = await seedApplicant(db);

      const outcome = await run(
        getPosting({
          actor: seed.student,
          postingId: crypto.randomUUID(),
        }).pipe(codeOf)
      );

      expect(outcome).toBe("NOT_FOUND");
    }));
});
