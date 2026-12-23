import type { SubmitFunction } from "$app/forms";
import { PASSWORD_POLICY_MESSAGE } from "@catalyst-v2/auth/password-policy";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

type Submit = (options: { update: () => Promise<void> }) => Promise<void>;

type EnhanceCallback = (event: Event) => Submit | undefined;

interface Harness {
  callback: EnhanceCallback | undefined;
}

const harness: Harness = vi.hoisted(() => ({
  callback: undefined,
}));

const checkboxPath = vi.hoisted(
  () => "#lib/components/ui/checkbox/index.js" as const
);

const modeWatcherPath = vi.hoisted(() => "mode-watcher" as const);

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import(modeWatcherPath), () => ({
  mode: { current: "light" },
  toggleMode: () => {},
}));

vi.mock(import(checkboxPath), () => ({
  Checkbox: () => ({}),
}));

vi.mock(import("$app/forms"), () => ({
  enhance: <
    Success extends Record<string, unknown> | undefined,
    Failure extends Record<string, unknown> | undefined,
  >(
    ...args: [HTMLFormElement, SubmitFunction<Success, Failure> | undefined]
  ) => {
    const [formElement, submitHandler] = args;

    harness.callback = () => {
      const action = new URL("http://localhost/");
      const formData = new FormData();

      const submitted = submitHandler?.({
        action,
        cancel: () => {},
        controller: new AbortController(),
        formData,
        formElement,
        submitter: null,
      });

      return async (options) => {
        const submit = (await submitted) ?? undefined;

        if (!submit) {
          return;
        }

        await submit({
          action,
          formData,
          formElement,
          result: { location: "/", status: 200, type: "success" },
          update: options.update,
        });
      };
    };

    return { destroy: () => {} };
  },
}));

const { default: Page } =
  await import("../../src/routes/(auth)/sign-up/company-representative/+page.svelte");

interface FieldErrors {
  acceptTerms: string | undefined;
  address: string | undefined;
  companyName: string | undefined;
  contactName: string | undefined;
  email: string | undefined;
  industry: string | undefined;
  password: string | undefined;
}

interface EmployerForm {
  error: undefined;
  errors: FieldErrors;
  sent: boolean;
  values: FormValues;
}

interface FormValues {
  acceptTerms: boolean;
  address: string;
  companyName: string;
  contactName: string;
  email: string;
  industry: string;
}

const emptyValues: FormValues = {
  acceptTerms: false,
  address: "",
  companyName: "",
  contactName: "",
  email: "",
  industry: "",
};

const serverErrors = {
  acceptTerms: "Accept the Terms and Conditions to continue.",
  address: "Enter the office address, including city.",
  companyName: "Enter the company name.",
  contactName: "Enter the contact person name.",
  email: "Enter a valid work email address.",
  industry: "Enter the company industry.",
  password: PASSWORD_POLICY_MESSAGE,
} satisfies FieldErrors;

const noErrors = {
  acceptTerms: undefined,
  address: undefined,
  companyName: undefined,
  contactName: undefined,
  email: undefined,
  industry: undefined,
  password: undefined,
} satisfies FieldErrors;

const formWith: (errors: FieldErrors, values?: FormValues) => EmployerForm = (
  errors,
  values
) => ({
  error: undefined,
  errors,
  sent: false,
  values: values ?? emptyValues,
});

const renderPage = (form: EmployerForm = formWith(serverErrors)) =>
  render(Page, { props: { form } });

const submitForm = async () => {
  await harness.callback?.(new Event("submit"))?.({ update: async () => {} });
};

describe("Employer sign-up server field errors", () => {
  beforeEach(() => {
    harness.callback = undefined;
  });

  afterEach(() => {
    cleanup();
  });

  it("shows every friendly error after an empty submit", async () => {
    renderPage();

    await submitForm();

    for (const message of Object.values(serverErrors)) {
      expect(screen.getByText(message).textContent).toBe(message);
    }

    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe(
      "true"
    );
  });

  it("clears a corrected field error while keeping other server errors and aria-invalid visible", async () => {
    renderPage();

    expect(screen.getByText("Enter the company name.").textContent).toBe(
      "Enter the company name."
    );

    await submitForm();

    await fireEvent.input(screen.getByLabelText("Company name"), {
      target: { value: "Acme Corporation" },
    });

    expect(screen.queryByText("Enter the company name.")).toBeNull();
    expect(
      screen.getByLabelText("Company name").getAttribute("aria-invalid")
    ).toBeNull();
    expect(screen.getByText("Enter the company industry.").textContent).toBe(
      "Enter the company industry."
    );
    expect(screen.getByLabelText("Industry").getAttribute("aria-invalid")).toBe(
      "true"
    );
  });

  it("keeps the password policy error and aria-invalid after a weak submit clears the field", async () => {
    renderPage(formWith({ ...noErrors, password: PASSWORD_POLICY_MESSAGE }));

    await fireEvent.input(screen.getByLabelText("Password"), {
      target: { value: "weak" },
    });
    await submitForm();

    expect(screen.getByText(PASSWORD_POLICY_MESSAGE).textContent).toBe(
      PASSWORD_POLICY_MESSAGE
    );
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe(
      "true"
    );
    expect(
      screen.getByLabelText("Password").getAttribute("aria-describedby")
    ).toBe("password-error password-requirements");
    expect(screen.getByLabelText("Password")).toHaveProperty("value", "");
    expect(screen.queryByText("Enter the company name.")).toBeNull();
  });

  it("hides a password error on edit and evaluates a fresh submit against the corrected value", async () => {
    const view = renderPage(
      formWith({ ...noErrors, password: PASSWORD_POLICY_MESSAGE })
    );

    await fireEvent.input(screen.getByLabelText("Password"), {
      target: { value: "weak" },
    });
    await submitForm();

    expect(screen.getByText(PASSWORD_POLICY_MESSAGE).textContent).toBe(
      PASSWORD_POLICY_MESSAGE
    );

    await fireEvent.input(screen.getByLabelText("Password"), {
      target: { value: "Str0ng!Pass1" },
    });

    expect(screen.queryByText(PASSWORD_POLICY_MESSAGE)).toBeNull();
    expect(
      screen.getByLabelText("Password").getAttribute("aria-invalid")
    ).toBeNull();

    await view.rerender({ form: formWith(noErrors) });
    await submitForm();

    expect(screen.queryByText(PASSWORD_POLICY_MESSAGE)).toBeNull();

    const button = screen.getByRole("button", {
      name: "Create company account",
    });

    expect(button.getAttribute("disabled")).toBeNull();
  });
});
