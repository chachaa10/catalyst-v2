import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/svelte";
import { tick } from "svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

type Result =
  | { readonly ok: true; readonly redirect: string }
  | {
      readonly ok: false;
      readonly code: "CONFLICT" | "INTERNAL";
      readonly message: string;
    };

interface Harness {
  calls: { token: string }[];
  failure: Error | null;
  invalidations: number;
  result: Result;
  toasts: { text: string; tone: string }[];
}

const harness = vi.hoisted<Harness>(() => ({
  calls: [],
  failure: null,
  invalidations: 0,
  result: { ok: true, redirect: "/student" },
  toasts: [],
}));

const alertDialogPath = vi.hoisted(
  () => "#lib/components/ui/alert-dialog/index.js" as const
);

const checkboxPath = vi.hoisted(
  () => "#lib/components/ui/checkbox/index.js" as const
);

const clientPath = vi.hoisted(
  () => "#lib/features/terms/acknowledge-terms.ts" as const
);

const toastPath = vi.hoisted(() => "#lib/feedback/action-toast.ts" as const);

vi.mock(import("$app/navigation"), () => ({
  invalidateAll: async () => {
    harness.invalidations += 1;

    return Promise.resolve();
  },
}));

vi.mock(import(clientPath), () => ({
  acknowledgeTerms: async (input: { token: string }) => {
    harness.calls.push(input);

    if (harness.failure !== null) {
      return Promise.reject(harness.failure);
    }

    return Promise.resolve(harness.result);
  },
}));

vi.mock(import(toastPath), () => ({
  actionToast: (feedback: { text: string; tone: string }) => {
    harness.toasts.push(feedback);
  },
}));

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import(alertDialogPath), () => ({
  Root: (anchor: Comment, props: { children?: Snippet; open?: boolean }) => {
    renderSnippet(props.children, anchor);
  },
  Content: (anchor: Comment, props: { children?: Snippet }) => {
    renderSnippet(props.children, anchor);
  },
  Title: (anchor: Comment, props: { children?: Snippet }) => {
    renderSnippet(props.children, anchor);
  },
  Description: (anchor: Comment, props: { children?: Snippet }) => {
    renderSnippet(props.children, anchor);
  },
}));

type Snippet = (anchor: Comment) => void;

const renderSnippet = (snippet: Snippet | undefined, anchor: Comment) => {
  if (snippet) {
    snippet(anchor);
  }
};

vi.mock(import(checkboxPath), () => ({
  Checkbox: (
    anchor: Node,
    props: {
      checked?: boolean;
      disabled?: boolean;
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
    input.disabled = props.disabled === true;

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
        input.disabled = next.disabled === true;
      },
      destroy() {
        input.remove();
      },
    };
  },
}));

const { default: TermsAcceptanceDialog } =
  await import("../../src/lib/features/terms/terms-acceptance-dialog.svelte");

const terms: App.TermsHoldState = {
  copy: {
    summary: "These Terms govern your use of Catalyst.",
    title: "Terms and Conditions",
    updated: "1 January 2027",
    version: "2.0",
  },
  hold: { token: "hold-token", version: "2.0" },
};

const agreementLabel =
  "I agree to the Terms and Conditions and acknowledge that I have read the Data Privacy Notice";

const getCheckbox = () =>
  screen.getByRole<HTMLInputElement>("checkbox", { name: agreementLabel });

const getButton = () =>
  screen.getByRole<HTMLButtonElement>("button", {
    name: "Accept and continue",
  });

const accept = async () => {
  await fireEvent.click(getCheckbox());
  await tick();
  await fireEvent.click(getButton());
  await tick();
};

describe("TermsAcceptanceDialog", () => {
  beforeEach(() => {
    harness.calls.length = 0;
    harness.failure = null;
    harness.invalidations = 0;
    harness.result = { ok: true, redirect: "/student" };
    harness.toasts.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it("renders terms and privacy links with the current version", () => {
    render(TermsAcceptanceDialog, { props: { terms } });

    expect(screen.getByText(/Review and accept policies/u)).toBeTruthy();
    expect(screen.queryByText("Version 2.0")).toBeNull();
    expect(screen.queryByText("Updated 1 January 2027")).toBeNull();

    const termsLink = screen.getByRole("link", {
      name: /Terms and Conditions/u,
    });

    const privacyLink = screen.getByRole("link", {
      name: /Data Privacy Notice/u,
    });

    expect({
      privacyHref: privacyLink.getAttribute("href"),
      privacyTarget: privacyLink.getAttribute("target"),
      termsHref: termsLink.getAttribute("href"),
      termsTarget: termsLink.getAttribute("target"),
    }).toStrictEqual({
      privacyHref: "/privacy",
      privacyTarget: "_blank",
      termsHref: "/terms-and-conditions",
      termsTarget: "_blank",
    });
  });

  it("requires the checkbox before accepting", async () => {
    render(TermsAcceptanceDialog, { props: { terms } });

    expect(getButton().disabled).toBeTruthy();
    await fireEvent.click(getCheckbox());
    await tick();
    expect(getButton().disabled).toBeFalsy();
  });

  it("submits the hold token and refreshes the page", async () => {
    render(TermsAcceptanceDialog, { props: { terms } });

    await accept();

    await waitFor(() => {
      expect(harness.invalidations).toBe(1);
    });
    expect(harness.calls).toStrictEqual([{ token: "hold-token" }]);
    expect(harness.toasts).toStrictEqual([
      { text: "Terms accepted. You can continue.", tone: "success" },
    ]);
  });

  it("shows command failures without refreshing", async () => {
    harness.result = {
      code: "INTERNAL",
      message: "Could not record your Terms acknowledgement. Try again.",
      ok: false,
    };
    render(TermsAcceptanceDialog, { props: { terms } });

    await accept();

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent?.trim()).toBe(
        "Could not record your Terms acknowledgement. Try again."
      );
    });
    expect(harness.invalidations).toBe(0);
    expect(harness.toasts).toStrictEqual([]);
  });

  it("refreshes the hold when the Terms changed", async () => {
    harness.result = {
      code: "CONFLICT",
      message: "The Terms changed. Read the current Terms and try again.",
      ok: false,
    };
    render(TermsAcceptanceDialog, { props: { terms } });

    await accept();

    await waitFor(() => {
      expect(harness.invalidations).toBe(1);
    });
    expect(screen.getByRole("alert").textContent?.trim()).toBe(
      "The Terms changed. Read the current Terms and try again."
    );
    await waitFor(() => {
      expect(getButton().disabled).toBeTruthy();
    });
  });

  it("does not render content without a hold", () => {
    render(TermsAcceptanceDialog, { props: { terms: null } });

    expect(screen.queryByText(/Review and accept policies/u)).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
