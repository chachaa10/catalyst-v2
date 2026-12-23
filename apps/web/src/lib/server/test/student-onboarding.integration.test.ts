import type { AppServices } from "@catalyst-v2/core/layers";
import {
  completeStudentOnboarding,
  saveStudentPersonal,
  readStudentProfile,
} from "@catalyst-v2/core/students";
import {
  closeTestDatabase,
  outcomeOf,
  withTestDatabase,
} from "@test/integration/harness";
import type { Effect } from "effect";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

type ServerRun = <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;

const harness = vi.hoisted<{ run: ServerRun | undefined }>(() => ({
  run: undefined,
}));

vi.mock(import("#lib/server/effect-result.server.ts"), () => ({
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

const { savePersonalFromForm } =
  await import("@/lib/server/student/account/profile.server.ts");

const { finishOnboardingFromForm, saveOnboardingPersonalFromForm } =
  await import("@/lib/server/student/onboarding/onboarding.server.ts");

describe("Student onboarding", () => {
  afterAll(async () => {
    harness.run = undefined;
    await closeTestDatabase();
  });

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

  it("requires a phone number before finishing onboarding", async () => {
    await withTestDatabase(async ({ db, run }) => {
      harness.run = run;

      const institution = await db.institution.create({
        data: { name: "School", slug: "school" },
      });

      const user = await db.user.create({
        data: {
          birthday: new Date("2003-04-05"),
          email: "phone.student@test.local",
          gender: "Female",
          givenName: "Mika",
          institutionId: institution.id,
          name: "Mika Records",
          role: "student",
          slug: "mika-phone",
          status: "active",
          surname: "Records",
        },
      });

      await db.studentProfile.create({
        data: { studentId: "20260090", userId: user.id },
      });

      const actor = {
        assignmentId: user.slug,
        role: "student",
        scopeId: institution.slug,
        scopeType: "institution",
        userId: String(user.id),
      } as const;

      const blocked = await finishOnboardingFromForm({ actor });

      expect(blocked.ok).toBeFalsy();

      if (blocked.ok) {
        throw new Error("Expected onboarding to require a phone number.");
      }

      expect({
        failure: blocked.failure,
        status: blocked.status,
      }).toMatchObject({
        failure: {
          fieldErrors: {
            phoneNumber: "Enter your phone number before finishing onboarding.",
          },
          intent: "finish",
        },
        status: 400,
      });

      const missing = new FormData();

      const emptyPhone = await saveOnboardingPersonalFromForm({
        actor,
        formData: missing,
      });

      expect(emptyPhone.ok).toBeFalsy();

      if (emptyPhone.ok) {
        throw new Error(
          "Expected the personal step to require a phone number."
        );
      }

      expect(emptyPhone.failure.fieldErrors).toMatchObject({
        phoneNumber: "Enter your phone number.",
      });

      missing.set("phoneNumber", "09171234567");

      const saved = await saveOnboardingPersonalFromForm({
        actor,
        formData: missing,
      });

      const finished = await finishOnboardingFromForm({ actor });

      expect({ finished, saved: saved.ok }).toMatchObject({
        finished: { ok: true },
        saved: true,
      });
    });
  });

  it("protects identity fields after the one-time collection", async () => {
    await withTestDatabase(async ({ db, run }) => {
      harness.run = run;

      const institution = await db.institution.create({
        data: { name: "School", slug: "school" },
      });

      const user = await db.user.create({
        data: {
          email: "protected.student@test.local",
          givenName: "Mika",
          institutionId: institution.id,
          name: "Mika Records",
          role: "student",
          slug: "mika-protected",
          status: "active",
          surname: "Records",
        },
      });

      await db.studentProfile.create({
        data: { studentId: "20260091", userId: user.id },
      });

      const actor = {
        assignmentId: user.slug,
        role: "student",
        scopeId: institution.slug,
        scopeType: "institution",
        userId: String(user.id),
      } as const;

      const initial = new FormData();

      initial.set("birthday", "2003-04-05");
      initial.set("gender", "Female");
      initial.set("phoneNumber", "09171234567");

      await expect(
        saveOnboardingPersonalFromForm({ actor, formData: initial })
      ).resolves.toMatchObject({ ok: true });

      const profileEdit = new FormData();

      profileEdit.set("birthday", "2001-01-01");
      profileEdit.set("email", "changed@test.local");
      profileEdit.set("gender", "Male");
      profileEdit.set("givenName", "Changed");
      profileEdit.set("phoneNumber", "09171234567");
      profileEdit.set("studentId", "20260099");

      const blocked = await savePersonalFromForm({
        actor,
        formData: profileEdit,
        includeBio: true,
        intent: "personal",
      });

      if (blocked.ok) {
        throw new Error("Expected protected fields to be rejected.");
      }

      expect({
        error: blocked.failure.error,
        status: blocked.status,
      }).toStrictEqual({
        error:
          "Protected fields cannot be edited here. Send a correction request to Admin to change them.",
        status: 400,
      });

      const forged = new FormData();

      forged.set("birthday", "2001-01-01");
      forged.set("gender", "Male");
      forged.set("phoneNumber", "09171234567");

      await expect(
        saveOnboardingPersonalFromForm({ actor, formData: forged })
      ).resolves.toMatchObject({ ok: true });

      const stored = await run(readStudentProfile({ actor }));

      expect(stored).toMatchObject({
        birthday: "2003-04-05",
        gender: "Female",
        legalName: "Mika Records",
        phoneNumber: "09171234567",
        studentId: "20260091",
      });
      await expect(
        db.user.findUniqueOrThrow({ where: { id: user.id } })
      ).resolves.toMatchObject({
        email: "protected.student@test.local",
      });
    });
  });
});
