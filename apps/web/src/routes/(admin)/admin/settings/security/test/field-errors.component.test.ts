import { renderAsync } from "@test/component/render-async.ts";
import { cleanup, screen } from "@testing-library/svelte";
import { createRequestLogger } from "evlog";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { diagnose } from "#lib/server/error-message.server.ts";
import { testTracing } from "#lib/server/test/tracing.ts";

interface PasswordFailure {
  data: { error?: string; fieldErrors?: Record<string, string> };
  status: number;
}

const changePassword = vi.hoisted(() => vi.fn<() => object>(() => ({})));

const {
  adminServerPath,
  pageHeaderPath,
  servicesPath,
  settlePath,
  statusBadgePath,
} = vi.hoisted(() => ({
  adminServerPath: "#lib/server/admin.server.ts",
  pageHeaderPath: "#lib/features/admin/components/admin-page-header.svelte",
  servicesPath: "@/services",
  settlePath: "#lib/settle.ts",
  statusBadgePath: "#lib/components/shared/status-badge.svelte",
}));

vi.doMock(import(adminServerPath), () => ({
  appErrorMessage: (cause: unknown) => diagnose(cause).message,
  requireAdmin: () => ({
    actor: { id: "actor-1", role: "ADMIN" },
    user: { id: "actor-1" },
  }),
}));

vi.doMock(import("#lib/server/flash.server.ts"), () => ({
  setFlash: () => {},
}));

vi.doMock(import(settlePath), () => ({
  settle: async (run: () => Promise<object>) => ({
    ok: true,
    value: await run(),
  }),
}));

vi.doMock(import(servicesPath), () => ({
  auth: { api: { changePassword } },
  db: {},
}));

const { actions } =
  await import("@/routes/(admin)/admin/settings/security/+page.server.ts");

type SaveActionEvent = Parameters<typeof actions.save>[0];

const isPasswordFailure = (value: unknown): value is PasswordFailure =>
  typeof value === "object" &&
  value !== null &&
  "data" in value &&
  "status" in value;

const submit = async (fields: readonly (readonly [string, string])[]) => {
  const formData = new FormData();

  for (const [key, value] of fields) {
    formData.append(key, value);
  }

  const event: SaveActionEvent = {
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
    request: new Request("http://localhost/admin/settings/security", {
      body: formData,
      method: "POST",
    }),
    route: { id: "/(admin)/admin/settings/security" },
    setHeaders() {},
    tracing: testTracing,
    url: new URL("http://localhost/admin/settings/security"),
  };

  const result: unknown = await actions.save(event);

  if (!isPasswordFailure(result)) {
    throw new Error("Unexpected password action result.");
  }

  return result;
};

const validate = (failure: PasswordFailure) => {
  expect(failure.status).toBe(400);

  return failure.data;
};

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

interface SnippetArg {
  props: { onclick: () => void };
}

type Snippet = (anchor: Comment, arg?: () => SnippetArg) => void;

interface PageHeaderProps {
  children?: Snippet;
  description?: string;
  title: string;
}

const renderSnippet = (
  snippet: Snippet | undefined,
  anchor: Comment,
  arg?: () => SnippetArg
) => {
  if (snippet) {
    snippet(anchor, arg);
  }
};

vi.mock(import(pageHeaderPath), () => ({
  default: (anchor: Comment, props: PageHeaderProps) => {
    const heading = document.createElement("h1");
    heading.textContent = props.title;
    anchor.before(heading);

    if (props.description !== undefined && props.description !== "") {
      const paragraph = document.createElement("p");
      paragraph.textContent = props.description;
      anchor.before(paragraph);
    }

    renderSnippet(props.children, anchor);
  },
}));

vi.mock(import(statusBadgePath), () => ({
  default: () => ({}),
}));

vi.mock(import("$app/forms"), () => ({
  enhance: () => ({ destroy: () => {} }),
}));

const { default: SecurityPage } =
  await import("@/routes/(admin)/admin/settings/security/+page.svelte");

type PasswordField = "confirmPassword" | "currentPassword" | "newPassword";

interface PasswordForm {
  error?: string;
  fieldErrors?: Record<string, string>;
}

const passwordFields: readonly PasswordField[] = [
  "currentPassword",
  "newPassword",
  "confirmPassword",
];

const fieldLabels: Record<PasswordField, string> = {
  confirmPassword: "Confirm new password",
  currentPassword: "Current password",
  newPassword: "New password",
};

const renderFailure = async (form: PasswordForm) => {
  const mfa = {
    enabled: true,
    recoveryCodesRemaining: 10,
    recoveryCodesTotal: 10,
    role: "admin",
    totpConfigured: true,
  } satisfies {
    enabled: boolean;
    recoveryCodesRemaining: number;
    recoveryCodesTotal: number;
    role: "admin";
    totpConfigured: boolean;
  };

  const security = {
    kind: "ready",
    value: {
      email: "admin@example.com",
      emailVerified: true,
      sessions: [],
      status: "active",
      twoFactorEnabled: true,
    },
  } satisfies {
    kind: "ready";
    value: {
      email: string;
      emailVerified: boolean;
      sessions: never[];
      status: "active";
      twoFactorEnabled: boolean;
    };
  };

  return await renderAsync(SecurityPage, {
    props: {
      data: {
        actor: {
          assignmentId: "assignment-1",
          role: "admin",
          scopeId: null,
          scopeType: "global",
          userId: "actor-1",
        },
        deferred: Promise.resolve({ mfa, security }),
        failedNotices: 0,
        flash: null,
        role: "admin",
        term: null,
        unreadNotices: 0,
        user: { email: "admin@example.com", name: "Admin" },
      },
      form,
    },
  });
};

const assertRenderedFieldErrors = (
  container: HTMLElement,
  expectedError: string,
  expectedFieldErrors: Partial<Record<PasswordField, string>>
) => {
  expect(container.querySelector("p[role='alert']")?.textContent?.trim()).toBe(
    expectedError
  );

  for (const field of passwordFields) {
    const input = screen.getByLabelText<HTMLInputElement>(fieldLabels[field]);

    expect(input.required).toBeTruthy();

    const fieldRoot = input.closest('[data-slot="field"]');
    const errorElement = fieldRoot?.querySelector('[data-slot="field-error"]');
    const expectedMessage = expectedFieldErrors[field];

    if (expectedMessage === undefined) {
      expect(errorElement).toBeNull();
    } else {
      expect(errorElement?.textContent?.trim()).toBe(expectedMessage);
    }
  }

  expect(container.textContent).not.toContain("(optional)");
};

const submitAndRender = async (
  fields: readonly (readonly [string, string])[]
) => {
  const data = validate(await submit(fields));

  const form: PasswordForm = {};

  if (data.error !== undefined) {
    form.error = data.error;
  }

  if (data.fieldErrors !== undefined) {
    form.fieldErrors = data.fieldErrors;
  }

  const { container } = await renderFailure(form);

  return { container, data };
};

describe("security form all-field validation", () => {
  beforeAll(async () => {
    await submit([
      ["currentPassword", ""],
      ["confirmPassword", ""],
      ["newPassword", ""],
    ]);
  });

  afterEach(() => {
    cleanup();
    changePassword.mockClear();
  });

  it("renders every invalid field message in one pass and no others", async () => {
    const { container, data } = await submitAndRender([
      ["currentPassword", ""],
      ["confirmPassword", ""],
      ["newPassword", ""],
    ]);

    expect(data.fieldErrors).toStrictEqual({
      currentPassword: "Enter your current password.",
      newPassword: "Enter a new password.",
    });
    expect(data.error).toBe(
      "Enter your current password. Enter a new password."
    );
    expect(changePassword).not.toHaveBeenCalled();
    assertRenderedFieldErrors(container, data.error ?? "", {
      currentPassword: "Enter your current password.",
      newPassword: "Enter a new password.",
    });
  });

  it("renders only the missing current password message", async () => {
    const { container, data } = await submitAndRender([
      ["confirmPassword", "new-secret"],
      ["currentPassword", ""],
      ["newPassword", "new-secret"],
    ]);

    expect(data.fieldErrors).toStrictEqual({
      currentPassword: "Enter your current password.",
    });
    expect(data.error).toBe("Enter your current password.");
    expect(changePassword).not.toHaveBeenCalled();
    assertRenderedFieldErrors(container, data.error ?? "", {
      currentPassword: "Enter your current password.",
    });
  });

  it("renders only the missing new password message", async () => {
    const { container, data } = await submitAndRender([
      ["confirmPassword", ""],
      ["currentPassword", "old-secret"],
      ["newPassword", ""],
    ]);

    expect(data.fieldErrors).toStrictEqual({
      newPassword: "Enter a new password.",
    });
    expect(data.error).toBe("Enter a new password.");
    expect(changePassword).not.toHaveBeenCalled();
    assertRenderedFieldErrors(container, data.error ?? "", {
      newPassword: "Enter a new password.",
    });
  });

  it("renders only the password mismatch message", async () => {
    const { container, data } = await submitAndRender([
      ["confirmPassword", "different-secret"],
      ["currentPassword", "old-secret"],
      ["newPassword", "new-secret"],
    ]);

    expect(data.fieldErrors).toStrictEqual({
      confirmPassword: "The new passwords do not match.",
    });
    expect(data.error).toBe("The new passwords do not match.");
    expect(changePassword).not.toHaveBeenCalled();
    assertRenderedFieldErrors(container, data.error ?? "", {
      confirmPassword: "The new passwords do not match.",
    });
  });
});
