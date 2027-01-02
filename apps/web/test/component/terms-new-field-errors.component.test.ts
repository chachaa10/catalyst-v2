import type { SubmitFunction } from "$app/forms";
import { cleanup, fireEvent, screen } from "@testing-library/svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { renderAsync } from "./render-async.ts";

type Submit = (options: { update: () => Promise<void> }) => Promise<void>;

type EnhanceCallback = (event: Event) => Submit | undefined;

interface Harness {
  callback: EnhanceCallback | undefined;
}

const harness: Harness = vi.hoisted(() => ({
  callback: undefined,
}));

const pageHeaderPath = vi.hoisted(
  () => "#lib/features/admin/components/admin-page-header.svelte" as const
);

const selectPath = vi.hoisted(
  () => "#lib/components/ui/select/index.js" as const
);

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import(pageHeaderPath), () => ({
  default: () => ({}),
}));

vi.mock(import(selectPath), () => ({
  Root: () => ({}),
  Trigger: () => ({}),
  Value: () => ({}),
  Content: () => ({}),
  Item: () => ({}),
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
  await import("../../src/routes/(admin)/admin/terms/new/+page.svelte");

interface TermRange {
  endsAt: string;
  id: string;
  startsAt: string;
}

interface ActorInput {
  assignmentId: string;
  role: "admin";
  scopeId: string | null;
  scopeType: "global";
  userId: string;
}

interface PageDataInput {
  actor: ActorInput;
  deferred: Promise<{ termRanges: TermRange[] }>;
  failedNotices: number;
  flash: null;
  term: null;
  unreadNotices: number;
  user: { email: string; name: string };
}

const errors = {
  endsAt: "Enter an end date.",
  startsAt: "Enter a start date.",
};

const pageData: (termRanges: TermRange[]) => PageDataInput = (termRanges) => ({
  actor: {
    assignmentId: "assignment-1",
    role: "admin",
    scopeId: null,
    scopeType: "global",
    userId: "user-1",
  },
  failedNotices: 0,
  flash: null,
  deferred: Promise.resolve({ termRanges }),
  term: null,
  unreadNotices: 0,
  user: { email: "admin@example.com", name: "Admin" },
});

const renderPage = async (
  termRanges: TermRange[] = [],
  fieldErrors: Record<string, string> = errors
) =>
  await renderAsync(Page, {
    props: {
      data: pageData(termRanges),
      form: { fieldErrors },
    },
  });

const submitForm = async () => {
  await harness.callback?.(new Event("submit"))?.({ update: async () => {} });
};

const setDate = async (label: string, value: string) => {
  await fireEvent.input(screen.getByLabelText(label), {
    target: { value },
  });
};

describe("New term server field errors", () => {
  beforeEach(() => {
    harness.callback = undefined;
  });

  afterEach(() => {
    cleanup();
  });

  it("clears a corrected field error while keeping other server errors visible", async () => {
    await renderPage();

    await setDate("Start date", "2025-01-01");
    await setDate("End date", "2025-06-01");
    await submitForm();

    expect(screen.getByText("Enter a start date.").textContent).toBe(
      "Enter a start date."
    );
    expect(screen.getByText("Enter an end date.").textContent).toBe(
      "Enter an end date."
    );

    await setDate("Start date", "2025-02-01");

    expect(screen.queryByText("Enter a start date.")).toBeNull();
    expect(screen.getByText("Enter an end date.").textContent).toBe(
      "Enter an end date."
    );
  });

  it("refreshes the submitted snapshot on every submit", async () => {
    await renderPage([], { startsAt: "Enter a start date." });

    await setDate("Start date", "2025-01-01");
    await setDate("End date", "2025-06-01");
    await submitForm();

    await setDate("Start date", "2025-02-01");
    expect(screen.queryByText("Enter a start date.")).toBeNull();

    await setDate("Start date", "2025-01-01");
    expect(screen.getByText("Enter a start date.").textContent).toBe(
      "Enter a start date."
    );
    expect(screen.queryByText("Enter an end date.")).toBeNull();

    await setDate("Start date", "2025-02-01");
    await submitForm();

    await setDate("Start date", "2025-01-01");
    expect(screen.queryByText("Enter a start date.")).toBeNull();
  });

  it("keeps client-side range and overlap errors working and submit enabled on overlap", async () => {
    await renderPage(
      [{ id: "term-1", startsAt: "2025-01-01", endsAt: "2025-12-31" }],
      {}
    );

    await setDate("Start date", "2025-06-01");
    await setDate("End date", "2025-09-01");

    expect(
      screen.getByText("Term dates overlap an existing term.").textContent
    ).toBe("Term dates overlap an existing term.");
    expect(
      screen.queryByText(
        "End date must be at least 3 months after the start date."
      )
    ).toBeNull();

    const button = screen.getByRole("button", { name: /Create term/u });

    expect(button.getAttribute("disabled")).toBeNull();

    await setDate("End date", "2025-07-01");

    expect(
      screen.getByText(
        "End date must be at least 3 months after the start date."
      ).textContent
    ).toBe("End date must be at least 3 months after the start date.");
    expect(
      screen.queryByText("Term dates overlap an existing term.")
    ).toBeNull();
  });
});
