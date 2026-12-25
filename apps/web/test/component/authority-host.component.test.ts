import type { SubmitFunction as FormsSubmitFunction } from "$app/forms";
import { cleanup, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

type Update = () => Promise<void>;

type RunAction = (update: Update) => Promise<void>;

interface CapturedForm {
  node: HTMLFormElement;
  run: RunAction | undefined;
}

interface Harness {
  forms: CapturedForm[];
}

const harness = vi.hoisted<Harness>(() => ({ forms: [] }));

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import("$app/forms"), () => ({
  enhance: <
    Success extends Record<string, unknown> | undefined,
    Failure extends Record<string, unknown> | undefined,
  >(
    ...args: [
      HTMLFormElement,
      FormsSubmitFunction<Success, Failure> | undefined,
    ]
  ) => {
    const [node, submitHandler] = args;

    const run = submitHandler
      ? async (update: Update) => {
          const action = new URL("/", "http://localhost/");
          const formData = new FormData(node);

          const submitted = await submitHandler({
            action,
            cancel: () => {},
            controller: new AbortController(),
            formData,
            formElement: node,
            submitter: null,
          });

          await submitted?.({
            action,
            formData,
            formElement: node,
            result: { location: "/", status: 200, type: "success" },
            update,
          });
        }
      : undefined;

    harness.forms.push({ node, run });

    return { destroy: () => {} };
  },
}));

const { default: AuthorityHost } =
  await import("../../src/lib/features/role-home/components/authority-host.svelte");

const host = {
  address: "Manila",
  own: false,
  registeredName: "Acme Corp",
  represented: true,
  slug: "acme",
};

const renderHost = () => {
  harness.forms.length = 0;
  render(AuthorityHost, { props: { host, student: false } });
};

const submitButton = () => {
  const button = screen.getByRole("button", { name: "Request replacement" });

  if (!(button instanceof HTMLButtonElement)) {
    throw new TypeError("submit button not found");
  }

  return button;
};

const runSubmit = () => {
  const form = harness.forms.at(0);

  if (form?.run === undefined) {
    throw new TypeError("submit form not found");
  }

  return form.run;
};

describe("authority host feedback", () => {
  afterEach(() => {
    cleanup();
  });

  it("keeps the submit disabled until the update settles", async () => {
    renderHost();
    const button = submitButton();
    const deferred = Promise.withResolvers<undefined>();

    const pending = runSubmit()(async () => {
      await deferred.promise;
    });

    await tick();
    expect(button.disabled).toBeTruthy();
    expect(button.getAttribute("aria-busy")).toBe("true");

    deferred.resolve(undefined);
    await pending;
    await tick();

    expect(button.disabled).toBeFalsy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an inline alert when the update fails", async () => {
    renderHost();
    const button = submitButton();

    await runSubmit()(async () => {
      await Promise.resolve();
      throw new Error("network");
    });
    await tick();

    expect(screen.getByRole("alert").textContent).toContain(
      "Could not submit the request. Try again."
    );
    expect(button.disabled).toBeFalsy();
  });
});
