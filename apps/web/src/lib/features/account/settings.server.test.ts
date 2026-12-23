import { afterAll, afterEach, describe, expect, it, vi } from "vite-plus/test";

interface SessionUser {
  email: string;
  id: string;
  name: string;
  role: "student";
}

interface ProfileSession {
  user: SessionUser;
}

interface ActorResult {
  error?: unknown;
  ok: boolean;
  value?: unknown;
}

interface UpdateResult {
  error?: unknown;
  ok: boolean;
  value?: {
    before: string;
    changed: boolean;
    email: string;
    name: string;
  };
}

interface SettingsHarness {
  actorResult: ActorResult;
  authUpdateCalls: number;
  dbUpdateCalls: number;
  effectKinds: string[];
  getSessionCalls: number;
  session: ProfileSession | null;
  updateCalls: unknown[];
  updateResult: UpdateResult;
}

const harness = vi.hoisted<SettingsHarness>(() => ({
  actorResult: {
    ok: true,
    value: { role: "student", userId: "7" },
  },
  authUpdateCalls: 0,
  dbUpdateCalls: 0,
  effectKinds: [],
  getSessionCalls: 0,
  session: null,
  updateCalls: [],
  updateResult: { ok: false, error: new Error("Unused update result.") },
}));

const servicesPath = "@/services";
const effectResultPath = "#lib/server/effect-result.server.ts";
const identityPath = "@catalyst-v2/core/identity";

vi.doMock(import(servicesPath), () => ({
  auth: {
    api: {
      getSession: async () => {
        harness.getSessionCalls += 1;

        await Promise.resolve();

        return harness.session;
      },
      updateUser: async () => {
        harness.authUpdateCalls += 1;

        await Promise.resolve();

        return { status: true };
      },
    },
  },
  db: {
    user: {
      update: async () => {
        harness.dbUpdateCalls += 1;

        await Promise.resolve();

        return { name: "unexpected" };
      },
    },
  },
}));

vi.doMock(import(effectResultPath), () => ({
  runServerEffect: async (effect: { kind: string }) => {
    harness.effectKinds.push(effect.kind);

    await Promise.resolve();

    if (effect.kind === "getActor") {
      return harness.actorResult;
    }

    return harness.updateResult;
  },
}));

vi.doMock(import(identityPath), () => ({
  getActor: (input: { userId: string }) => ({ input, kind: "getActor" }),
  updateDisplayName: (input: {
    actor: { role: string; userId: string };
    name: string;
  }) => {
    harness.updateCalls.push(input);

    return { input, kind: "updateDisplayName" };
  },
}));

const { saveDisplayNameFromForm } = await import("./settings.server.ts");

const formOf = (fields: readonly (readonly [string, string])[]) => {
  const formData = new FormData();

  for (const [key, value] of fields) {
    formData.set(key, value);
  }

  return formData;
};

describe("saveDisplayNameFromForm", () => {
  afterEach(() => {
    harness.actorResult = {
      ok: true,
      value: { role: "student", userId: "7" },
    };
    harness.authUpdateCalls = 0;
    harness.dbUpdateCalls = 0;
    harness.effectKinds = [];
    harness.getSessionCalls = 0;
    harness.session = null;
    harness.updateCalls = [];
    harness.updateResult = {
      ok: false,
      error: new Error("Unused update result."),
    };
    vi.restoreAllMocks();
  });

  afterAll(() => {
    vi.doUnmock(identityPath);
    vi.doUnmock(servicesPath);
    vi.doUnmock(effectResultPath);
  });

  it("updates only the name through the core identity use case", async () => {
    harness.session = {
      user: {
        email: "old@example.test",
        id: "7",
        name: "Old Name",
        role: "student",
      },
    };
    harness.updateResult = {
      ok: true,
      value: {
        before: "Old Name",
        changed: true,
        email: "old@example.test",
        name: "New Name",
      },
    };

    const result = await saveDisplayNameFromForm({
      formData: formOf([
        ["email", "attacker@example.test"],
        ["name", "  New Name  "],
        ["role", "admin"],
      ]),
      headers: new Headers(),
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        changes: [
          { after: "New Name", before: "Old Name", label: "Display name" },
        ],
        intent: "profile",
        name: "New Name",
        text: "Display name changed from Old Name to New Name.",
        title: "Profile updated",
      },
    });
    expect(harness.authUpdateCalls).toBe(0);
    expect(harness.dbUpdateCalls).toBe(0);
    expect(harness.effectKinds).toStrictEqual([
      "getActor",
      "updateDisplayName",
    ]);
    expect(harness.updateCalls).toStrictEqual([
      {
        actor: { role: "student", userId: "7" },
        name: "New Name",
      },
    ]);
  });

  it("reports an unchanged name without pretending it changed", async () => {
    harness.session = {
      user: {
        email: "student@example.test",
        id: "7",
        name: "Same Name",
        role: "student",
      },
    };
    harness.updateResult = {
      ok: true,
      value: {
        before: "Same Name",
        changed: false,
        email: "student@example.test",
        name: "Same Name",
      },
    };

    const result = await saveDisplayNameFromForm({
      formData: formOf([["name", "Same Name"]]),
      headers: new Headers(),
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        changes: [],
        intent: "profile",
        name: "Same Name",
        text: "Your display name is already Same Name.",
        title: "Display name unchanged",
      },
    });
    expect(harness.authUpdateCalls).toBe(0);
    expect(harness.dbUpdateCalls).toBe(0);
  });

  it("returns a plain field error for short names", async () => {
    const result = await saveDisplayNameFromForm({
      formData: formOf([["name", "A"]]),
      headers: new Headers(),
    });

    expect(result).toStrictEqual({
      error: "Enter a display name with at least 2 characters.",
      fieldErrors: { name: "Enter a display name with at least 2 characters." },
      intent: "profile",
      ok: false,
      status: 400,
    });
    expect(harness.getSessionCalls).toBe(0);
    expect(harness.authUpdateCalls).toBe(0);
    expect(harness.dbUpdateCalls).toBe(0);
  });

  it("hides update failures and logs the original error", async () => {
    const logged = vi.spyOn(console, "error");

    try {
      harness.session = {
        user: {
          email: "student@example.test",
          id: "7",
          name: "Old Name",
          role: "student",
        },
      };
      harness.updateResult = {
        error: new Error("database detail"),
        ok: false,
      };

      const result = await saveDisplayNameFromForm({
        formData: formOf([["name", "New Name"]]),
        headers: new Headers(),
      });

      expect(result).toStrictEqual({
        error: "We could not save your display name. Try again.",
        fieldErrors: undefined,
        intent: "profile",
        ok: false,
        status: 503,
      });
      expect(logged).toHaveBeenCalledOnce();
      expect(harness.dbUpdateCalls).toBe(0);
    } finally {
      logged.mockRestore();
    }
  });
});
