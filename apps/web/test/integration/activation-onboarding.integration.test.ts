import { createAuth } from "@catalyst-v2/auth";
import {
  acknowledgeTerms,
  activateInvitation,
  dispatchInvitation,
  inviteStaff,
  termsAcknowledgement,
} from "@catalyst-v2/core/identity";
import type { AppServices } from "@catalyst-v2/core/layers";
import type { Database } from "@catalyst-v2/db";
import { isRedirect } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Effect } from "effect";
import { createRequestLogger } from "evlog";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

import { testTracing } from "#lib/server/test/tracing.ts";

import {
  closeTestDatabase,
  outcomeOf,
  seedAdmin,
  withTestDatabase,
} from "./harness";

type ServerRun = <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;

interface Harness {
  auth: ReturnType<typeof createAuth> | undefined;
  db: Database | undefined;
  run: ServerRun | undefined;
}

const harness = vi.hoisted<Harness>(() => ({
  auth: undefined,
  db: undefined,
  run: undefined,
}));

const specifiers = vi.hoisted(() => ({
  effectResult: "#lib/server/effect-result.server.ts",
  services: "@/services",
}));

vi.mock(import(specifiers.services), () => ({
  get auth() {
    if (harness.auth === undefined) {
      throw new Error("Auth harness is not configured");
    }

    return harness.auth;
  },
  get db() {
    if (harness.db === undefined) {
      throw new Error("Database harness is not configured");
    }

    return harness.db;
  },
}));

vi.mock(import(specifiers.effectResult), () => ({
  runServerEffect: async <A, E>(effect: Effect.Effect<A, E, AppServices>) => {
    const { run } = harness;

    if (run === undefined) {
      throw new Error("Server effect harness is not configured");
    }

    try {
      return { ok: true as const, value: await run(effect) };
    } catch (error) {
      return { error, ok: false as const };
    }
  },
}));

const authConfig = {
  BETTER_AUTH_SECRET: "activation-onboarding-test-secret-000000000001",
  BETTER_AUTH_URL: "http://localhost:4173",
};

const { readOnboardingPage, saveOnboardingPersonalFromForm } =
  await import("@/lib/server/student/onboarding/onboarding.server.ts");

type SignUpAction =
  (typeof import("@/routes/(auth)/sign-up/company-representative/+page.server.ts"))["actions"]["default"];

const configureHarness = (
  db: Database,
  run: ServerRun,
  auth?: ReturnType<typeof createAuth>
) => {
  harness.auth = auth;
  harness.db = db;
  harness.run = run;
};

const clearHarness = () => {
  harness.auth = undefined;
  harness.db = undefined;
  harness.run = undefined;
};

const seedPolicies = async (
  db: Database,
  input: { createdAt: Date; effectiveAt: Date; version: string }
) => {
  const suffix = `${input.version}-${input.createdAt.getTime()}`;

  const [terms, privacy] = await Promise.all([
    db.orm.public.PolicyDocument.create({
      createdAt: input.createdAt,
      effectiveAt: input.effectiveAt,
      inlineBody: "These policy terms apply to every account.",
      isCurrent: true,
      policyType: "terms_and_conditions",
      slug: `terms-${suffix}`,
      title: `Terms ${input.version}`,
      version: input.version,
    }),
    db.orm.public.PolicyDocument.create({
      createdAt: input.createdAt,
      effectiveAt: input.effectiveAt,
      inlineBody: "These privacy terms apply to every account.",
      isCurrent: true,
      policyType: "data_privacy_notice",
      slug: `privacy-${suffix}`,
      title: `Privacy ${input.version}`,
      version: input.version,
    }),
  ]);

  return { privacy, terms };
};

const signUpRequest = () => {
  const form = new FormData();

  form.set("acceptTerms", "on");
  form.set("address", "12 Mabini Street, Cebu City");
  form.set("companyName", "Cebu Harbor Logistics");
  form.set("contactName", "Maria Santos");
  form.set("email", "maria.santos@cebuharbor.test");
  form.set("industry", "Logistics");
  form.set("password", "Harbor-Pass-123!");

  return new Request("http://localhost/sign-up/company-representative", {
    body: form,
    headers: { origin: "http://localhost" },
    method: "POST",
  });
};

const signUpEvent = (request: Request) => {
  const event: RequestEvent = {
    cookies: {
      delete() {},
      get: () => "",
      getAll: () => [],
      parse: () => ({ name: "", value: "" }),
      set() {},
      serialize: () => "",
    },
    fetch: globalThis.fetch,
    getClientAddress: () => "127.0.0.1",
    isDataRequest: false,
    isRemoteRequest: false,
    isSubRequest: false,
    locals: {
      log: createRequestLogger(),
      session: null,
    },
    params: {},
    platform: undefined,
    request,
    route: { id: "/(auth)/sign-up/company-representative" },
    setHeaders() {},
    tracing: testTracing,
    url: new URL(request.url),
  };

  return event;
};

const captureRedirect = async (run: () => ReturnType<SignUpAction>) => {
  try {
    await run();
  } catch (error) {
    return isRedirect(error)
      ? { location: error.location, status: error.status }
      : null;
  }

  return null;
};

const seedPendingStudent = async (db: Database, institutionId: string) => {
  const user = await db.orm.public.User.create({
    email: "activation.student@test.local",
    givenName: "Activation",
    institutionId: BigInt(institutionId),
    mustChangePassword: true,
    name: "Activation Student",
    role: "student",
    slug: "activation-student",
    status: "pending_activation",
    surname: "Student",
  });

  await db.orm.public.StudentProfile.create({
    studentId: "20261230",
    userId: user.id,
  });

  return user;
};

describe("Activation and onboarding", () => {
  afterAll(async () => {
    clearHarness();
    await closeTestDatabase();
  });

  it("dispatches a three-day student link, sets a permanent password and signs in", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const user = await seedPendingStudent(db, institutionId);

      await db.orm.public.Job.create({
        idempotencyKey: `activation:${String(user.id)}`,
        jobType: "email_notification",
        nextAttemptAt: null,
        subjectId: user.id,
        subjectType: "activation",
      });

      const now = new Date("2030-05-01T12:00:00.000Z");
      const sent: { expiresAt: Date; token: string }[] = [];

      const dispatched = await run(
        dispatchInvitation({
          now,
          secret: "activation-integration-secret",
          email: user.email,
          send: (message) =>
            Effect.sync(() => {
              sent.push(message);

              return "accepted" as const;
            }),
        })
      );

      const [message] = sent;

      if (message === undefined) {
        throw new Error("Missing activation message.");
      }

      expect({
        dispatched,
        expiresInMs: message.expiresAt.getTime() - now.getTime(),
        sentCount: sent.length,
      }).toStrictEqual({
        dispatched: "accepted",
        expiresInMs: 259_200_000,
        sentCount: 1,
      });
      await expect(
        db.orm.public.Account.where({ userId: user.id })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total)
      ).resolves.toBe(0);

      const credentials = {
        password: "Student-Permanent-123!",
        token: message.token,
      };

      const activated = await run(activateInvitation(credentials));
      const repeated = await run(activateInvitation(credentials));

      expect({ activated, repeated }).toStrictEqual({
        activated: true,
        repeated: false,
      });

      const stored = await db.orm.public.User.where({ id: user.id })
        .select(
          "emailVerified",
          "invitationTokenExpiresAt",
          "invitationTokenHash",
          "mustChangePassword",
          "status"
        )
        .firstOrThrow();

      expect(stored).toStrictEqual({
        emailVerified: true,
        invitationTokenExpiresAt: null,
        invitationTokenHash: null,
        mustChangePassword: false,
        status: "active",
      });

      const auth = createAuth(authConfig, db);

      const signedIn = await auth.api.signInEmail({
        body: { email: user.email, password: credentials.password },
        returnHeaders: true,
      });

      expect({
        email: signedIn.response.user.email,
        emailVerified: signedIn.response.user.emailVerified,
      }).toStrictEqual({
        email: user.email,
        emailVerified: true,
      });
    });
  });

  it("dispatches a three-day staff link and activates the staff account", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      await run(
        inviteStaff({
          actor,
          email: "activation.adviser@test.local",
          name: "Activation Adviser",
          role: "adviser",
        })
      );

      const now = new Date("2030-05-01T12:00:00.000Z");
      const sent: { expiresAt: Date; token: string }[] = [];

      const dispatched = await run(
        dispatchInvitation({
          now,
          secret: "staff-activation-integration-secret",
          send: (message) =>
            Effect.sync(() => {
              sent.push(message);

              return "accepted" as const;
            }),
        })
      );

      expect(dispatched).toBe("accepted");

      const [message] = sent;

      if (message === undefined) {
        throw new Error("Missing staff activation message.");
      }

      expect(message.expiresAt.getTime() - now.getTime()).toBe(259_200_000);
      await expect(
        run(
          activateInvitation({
            password: "Adviser-Permanent-123!",
            token: message.token,
          })
        )
      ).resolves.toBeTruthy();

      const stored = await db.orm.public.User.where({
        email: "activation.adviser@test.local",
      })
        .select("emailVerified", "mustChangePassword", "status")
        .firstOrThrow();

      expect(stored).toStrictEqual({
        emailVerified: true,
        mustChangePassword: false,
        status: "active",
      });
    });
  });

  it("registers a company representative end to end and records policy acceptance", async () => {
    await withTestDatabase(async ({ db, run }) => {
      await seedAdmin(db);

      const { privacy, terms } = await seedPolicies(db, {
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-02T00:00:00.000Z"),
        version: "1.0",
      });

      const auth = createAuth(
        {
          ...authConfig,
          sendEmail: async () => {
            await Promise.resolve();
          },
        },
        db
      );

      configureHarness(db, run, auth);

      const { actions: signUpActions } =
        await import("@/routes/(auth)/sign-up/company-representative/+page.server.ts");

      const request = signUpRequest();

      const redirect = await captureRedirect(
        async () => await signUpActions.default(signUpEvent(request))
      );

      expect(redirect).toStrictEqual({
        location: "/login?verify=1",
        status: 303,
      });

      const user = await db.orm.public.User.where({
        email: "maria.santos@cebuharbor.test",
      })
        .select(
          "emailVerified",
          "givenName",
          "id",
          "role",
          "status",
          "surname",
          "termsPolicyId"
        )
        .firstOrThrow();

      const company = await db.orm.public.Company.where({
        employerUserId: user.id,
      })
        .select(
          "address",
          "contactEmail",
          "employerUserId",
          "id",
          "industry",
          "registeredName",
          "source",
          "status"
        )
        .firstOrThrow();

      const representative = await db.orm.public.CompanyRepresentative.where({
        userId: user.id,
      })
        .select("companyId", "email", "fullName", "userId")
        .firstOrThrow();

      const policyAcceptance = await db.orm.public.PolicyAcceptance.where({
        privacyPolicyId: privacy.id,
        termsPolicyId: terms.id,
        userId: user.id,
      })
        .select("privacyPolicyId", "termsPolicyId")
        .first();

      const account = await db.orm.public.Account.where({
        providerId: "credential",
        userId: user.id,
      })
        .select("providerId")
        .first();

      expect({
        account,
        company: {
          address: company.address,
          contactEmail: company.contactEmail,
          employerUserId: company.employerUserId,
          industry: company.industry,
          registeredName: company.registeredName,
          source: company.source,
          status: company.status,
        },
        policyAcceptance,
        representative,
        user: {
          emailVerified: user.emailVerified,
          givenName: user.givenName,
          role: user.role,
          status: user.status,
          surname: user.surname,
          termsPolicyId: user.termsPolicyId,
        },
      }).toStrictEqual({
        account: { providerId: "credential" },
        company: {
          address: "12 Mabini Street, Cebu City",
          contactEmail: "maria.santos@cebuharbor.test",
          employerUserId: user.id,
          industry: "Logistics",
          registeredName: "Cebu Harbor Logistics",
          source: "employer_registered",
          status: "draft",
        },
        policyAcceptance: {
          privacyPolicyId: privacy.id,
          termsPolicyId: terms.id,
        },
        representative: {
          companyId: company.id,
          email: "maria.santos@cebuharbor.test",
          fullName: "Maria Santos",
          userId: user.id,
        },
        user: {
          emailVerified: false,
          givenName: "Maria",
          role: "company_representative",
          status: "active",
          surname: "Santos",
          termsPolicyId: terms.id,
        },
      });
    });
  });

  it("requires missing birthday and sex before leaving the onboarding personal step", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const user = await seedPendingStudent(db, institutionId);

      await db.orm.public.User.where({ id: user.id }).updateFirst({
        status: "active",
      });

      const institution = await db.orm.public.Institution.where({
        id: BigInt(institutionId),
      }).firstOrThrow();

      const actor = {
        assignmentId: user.slug,
        role: "student",
        scopeId: institution.slug,
        scopeType: "institution",
        userId: String(user.id),
      } as const;

      configureHarness(db, run);

      const form = new FormData();

      form.set("phoneNumber", "+639171234567");

      const outcome = await saveOnboardingPersonalFromForm({
        actor,
        formData: form,
      });

      expect(outcome.ok).toBeFalsy();

      if (outcome.ok) {
        throw new Error("Expected missing identity fields to fail.");
      }

      expect({
        fieldErrors: outcome.failure.fieldErrors,
        status: outcome.status,
      }).toStrictEqual({
        fieldErrors: {
          birthday: "Enter your birthday.",
          sex: "Enter your sex.",
        },
        status: 400,
      });
    });
  });

  it("returns human field errors for invalid onboarding identity values", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const user = await seedPendingStudent(db, institutionId);

      await db.orm.public.User.where({ id: user.id }).updateFirst({
        status: "active",
      });

      const institution = await db.orm.public.Institution.where({
        id: BigInt(institutionId),
      }).firstOrThrow();

      const actor = {
        assignmentId: user.slug,
        role: "student",
        scopeId: institution.slug,
        scopeType: "institution",
        userId: String(user.id),
      } as const;

      configureHarness(db, run);

      const form = new FormData();

      form.set("birthday", "2999-01-01");
      form.set("sex", "Female");
      form.set("phoneNumber", "+639171234567");

      const outcome = await saveOnboardingPersonalFromForm({
        actor,
        formData: form,
      });

      expect(outcome.ok).toBeFalsy();

      if (outcome.ok) {
        throw new Error("Expected an invalid birthday to fail.");
      }

      expect({
        birthday: outcome.failure.fieldErrors?.["birthday"],
        status: outcome.status,
      }).toStrictEqual({
        birthday: "Enter a valid birthday in YYYY-MM-DD format.",
        status: 400,
      });
    });
  });

  it("accepts only Male or Female for onboarding sex", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const user = await seedPendingStudent(db, institutionId);

      await db.orm.public.User.where({ id: user.id }).updateFirst({
        status: "active",
      });

      const institution = await db.orm.public.Institution.where({
        id: BigInt(institutionId),
      }).firstOrThrow();

      const actor = {
        assignmentId: user.slug,
        role: "student",
        scopeId: institution.slug,
        scopeType: "institution",
        userId: String(user.id),
      } as const;

      configureHarness(db, run);

      const invalid = new FormData();

      invalid.set("birthday", "2003-04-05");
      invalid.set("phoneNumber", "+639171234567");
      invalid.set("sex", "Other");

      const rejected = await saveOnboardingPersonalFromForm({
        actor,
        formData: invalid,
      });

      expect(rejected.ok).toBeFalsy();

      if (rejected.ok) {
        throw new Error("Expected an invalid sex value to fail.");
      }

      expect({
        sex: rejected.failure.fieldErrors?.["sex"],
        status: rejected.status,
      }).toStrictEqual({
        sex: "Choose Male or Female.",
        status: 400,
      });

      const valid = new FormData();

      valid.set("birthday", "2003-04-05");
      valid.set("phoneNumber", "+639171234567");
      valid.set("sex", "Male");

      const accepted = await saveOnboardingPersonalFromForm({
        actor,
        formData: valid,
      });

      expect(accepted.ok).toBeTruthy();

      const profile = await readOnboardingPage({ actor });

      if (profile.kind !== "ready") {
        throw new Error("Expected the onboarding page to be ready.");
      }

      expect({
        birthday: profile.value.birthday,
        sex: profile.value.sex,
      }).toStrictEqual({
        birthday: "2003-04-05",
        sex: "Male",
      });
    });
  });

  it("saves identity values once, rejects protected edits and keeps the original values", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { institutionId } = await seedAdmin(db);
      const user = await seedPendingStudent(db, institutionId);

      await db.orm.public.User.where({ id: user.id }).updateFirst({
        status: "active",
      });

      const institution = await db.orm.public.Institution.where({
        id: BigInt(institutionId),
      }).firstOrThrow();

      const actor = {
        assignmentId: user.slug,
        role: "student",
        scopeId: institution.slug,
        scopeType: "institution",
        userId: String(user.id),
      } as const;

      configureHarness(db, run);

      const first = new FormData();

      first.set("birthday", "2003-04-05");
      first.set("sex", "Female");
      first.set("phoneNumber", "+639171234567");

      const saved = await saveOnboardingPersonalFromForm({
        actor,
        formData: first,
      });

      const attempt = new FormData();

      attempt.set("birthday", "2001-01-01");
      attempt.set("sex", "Male");
      attempt.set("phoneNumber", "+639171234567");

      const changed = await saveOnboardingPersonalFromForm({
        actor,
        formData: attempt,
      });

      const profile = await readOnboardingPage({ actor });

      expect({ changed: changed.ok, saved: saved.ok }).toStrictEqual({
        changed: true,
        saved: true,
      });
      expect(profile.kind).toBe("ready");

      if (profile.kind !== "ready") {
        throw new Error("Expected the onboarding page to be ready.");
      }

      expect({
        birthday: profile.value.birthday,
        sex: profile.value.sex,
      }).toStrictEqual({
        birthday: "2003-04-05",
        sex: "Female",
      });

      const protectedAttempt = new FormData();

      protectedAttempt.set("email", "changed@test.local");
      protectedAttempt.set("givenName", "Changed");
      protectedAttempt.set("phoneNumber", "+639171234567");

      const blocked = await saveOnboardingPersonalFromForm({
        actor,
        formData: protectedAttempt,
      });

      expect(blocked.ok).toBeFalsy();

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
    });
  });

  it("requires reacceptance when a newer policy becomes current", async () => {
    await withTestDatabase(async ({ db, run }) => {
      const { actor } = await seedAdmin(db);

      const first = await seedPolicies(db, {
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-01-02T00:00:00.000Z"),
        version: "1.0",
      });

      const initial = await run(termsAcknowledgement(actor.userId));

      expect(initial.hold?.version).toBe("1.0");

      await run(
        acknowledgeTerms({
          actor,
          requestId: "activation-onboarding:first",
          token: initial.hold?.token ?? "",
        })
      );

      const second = await seedPolicies(db, {
        createdAt: new Date("2020-02-01T00:00:00.000Z"),
        effectiveAt: new Date("2020-02-02T00:00:00.000Z"),
        version: "2.0",
      });

      await db.orm.public.PolicyDocument.where((x) =>
        x.id.in([first.terms.id, first.privacy.id])
      ).updateAndCount({ isCurrent: false });

      const pending = await run(termsAcknowledgement(actor.userId));

      expect({
        holdVersion: pending.hold?.version,
        passes: pending.passes,
      }).toStrictEqual({ holdVersion: "2.0", passes: false });

      await expect(
        run(
          outcomeOf(
            acknowledgeTerms({
              actor,
              requestId: "activation-onboarding:stale",
              token: initial.hold?.token ?? "",
            })
          )
        )
      ).resolves.toStrictEqual({
        code: "CONFLICT",
        message: "The Terms changed. Read the current Terms.",
      });

      await run(
        acknowledgeTerms({
          actor,
          requestId: "activation-onboarding:second",
          token: pending.hold?.token ?? "",
        })
      );

      const after = await run(termsAcknowledgement(actor.userId));

      expect({ passes: after.passes }).toStrictEqual({ passes: true });
      await expect(
        db.orm.public.PolicyAcceptance.where({
          privacyPolicyId: second.privacy.id,
          termsPolicyId: second.terms.id,
          userId: BigInt(actor.userId),
        })
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total)
      ).resolves.toBe(1);
    });
  });
});
