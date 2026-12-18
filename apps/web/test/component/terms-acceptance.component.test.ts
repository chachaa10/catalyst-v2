import type { SubmitFunction } from "$app/forms";
import { cleanup, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

interface ActionResult {
  type: "redirect" | "success" | "failure" | "error";
  location?: string;
}

type Submit = (options: {
  result: ActionResult;
  update: () => Promise<void>;
}) => Promise<void>;

type EnhanceCallback = (event: Event) => Submit | undefined;

interface Harness {
  callback: EnhanceCallback | undefined;
  toasts: { text: string; tone: string }[];
}

const harness: Harness = vi.hoisted(() => ({
  callback: undefined,
  toasts: [],
}));

const actionToastPath = vi.hoisted(
  () => "#lib/feedback/action-toast.ts" as const
);

const checkboxPath = vi.hoisted(
  () => "#lib/components/ui/checkbox/index.js" as const
);

vi.mock(import(actionToastPath), () => ({
  actionToast: (feedback: { text: string; tone: string }) => {
    harness.toasts.push(feedback);
  },
}));

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import(checkboxPath), () => ({
  Checkbox: (
    anchor: Node,
    props: { id: string; name: string; value: string }
  ) => {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = props.id;
    input.name = props.name;
    input.value = props.value;
    anchor.parentNode?.insertBefore(input, anchor);

    return {
      update(next: typeof props) {
        input.id = next.id;
        input.name = next.name;
        input.value = next.value;
      },
      destroy() {
        input.remove();
      },
    };
  },
}));

const actionResultFor = (result: ActionResult) => {
  if (result.type === "redirect") {
    return {
      location: result.location ?? "/",
      status: 302,
      type: "redirect" as const,
    };
  }

  if (result.type === "failure") {
    return { location: "/", status: 400, type: "failure" as const };
  }

  if (result.type === "error") {
    return {
      error: { message: "Error", status: 500 },
      type: "error" as const,
    };
  }

  return { location: "/", status: 200, type: "success" as const };
};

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
          result: actionResultFor(options.result),
          update: options.update,
        });
      };
    };

    return { destroy: () => {} };
  },
}));

const { default: Page } =
  await import("../../src/routes/terms-and-conditions/+page.svelte");

interface PageDataInput {
  signedIn: boolean;
  pendingVersion: string | null;
}

type PageFormInput = { error: string } | null;

interface PagePropsInput {
  data: PageDataInput;
  form: PageFormInput;
}

const agreementLabel =
  "I agree to the Terms and Conditions and acknowledge that I have read the Data Privacy Notice";

const normalize = (value: string | null | undefined) =>
  value?.replaceAll(/\s+/gu, " ").trim();

const renderPage = (data?: PageDataInput, form?: PageFormInput) => {
  const pageProps: PagePropsInput = {
    data: data ?? { signedIn: true, pendingVersion: "1.0" },
    form: form ?? null,
  };

  return render(Page, { props: pageProps });
};

const submit = async (update: () => Promise<void>, result?: ActionResult) => {
  await harness.callback?.(new Event("submit"))?.({
    result: result ?? { type: "success" },
    update,
  });
};

const getButton = () =>
  screen.getByRole<HTMLButtonElement>("button", {
    name: "Accept and continue",
  });

describe("Terms acceptance form", () => {
  beforeEach(() => {
    harness.callback = undefined;
    harness.toasts.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it("shows one required agreement checkbox with exact label and description", () => {
    const { container } = renderPage();

    const checkbox = screen.getByRole<HTMLInputElement>("checkbox", {
      name: agreementLabel,
    });

    expect([checkbox.checked, checkbox.name, checkbox.value]).toStrictEqual([
      false,
      "agree",
      "on",
    ]);

    const label =
      container.querySelector<HTMLLabelElement>('label[for="agree"]');

    expect(normalize(label?.textContent)).toBe(agreementLabel);
    expect(
      normalize(
        screen.getByText(
          "Version 1.0. You must accept before you can use Catalyst."
        ).textContent
      )
    ).toBe("Version 1.0. You must accept before you can use Catalyst.");
    expect(container.textContent).not.toContain("(optional)");
  });

  it("shows pending feedback while submitting", async () => {
    renderPage();

    const button = getButton();

    const pending = Promise.withResolvers<undefined>();

    const inFlight = submit(async () => {
      await pending.promise;
    });

    await tick();

    expect(button.disabled).toBeTruthy();
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.textContent?.trim()).toBe("Accepting and continuing…");

    pending.resolve(undefined);
    await inFlight;
  });

  it("clears pending feedback on success", async () => {
    renderPage();

    const button = getButton();

    const pending = Promise.withResolvers<undefined>();

    const inFlight = submit(async () => {
      await pending.promise;
    });

    await tick();

    pending.resolve(undefined);
    await inFlight;
    await tick();

    expect(button.disabled).toBeFalsy();
    expect(button.getAttribute("aria-busy")).toBe("false");
    expect(button.textContent?.trim()).toBe("Accept and continue");
  });

  it("clears pending feedback on failure", async () => {
    renderPage();

    const button = getButton();

    const failed = submit(async () => {
      await Promise.reject(new Error("offline"));
    });

    await expect(failed).rejects.toThrow("offline");
    await tick();

    expect(button.disabled).toBeFalsy();
    expect(button.getAttribute("aria-busy")).toBe("false");
    expect(button.textContent?.trim()).toBe("Accept and continue");
  });

  it.each([
    "Sign in again to accept the Terms.",
    "Verify your email, then sign in again.",
    "Tick the box to accept the Terms and continue.",
    "The Terms changed. Read the current Terms and try again.",
  ])("renders the error %s exactly in gated and ungated states", (message) => {
    for (const testCase of [
      { formVisible: true, data: { signedIn: true, pendingVersion: "1.0" } },
      { formVisible: false, data: { signedIn: false, pendingVersion: null } },
    ]) {
      cleanup();
      renderPage(testCase.data, { error: message });

      expect(screen.getByRole("alert").textContent?.trim()).toBe(message);
      expect(
        screen.queryByRole("checkbox", { name: agreementLabel }) !== null
      ).toStrictEqual(testCase.formVisible);
      expect(screen.queryByRole("button") !== null).toStrictEqual(
        testCase.formVisible
      );
    }
  });

  it("toasts after a redirect and stays silent on fail or error results", async () => {
    renderPage();

    await submit(async () => {}, {
      type: "redirect",
      location: "/student",
    });
    await tick();

    expect(harness.toasts).toStrictEqual([
      { text: "Terms accepted. You can continue.", tone: "success" },
    ]);

    harness.toasts.length = 0;

    await submit(async () => {}, { type: "failure" });
    await tick();
    expect(harness.toasts).toStrictEqual([]);

    await submit(async () => {}, { type: "error" });
    await tick();
    expect(harness.toasts).toStrictEqual([]);
  });
});
