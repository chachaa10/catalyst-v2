import { cleanup, fireEvent, screen, waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import type { PageData } from "../../src/routes/terms-and-conditions/$types";
import { renderAsync } from "./render-async.ts";

type CommandResult =
  | { readonly ok: true; readonly redirect: string }
  | {
      readonly ok: false;
      readonly code: "CONFLICT" | "INTERNAL";
      readonly message: string;
    };

interface Harness {
  calls: { token: string }[];
  deferred: PromiseWithResolvers<undefined> | null;
  failure: Error | null;
  goto: string[];
  result: CommandResult;
  toasts: { text: string; tone: string }[];
}

const harness: Harness = vi.hoisted(() => ({
  calls: [],
  deferred: null,
  failure: null,
  goto: [],
  result: { ok: true, redirect: "/student" },
  toasts: [],
}));

const actionToastPath = vi.hoisted(
  () => "#lib/feedback/action-toast.ts" as const
);

const checkboxPath = vi.hoisted(
  () => "#lib/components/ui/checkbox/index.js" as const
);

const remotePath = vi.hoisted(
  () =>
    "../../src/routes/terms-and-conditions/terms-acknowledgement.remote.ts" as const
);

vi.mock(import(actionToastPath), () => ({
  actionToast: (feedback: { text: string; tone: string }) => {
    harness.toasts.push(feedback);
  },
}));

vi.mock(import("$app/navigation"), () => ({
  goto: async (url: string | URL) => {
    harness.goto.push(String(url));
    await Promise.resolve();
  },
}));

vi.mock(import(remotePath), () => ({
  acknowledgeTermsForSession: async (input: { token: string }) => {
    harness.calls.push(input);

    if (harness.deferred !== null) {
      await harness.deferred.promise;
    }

    if (harness.failure !== null) {
      throw harness.failure;
    }

    return harness.result;
  },
}));

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import("mode-watcher"), () => ({
  ModeWatcher: () => ({}),
  mode: { current: "light" as const },
  toggleMode: () => {},
}));

vi.mock(import(checkboxPath), () => ({
  Checkbox: (
    anchor: Node,
    props: {
      checked?: boolean;
      id: string;
      name: string;
      value: string;
    }
  ) => {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = props.id;
    input.name = props.name;
    input.value = props.value;
    input.checked = props.checked === true;

    const syncChecked = () => {
      props.checked = input.checked;
    };

    input.addEventListener("change", syncChecked);
    input.addEventListener("click", syncChecked);
    anchor.parentNode?.insertBefore(input, anchor);

    return {
      update(next: typeof props) {
        input.id = next.id;
        input.name = next.name;
        input.value = next.value;
        input.checked = next.checked === true;
      },
      destroy() {
        input.remove();
      },
    };
  },
}));

const { default: Page } =
  await import("../../src/routes/terms-and-conditions/+page.svelte");

interface CopyInput {
  body: string | null;
  sections: readonly {
    id: string;
    paragraphs?: readonly string[];
    title: string;
  }[];
  summary: string;
  title: string;
  updated: string;
  version: string;
}

interface PageDataInput {
  copy: CopyInput;
  error: string | null;
  hold: { token: string; version: string } | null;
  signedIn: boolean;
}

const copy: CopyInput = {
  body: null,
  sections: [
    {
      id: "agreement",
      paragraphs: ["These Terms are an agreement with the School."],
      title: "Agreement to these Terms",
    },
  ],
  summary: "These Terms govern your use of Catalyst.",
  title: "Terms and Conditions",
  updated: "1 January 2027",
  version: "2.0",
};

const pageData = (overrides?: Partial<PageDataInput>) => {
  const payload = {
    copy,
    error: null,
    hold: { token: "hold-token", version: "2.0" },
    signedIn: true,
    ...overrides,
  };

  return {
    deferred: Promise.resolve(payload),
    signedIn: payload.signedIn,
    termsHold: null,
  } satisfies PageData;
};

const renderPage = async (data?: ReturnType<typeof pageData>) =>
  await renderAsync(Page, { props: { data: data ?? pageData() } });

const agreementLabel =
  "I agree to the Terms and Conditions and acknowledge that I have read the Data Privacy Notice";

const description = "Version 2.0. You must accept before you can use Catalyst.";

const getButton = () =>
  screen.getByRole<HTMLButtonElement>("button", {
    name: "Accept and continue",
  });

const getCheckbox = () =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: agreementLabel });

const submit = async (container: HTMLElement) => {
  const form = container.querySelector("form");

  if (form === null) {
    throw new Error("The Terms page has no submission form.");
  }

  await fireEvent.click(getButton());
  await tick();
};

const accept = async (container: HTMLElement) => {
  await fireEvent.change(getCheckbox(), { target: { checked: true } });
  await submit(container);
};

describe("Terms acknowledgement page", () => {
  beforeEach(() => {
    harness.calls.length = 0;
    harness.deferred = null;
    harness.failure = null;
    harness.goto.length = 0;
    harness.result = { ok: true, redirect: "/student" };
    harness.toasts.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the required checkbox label and copy description", async () => {
    const { container } = await renderPage();

    const checkbox = getCheckbox();

    expect([checkbox.checked, checkbox.name, checkbox.value]).toStrictEqual([
      false,
      "agree",
      "on",
    ]);
    expect(getButton()).toBeTruthy();
    expect(
      normalize(
        container.querySelector<HTMLLabelElement>('label[for="agree"]')
          ?.textContent
      )
    ).toBe(agreementLabel);
    expect(screen.getByText(description).textContent).toBe(description);
    expect(container.textContent).not.toContain("(optional)");
  });

  it("renders the title, stamp, and sections from copy", async () => {
    await renderPage();

    expect(screen.getByText("Terms and Conditions").textContent).toBe(
      "Terms and Conditions"
    );
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Agreement to these Terms",
      }).textContent
    ).toBe("Agreement to these Terms");
    expect(
      screen.getByText("Version 2.0 · Updated 1 January 2027")
    ).toBeTruthy();
  });

  it("renders a body-only copy as plain paragraphs", async () => {
    const { container } = await renderPage(
      pageData({
        copy: {
          ...copy,
          body: "First paragraph <b>kept as text</b>.\n\nSecond paragraph.",
          sections: [],
        },
      })
    );

    expect(
      screen.getByText("First paragraph <b>kept as text</b>.").textContent
    ).toBe("First paragraph <b>kept as text</b>.");
    expect(screen.getByText("Second paragraph.").textContent).toBe(
      "Second paragraph."
    );
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(description)).toBeTruthy();
  });

  it("shows an inline alert for a load failure", async () => {
    await renderPage(
      pageData({
        error: "Could not load the Terms. Try again later.",
        hold: null,
        signedIn: false,
      })
    );

    expect(screen.getByRole("alert").textContent?.trim()).toBe(
      "Could not load the Terms. Try again later."
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("shows pending feedback while the command runs", async () => {
    const { container } = await renderPage();
    const deferred = Promise.withResolvers<undefined>();
    harness.deferred = deferred;

    const pending = accept(container);
    const button = getButton();

    await waitFor(() => {
      expect(button.disabled).toBeTruthy();
    });

    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.textContent?.trim()).toBe("Accepting and continuing…");

    deferred.resolve(undefined);
    await pending;
  });

  it("clears pending feedback when the command succeeds", async () => {
    const { container } = await renderPage();
    const deferred = Promise.withResolvers<undefined>();
    harness.deferred = deferred;

    const pending = accept(container);
    const button = getButton();

    await waitFor(() => {
      expect(button.disabled).toBeTruthy();
    });

    deferred.resolve(undefined);
    await pending;
    await waitFor(() => {
      expect(button.disabled).toBeFalsy();
    });

    expect(button.getAttribute("aria-busy")).toBe("false");
    expect(button.textContent?.trim()).toBe("Accept and continue");
  });

  it("clears pending feedback when the command rejects", async () => {
    const { container } = await renderPage();
    harness.failure = new Error("offline");

    await accept(container);
    await tick();

    expect(getButton().disabled).toBeFalsy();
    expect(getButton().getAttribute("aria-busy")).toBe("false");
    expect(screen.getByRole("alert").textContent?.trim()).toBe(
      "Could not record your Terms acknowledgement. Try again."
    );
  });

  it.each([
    {
      code: "CONFLICT" as const,
      message: "The Terms changed. Read the current Terms and try again.",
    },
    {
      code: "INTERNAL" as const,
      message: "Could not record your Terms acknowledgement. Try again.",
    },
  ])("renders the $code message inline", async ({ code, message }) => {
    const { container } = await renderPage();
    harness.result = { code, message, ok: false };

    await accept(container);

    expect(screen.getByRole("alert").textContent?.trim()).toBe(message);
    expect(harness.goto).toStrictEqual([]);
    expect(harness.toasts).toStrictEqual([]);
  });

  it("toasts and navigates to the returned path on success", async () => {
    const { container } = await renderPage();
    harness.result = { ok: true, redirect: "/adviser" };

    await accept(container);

    expect(harness.calls).toStrictEqual([{ token: "hold-token" }]);
    expect(harness.toasts).toStrictEqual([
      { text: "Terms accepted. You can continue.", tone: "success" },
    ]);
    expect(harness.goto).toStrictEqual(["/adviser"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the print page button", async () => {
    await renderPage();

    expect(
      screen.getByRole("button", { name: "Print this page" })
    ).toBeTruthy();
  });
});

const normalize = (value: string | null | undefined) =>
  value?.replaceAll(/\s+/gu, " ").trim();
