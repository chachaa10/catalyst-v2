import { createRequestLogger } from "evlog";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type { runServerEffect } from "#lib/server/effect-result.server.ts";
import { testTracing } from "#lib/server/test/tracing.ts";

type ProfileRole = "adviser" | "auditor" | "company_representative";

type MockRole = ProfileRole | "student";

interface LoadCall {
  role: MockRole;
  session: App.Locals["session"];
}

interface SaveCall {
  formData: FormData;
  headers: Headers;
}

interface ProfileRouteHarness {
  loadCalls: LoadCall[];
  saveCalls: SaveCall[];
  saveShouldFail: boolean;
}

const harness = vi.hoisted<ProfileRouteHarness>(() => ({
  loadCalls: [],
  saveCalls: [],
  saveShouldFail: false,
}));

vi.doMock(import("#lib/features/role-home/role-home.server.ts"), () => ({
  loadRoleHome: async (session: App.Locals["session"], role: MockRole) => {
    harness.loadCalls.push({ role, session });

    await Promise.resolve();

    return {
      account: {
        email: `${role}@example.test`,
        name: `${role} name`,
        role,
      },
      actor: {
        assignmentId: `${role}-assignment`,
        role,
        scopeId: null,
        scopeType: "global",
        userId: `${role}-user`,
      },
    };
  },
}));

const nameFrom = (formData: FormData) => {
  const value = formData.get("name");

  return value instanceof File || value === null ? "" : value;
};

vi.doMock(import("#lib/features/users/account/settings.server.ts"), () => ({
  saveDisplayNameFromForm: async (input: SaveCall) => {
    harness.saveCalls.push(input);

    await Promise.resolve();

    if (harness.saveShouldFail) {
      return {
        error: "Enter a display name with at least 2 characters.",
        fieldErrors: {
          name: "Enter a display name with at least 2 characters.",
        },
        intent: "profile",
        ok: false,
        status: 400,
      };
    }

    const name = nameFrom(input.formData);

    return {
      ok: true,
      value: {
        changes: [
          {
            after: name,
            before: "Old Name",
            label: "Display name",
          },
        ],
        intent: "profile",
        name,
        text: `Display name changed from Old Name to ${name}.`,
        title: "Profile updated",
      },
    };
  },
}));

const runServerEffectMock: typeof runServerEffect = async (effect) => {
  await Promise.resolve();

  return { error: effect, ok: false };
};

vi.doMock(import("#lib/server/effect-result.server.ts"), () => ({
  runServerEffect: runServerEffectMock,
}));

const adviserRoute =
  await import("@/routes/(adviser)/adviser/profile/+page.server.ts");

const auditorRoute =
  await import("@/routes/(auditor)/auditor/profile/+page.server.ts");

const representativeRoute =
  await import("@/routes/(company-representative)/company-representative/profile/+page.server.ts");

type ProfileRouteId =
  | "/(adviser)/adviser/profile"
  | "/(auditor)/auditor/profile"
  | "/(company-representative)/company-representative/profile";

const requestEvent = <RouteId extends ProfileRouteId>(input: {
  request: Request;
  routeId: RouteId;
  url: URL;
}) => ({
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
  locals: { log: createRequestLogger(), session: null },
  params: {},
  platform: undefined,
  request: input.request,
  route: { id: input.routeId },
  setHeaders() {},
  tracing: testTracing,
  url: input.url,
});

const serverLoadEvent = <RouteId extends ProfileRouteId>(input: {
  routeId: RouteId;
  url: URL;
}) => ({
  ...requestEvent({
    request: new Request(input.url),
    routeId: input.routeId,
    url: input.url,
  }),
  depends() {},
  parent: async () =>
    await Promise.resolve({
      account: {
        email: "adviser@example.test",
        name: "adviser name",
        role: "adviser" as const,
      },
      flash: null,
      termsHold: null,
    }),
  untrack: <T>(fn: () => T) => fn(),
});

const actionEvent = <RouteId extends ProfileRouteId>(input: {
  formData: FormData;
  headers: Headers;
  routeId: RouteId;
  url: URL;
}) =>
  requestEvent({
    request: new Request(input.url, {
      body: input.formData,
      headers: input.headers,
      method: "POST",
    }),
    routeId: input.routeId,
    url: input.url,
  });

interface ProfileFailure {
  data: { error?: string; fieldErrors?: Record<string, string> };
  status: number;
}

const isProfileFailure = (value: unknown): value is ProfileFailure =>
  typeof value === "object" &&
  value !== null &&
  "status" in value &&
  "data" in value;

const roles: readonly ProfileRole[] = [
  "adviser",
  "auditor",
  "company_representative",
];

const pathFor = (role: ProfileRole) => {
  if (role === "adviser") {
    return "http://localhost/adviser/profile";
  }

  if (role === "auditor") {
    return "http://localhost/auditor/profile";
  }

  return "http://localhost/company-representative/profile";
};

const loadFor = async (role: ProfileRole) => {
  const url = new URL(pathFor(role));

  if (role === "adviser") {
    return await adviserRoute.load(
      serverLoadEvent({ routeId: "/(adviser)/adviser/profile", url })
    );
  }

  if (role === "auditor") {
    return await auditorRoute.load(
      serverLoadEvent({ routeId: "/(auditor)/auditor/profile", url })
    );
  }

  return await representativeRoute.load(
    serverLoadEvent({
      routeId: "/(company-representative)/company-representative/profile",
      url,
    })
  );
};

const submitFor = async (
  role: ProfileRole,
  input: { formData: FormData; headers: Headers }
) => {
  const url = new URL(pathFor(role));

  if (role === "adviser") {
    return await adviserRoute.actions.default(
      actionEvent({
        ...input,
        routeId: "/(adviser)/adviser/profile",
        url,
      })
    );
  }

  if (role === "auditor") {
    return await auditorRoute.actions.default(
      actionEvent({
        ...input,
        routeId: "/(auditor)/auditor/profile",
        url,
      })
    );
  }

  return await representativeRoute.actions.default(
    actionEvent({
      ...input,
      routeId: "/(company-representative)/company-representative/profile",
      url,
    })
  );
};

describe("role profile routes", () => {
  afterEach(() => {
    harness.loadCalls = [];
    harness.saveCalls = [];
    harness.saveShouldFail = false;
    vi.restoreAllMocks();
  });

  it.each(roles)(
    "loads the %s account through the shared profile helper",
    async (role) => {
      const result = await loadFor(role);

      const account = {
        email: `${role}@example.test`,
        name: `${role} name`,
        role,
      };

      const hasDeferred = "deferred" in result;
      const deferredValue = hasDeferred ? await result.deferred : undefined;

      expect(result).toMatchObject({ account });
      expect(hasDeferred).toBe(role === "company_representative");
      expect(deferredValue).toStrictEqual(
        role === "company_representative" ? { company: null } : undefined
      );

      expect(harness.loadCalls).toStrictEqual(
        role === "company_representative"
          ? [
              { role, session: null },
              { role, session: null },
            ]
          : [{ role, session: null }]
      );
    }
  );

  it.each(roles)(
    "saves the %s display name through the shared profile helper",
    async (role) => {
      const formData = new FormData();

      formData.set("name", "Updated Name");

      const result = await submitFor(role, {
        formData,
        headers: new Headers({ "x-test-header": role }),
      });

      expect(result).toStrictEqual({
        saved: {
          changes: [
            {
              after: "Updated Name",
              before: "Old Name",
              label: "Display name",
            },
          ],
          intent: "profile",
          name: "Updated Name",
          text: "Display name changed from Old Name to Updated Name.",
          title: "Profile updated",
        },
      });
      expect(harness.loadCalls).toStrictEqual([{ role, session: null }]);
      expect(harness.saveCalls).toHaveLength(1);
      expect(harness.saveCalls[0]?.formData.get("name")).toBe("Updated Name");
      expect(harness.saveCalls[0]?.headers.get("x-test-header")).toBe(role);
    }
  );

  it("returns the shared field failure after authorizing the role", async () => {
    harness.saveShouldFail = true;
    const role = "adviser";

    const result = await submitFor(role, {
      formData: new FormData(),
      headers: new Headers(),
    });

    if (!isProfileFailure(result)) {
      throw new Error("Expected a profile action failure.");
    }

    expect({
      data: result.data,
      status: result.status,
    }).toStrictEqual({
      data: {
        error: "Enter a display name with at least 2 characters.",
        fieldErrors: {
          name: "Enter a display name with at least 2 characters.",
        },
      },
      status: 400,
    });
    expect(harness.loadCalls).toStrictEqual([{ role, session: null }]);
  });
});
