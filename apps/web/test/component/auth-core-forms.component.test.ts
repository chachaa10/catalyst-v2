import type { SubmitFunction } from "$app/forms";
import { cleanup, fireEvent, screen } from "@testing-library/svelte";
import type { SystemModeValue } from "mode-watcher";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { renderAsync } from "./render-async.ts";

interface EnhanceInput {
  action: URL;
  formData: FormData;
  formElement: HTMLFormElement;
  controller: AbortController;
  submitter: HTMLElement | null;
  cancel: () => void;
}

interface SubmitOptions {
  action: URL;
  formData: FormData;
  formElement: HTMLFormElement;
  result: { location: string; status: number; type: "success" };
  update: () => Promise<void>;
}

type Submit = (options: SubmitOptions) => Promise<void>;

type EnhanceCallback = (input: EnhanceInput) => Promise<Submit | undefined>;

interface Harness {
  callback: EnhanceCallback | undefined;
}

const harness: Harness = vi.hoisted(() => ({ callback: undefined }));

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import("mode-watcher"), () => {
  const current: SystemModeValue = "light";

  return {
    mode: { current },
    toggleMode: () => {},
  };
});

vi.mock(import("$app/forms"), () => ({
  enhance: <
    Success extends Record<string, unknown> | undefined,
    Failure extends Record<string, unknown> | undefined,
  >(
    ...args: [HTMLFormElement, SubmitFunction<Success, Failure> | undefined]
  ) => {
    const [, submitHandler] = args;

    harness.callback = async (input) => {
      const submitted = await submitHandler?.(input);
      const submit = submitted ?? undefined;

      return submit
        ? async (options: SubmitOptions) => {
            await submit({
              action: options.action,
              formData: options.formData,
              formElement: options.formElement,
              result: {
                location: options.result.location,
                status: options.result.status,
                type: "success",
              },
              update: options.update,
            });
          }
        : undefined;
    };

    return { destroy: () => {} };
  },
}));

const { default: LoginPage } =
  await import("../../src/routes/(auth)/login/+page.svelte");

const { default: ForgotPasswordPage } =
  await import("../../src/routes/(auth)/forgot-password/+page.svelte");

const { default: ResetPasswordPage } =
  await import("../../src/routes/(auth)/reset-password/+page.svelte");

interface LoginPageData {
  deferred: Promise<{ devLogin: null }>;
  reset: boolean;
  verify: boolean;
}

interface ResetPageData {
  assisted: boolean;
  token: string;
}

interface LoginFormData {
  email: string;
  enrollment?: {
    backupCodes: string[];
    qrCodeDataUrl: string;
  };
  error: string | undefined;
  errors:
    | { email?: string | undefined; password?: string | undefined }
    | undefined;
}

interface ForgotFormData {
  email: string;
  error: string | undefined;
  errors: { email?: string | undefined } | undefined;
  sent: boolean;
}

interface ResetFormData {
  done: boolean;
  error: string | undefined;
  errors:
    | { confirmPassword?: string | undefined; password?: string | undefined }
    | undefined;
}

const loginData: LoginPageData = {
  deferred: Promise.resolve({ devLogin: null }),
  reset: false,
  verify: false,
};

const resetData: ResetPageData = { assisted: false, token: "a-token" };

const policyMessage =
  "Use at least 8 characters with one number and one symbol.";

const loginBothErrorsForm = () =>
  ({
    email: "not-an-email",
    error: undefined,
    errors: {
      email: "Enter a valid email address.",
      password: "Enter your password.",
    },
  }) satisfies LoginFormData;

const loginPasswordErrorForm = () =>
  ({
    email: "fixed.user@example.com",
    error: undefined,
    errors: { password: "Enter your password." },
  }) satisfies LoginFormData;

const loginEnrollmentForm = () =>
  ({
    email: "admin@example.com",
    enrollment: {
      backupCodes: ["AAAAA-BBBBB"],
      qrCodeDataUrl: "data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E",
    },
    error: undefined,
    errors: undefined,
  }) satisfies LoginFormData;

const forgotEmailErrorForm = () =>
  ({
    email: "not-an-email",
    error: undefined,
    errors: { email: "Enter a valid email address." },
    sent: false,
  }) satisfies ForgotFormData;

const forgotThrottledForm = () =>
  ({
    email: "fixed.user@example.com",
    error: "Too many requests. Wait a moment and try again.",
    errors: undefined,
    sent: false,
  }) satisfies ForgotFormData;

const resetBothErrorsForm = () =>
  ({
    done: false,
    error: undefined,
    errors: {
      confirmPassword: "Passwords do not match.",
      password: policyMessage,
    },
  }) satisfies ResetFormData;

const resetConfirmErrorForm = () =>
  ({
    done: false,
    error: undefined,
    errors: {
      confirmPassword: "Passwords do not match.",
      password: undefined,
    },
  }) satisfies ResetFormData;

const submitForm = async () => {
  const formElement = document.createElement("form");
  const formData = new FormData();
  const action = new URL("http://localhost/");

  const input: EnhanceInput = {
    action,
    cancel: () => {},
    controller: new AbortController(),
    formData,
    formElement,
    submitter: null,
  };

  const submit = await harness.callback?.(input);

  await submit?.({
    action,
    formData,
    formElement,
    result: { location: "/", status: 200, type: "success" },
    update: async () => {},
  });
};

const change = async (label: string, value: string) => {
  await fireEvent.input(screen.getByLabelText(label), { target: { value } });
};

const invalid = (label: string) => {
  expect(screen.getByLabelText(label).getAttribute("aria-invalid")).toBeNull();
};

const shown = (text: string) => {
  expect(screen.getByText(text).textContent).toBe(text);
};

const renderLoginWithBothErrors = async () =>
  await renderAsync(LoginPage, {
    props: { data: loginData, form: loginBothErrorsForm() },
  });

const renderForgotWithEmailError = async () =>
  await renderAsync(ForgotPasswordPage, {
    props: { form: forgotEmailErrorForm() },
  });

const renderResetWithBothErrors = async () =>
  await renderAsync(ResetPasswordPage, {
    props: { data: resetData, form: resetBothErrorsForm(), params: {} },
  });

describe("auth core form field errors", () => {
  beforeEach(() => {
    harness.callback = undefined;
  });

  afterEach(() => {
    cleanup();
  });

  it("login shows both errors initially and after submit", async () => {
    await renderLoginWithBothErrors();

    expect(screen.getByText("Enter a valid email address.").textContent).toBe(
      "Enter a valid email address."
    );
    expect(screen.getByText("Enter your password.").textContent).toBe(
      "Enter your password."
    );

    await submitForm();

    expect(screen.getByText("Enter a valid email address.").textContent).toBe(
      "Enter a valid email address."
    );
    expect(screen.getByText("Enter your password.").textContent).toBe(
      "Enter your password."
    );
  });

  it("login clears each corrected field error independently", async () => {
    await renderLoginWithBothErrors();

    await submitForm();

    await change("Email", "fixed.user@example.com");

    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    shown("Enter your password.");
    invalid("Email");

    await change("Password", "SomePassword123!");

    expect(screen.queryByText("Enter your password.")).toBeNull();
    invalid("Password");
  });

  it("login setup shows a QR code instead of the manual setup key", async () => {
    await renderAsync(LoginPage, {
      props: { data: loginData, form: loginEnrollmentForm() },
    });

    const image = screen.getByAltText(
      "QR code to add Catalyst OJT to your authenticator app"
    );

    expect(image.getAttribute("src")).toBe(
      "data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E"
    );
    expect(screen.queryByText("Manual setup key")).toBeNull();
    shown("AAAAA-BBBBB");
  });

  it("forgot password clears a corrected email error", async () => {
    await renderForgotWithEmailError();

    shown("Enter a valid email address.");

    await submitForm();

    shown("Enter a valid email address.");

    await change("Email", "fixed.user@example.com");

    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    invalid("Email");
  });

  it("reset password shows both errors initially and after submit", async () => {
    await renderResetWithBothErrors();

    expect(screen.getByText(policyMessage).textContent).toBe(policyMessage);
    expect(screen.getByText("Passwords do not match.").textContent).toBe(
      "Passwords do not match."
    );

    await submitForm();

    expect(screen.getByText(policyMessage).textContent).toBe(policyMessage);
    expect(screen.getByText("Passwords do not match.").textContent).toBe(
      "Passwords do not match."
    );
  });

  it("reset password clears each corrected field error independently", async () => {
    await renderResetWithBothErrors();

    await submitForm();

    await change("New password", "StrongPass123!");

    expect(screen.queryByText(policyMessage)).toBeNull();
    shown("Passwords do not match.");
    invalid("New password");

    await change("Repeat new password", "StrongPass123!");

    expect(screen.queryByText("Passwords do not match.")).toBeNull();
    invalid("Repeat new password");
  });

  it("login shows only the fresh password error after the email is corrected", async () => {
    const view = await renderLoginWithBothErrors();

    await submitForm();

    await change("Email", "fixed.user@example.com");

    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    shown("Enter your password.");
    invalid("Email");

    await view.rerender({
      data: loginData,
      form: loginPasswordErrorForm(),
    });
    await submitForm();

    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    shown("Enter your password.");
    invalid("Email");
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe(
      "true"
    );
  });

  it("forgot password keeps the corrected email clear on a fresh submit", async () => {
    const view = await renderForgotWithEmailError();

    await submitForm();

    await change("Email", "fixed.user@example.com");

    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    invalid("Email");

    await view.rerender({
      form: forgotThrottledForm(),
    });
    await submitForm();

    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    invalid("Email");
    shown("Too many requests. Wait a moment and try again.");
  });

  it("reset password shows a fresh confirm error on submit while the corrected password stays clear", async () => {
    const view = await renderResetWithBothErrors();

    await submitForm();

    await change("New password", "StrongPass123!");
    await change("Repeat new password", "AnotherPass123!");

    expect(screen.queryByText(policyMessage)).toBeNull();
    expect(screen.queryByText("Passwords do not match.")).toBeNull();
    invalid("New password");
    invalid("Repeat new password");

    await view.rerender({
      data: resetData,
      form: resetConfirmErrorForm(),
    });

    expect(screen.queryByText("Passwords do not match.")).toBeNull();

    await submitForm();

    expect(screen.queryByText(policyMessage)).toBeNull();
    shown("Passwords do not match.");
    invalid("New password");
    expect(
      screen.getByLabelText("Repeat new password").getAttribute("aria-invalid")
    ).toBe("true");
  });
});
