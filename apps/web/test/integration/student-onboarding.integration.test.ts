import {
  completeStudentOnboarding,
  saveStudentPersonal,
  readStudentProfile,
} from "@catalyst-v2/core/students";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { closeTestDatabase, outcomeOf, withTestDatabase } from "./harness";

describe("Student onboarding", () => {
  afterAll(closeTestDatabase);

  it("requires missing identity fields even when the student has a phone", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const institution = await db.institution.create({
        data: { name: "School", slug: "school" },
      });

      const user = await db.user.create({
        data: {
          email: "student@test.local",
          givenName: "Mika",
          institutionId: institution.id,
          name: "Mika Records",
          role: "student",
          slug: "mika",
          status: "active",
          surname: "Records",
          phoneNumber: "09171234567",
        },
      });

      await db.studentProfile.create({
        data: { studentId: "20260089", userId: user.id },
      });

      const actor = {
        assignmentId: user.slug,
        role: "student",
        scopeId: institution.slug,
        scopeType: "institution",
        userId: String(user.id),
      } as const;

      const before = await run(outcomeOf(completeStudentOnboarding({ actor })));

      expect(before.code).toBe("VALIDATION");

      const personal = {
        actor,
        address: "",
        phoneNumber: "09171234567",
        postalCode: "",
        birthday: "2003-04-05",
        gender: "Female",
      };

      await run(saveStudentPersonal(personal));
      const after = await run(outcomeOf(completeStudentOnboarding({ actor })));

      expect(after.code).toBe("ok");
      await run(
        saveStudentPersonal({
          ...personal,
          birthday: "2001-01-01",
          gender: "Male",
        })
      );

      const profile = await run(readStudentProfile({ actor }));

      expect(profile).toMatchObject({
        birthday: "2003-04-05",
        gender: "Female",
      });
    });
  });
});
