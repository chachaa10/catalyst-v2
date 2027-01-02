import type { Database } from "@catalyst-v2/db";
import {
  closeTestDatabase,
  seedAdmin,
  withTestDatabase,
} from "@test/integration/harness";
import { createRequestLogger } from "evlog";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";

interface SignUpEmailInput {
  asResponse: true;
  body: { email: string; name: string; password: string };
  headers: Headers;
}

type SignUpEmailFn = (input: SignUpEmailInput) => Promise<Response>;

interface Services {
  db: Database | undefined;
  signUpEmail: SignUpEmailFn | undefined;
}

const services = vi.hoisted<Services>(() => ({
  db: undefined,
  signUpEmail: undefined,
}));

const { servicesModuleSpecifier } = vi.hoisted(() => ({
  servicesModuleSpecifier: "@/services",
}));

vi.mock(import(servicesModuleSpecifier), () => ({
  get auth() {
    return {
      api: {
        signUpEmail: async (input: SignUpEmailInput) => {
          const { signUpEmail } = services;

          if (signUpEmail === undefined) {
            throw new Error("signUpEmail mock is not configured");
          }

          return await signUpEmail(input);
        },
      },
    };
  },
  get db() {
    return services.db;
  },
}));

const { actions } =
  await import("@/routes/(auth)/sign-up/company-representative/+page.server.ts");

type EmployerSignUpEvent = Parameters<typeof actions.default>[0];

interface EmployerSignUpFailure {
  data: {
    error?: string;
    errors?: {
      acceptTerms?: string;
      address?: string;
      companyName?: string;
      contactName?: string;
      email?: string;
      industry?: string;
      password?: string;
    };
  };
  status: number;
}

const isEmployerSignUpFailure = (
  value: unknown
): value is EmployerSignUpFailure =>
  typeof value === "object" &&
  value !== null &&
  "status" in value &&
  "data" in value;

const duplicateEmail = "duplicate-employer@test.local";
const syntheticUserId = "SfyLEM2rSkIpfAOMRnhYr5ABl3wAEu9c";

const signupRequest = () => {
  const form = new FormData();

  form.set("acceptTerms", "on");
  form.set("address", "1 Harbor Road, Cebu City");
  form.set("companyName", "Duplicate Coast Trading");
  form.set("contactName", "Dana Duplicate");
  form.set("email", duplicateEmail);
  form.set("industry", "Logistics");
  form.set("password", "Str0ng!Pass1");

  return new Request("http://localhost/sign-up/company-representative", {
    body: form,
    method: "POST",
  });
};

const syntheticSignUp = async () =>
  await Promise.resolve(
    Response.json({ user: { id: syntheticUserId } }, { status: 200 })
  );

describe("employer sign-up duplicate email", () => {
  afterAll(async () => {
    await closeTestDatabase();
  });

  it("returns a generic email field error and creates no user or company", async () => {
    await withTestDatabase(async ({ db }) => {
      const { institutionId } = await seedAdmin(db);

      await db.orm.public.User.create({
        email: duplicateEmail,
        givenName: "Dana",
        institutionId: BigInt(institutionId),
        name: "Dana Duplicate",
        role: "company_representative",
        slug: "duplicate-employer",
        status: "active",
        surname: "Duplicate",
      });

      services.db = db;
      services.signUpEmail = syntheticSignUp;

      const usersBeforeRows = await db.orm.public.User.aggregate((a) => ({
        total: a.count(),
      }));

      const usersBefore = usersBeforeRows.total;

      const companiesBeforeRows = await db.orm.public.Company.aggregate(
        (a) => ({ total: a.count() })
      );

      const companiesBefore = companiesBeforeRows.total;

      const event: EmployerSignUpEvent = {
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
        request: signupRequest(),
        route: { id: "/(auth)/sign-up/company-representative" },
        setHeaders() {},
        tracing: {
          current: {},
          enabled: false,
          root: {},
        },
        url: new URL("http://localhost/sign-up/company-representative"),
      };

      const rawResult: unknown = await actions.default(event);

      if (!isEmployerSignUpFailure(rawResult)) {
        throw new Error("Unexpected employer sign-up result.");
      }

      const result = rawResult;

      expect({
        companyEmailError: result.data.errors?.email,
        status: result.status,
      }).toStrictEqual({
        companyEmailError:
          "We could not create an account with this email. Sign in if you already have one, or use another email.",
        status: 422,
      });

      expect({
        companyName: result.data.errors?.companyName,
        error: result.data.error,
        password: result.data.errors?.password,
      }).toStrictEqual({
        companyName: undefined,
        error: undefined,
        password: undefined,
      });

      const usersAfterRows = await db.orm.public.User.aggregate((a) => ({
        total: a.count(),
      }));

      const usersAfter = usersAfterRows.total;

      const companiesAfterRows = await db.orm.public.Company.aggregate((a) => ({
        total: a.count(),
      }));

      const companiesAfter = companiesAfterRows.total;

      expect({
        companiesCreated: companiesAfter - companiesBefore,
        usersCreated: usersAfter - usersBefore,
      }).toStrictEqual({
        companiesCreated: 0,
        usersCreated: 0,
      });

      const matchingUsers = await db.orm.public.User.select(
        "email",
        "role",
        "slug"
      )
        .where({ email: duplicateEmail })
        .all();

      expect(matchingUsers).toStrictEqual([
        {
          email: duplicateEmail,
          role: "company_representative",
          slug: "duplicate-employer",
        },
      ]);
    });
  });
});
