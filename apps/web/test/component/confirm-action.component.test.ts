import type { SubmitFunction as FormsSubmitFunction } from "$app/forms";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

interface SnippetArg {
  props: { onclick: () => void };
}

type Snippet = (anchor: Comment, arg?: () => SnippetArg) => void;

interface DialogProps {
  child?: Snippet;
  children?: Snippet;
  open?: boolean;
}

type ResultCallback = (info: {
  update: () => Promise<void>;
}) => Promise<void> | void;

type SubmitFunction = () => ResultCallback;

interface Harness {
  callback: SubmitFunction | undefined;
  rootProps: DialogProps | undefined;
  setOpen: ((open: boolean) => void) | undefined;
}

const harness = vi.hoisted<Harness>(() => ({
  callback: undefined,
  rootProps: undefined,
  setOpen: undefined,
}));

const { dialogModuleSpecifier } = vi.hoisted(() => ({
  dialogModuleSpecifier: "#lib/components/ui/dialog/index.js",
}));

const renderSnippet = (
  snippet: Snippet | undefined,
  anchor: Comment,
  arg?: () => SnippetArg
) => {
  if (snippet) {
    snippet(anchor, arg);
  }
};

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

    const wrapped: SubmitFunction | undefined = submitHandler
      ? () =>
          async ({ update }) => {
            const action = new URL(node.action, "http://localhost/");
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

    harness.callback = wrapped;

    return { destroy: () => {} };
  },
}));

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

vi.mock(import(dialogModuleSpecifier), () => ({
  Root: (anchor: Comment, props: DialogProps) => {
    harness.rootProps = props;
    harness.setOpen = (open: boolean) => {
      props.open = open;
    };

    renderSnippet(props.children, anchor);
  },
  Trigger: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.child, anchor, () => ({
      props: {
        onclick: () => {
          harness.setOpen?.(true);
        },
      },
    }));
  },
  Content: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Close: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.child, anchor, () => ({
      props: {
        onclick: () => {
          harness.setOpen?.(false);
        },
      },
    }));
  },
  Title: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Description: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Portal: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Overlay: () => {},
}));

const { default: ConfirmAction } =
  await import("../../src/lib/admin/components/confirm-action.svelte");

const props = {
  action: "/admin/memberships/remove",
  label: "Remove member",
  title: "Remove member?",
  description: "The member loses access immediately.",
  submitLabel: "Remove",
};

const renderConfirm = async () => {
  render(ConfirmAction, { props });
  await fireEvent.click(screen.getByRole("button", { name: props.label }));

  const submit = screen.getByRole("button", { name: props.submitLabel });

  if (!(submit instanceof HTMLButtonElement)) {
    throw new TypeError("submit button not found");
  }

  return submit;
};

const startSubmit = async (submit: HTMLButtonElement) => {
  const form = submit.closest("form");

  if (!(form instanceof HTMLFormElement)) {
    throw new TypeError("form not found");
  }

  await fireEvent.submit(form);

  if (harness.callback === undefined) {
    throw new TypeError("enhance callback not captured");
  }

  return harness.callback();
};

const expectSubmitState = (
  submit: HTMLButtonElement,
  expected: { busy: boolean; label: string }
) => {
  expect(submit.disabled).toStrictEqual(expected.busy);
  expect(submit.getAttribute("aria-busy")).toBe(String(expected.busy));
  expect(submit.textContent?.trim()).toBe(expected.label);
};

describe("ConfirmAction pending feedback", () => {
  beforeEach(() => {
    harness.callback = undefined;
    harness.rootProps = undefined;
    harness.setOpen = undefined;
  });

  it("shows the submit label, enabled, with the dialog open before the POST starts", async () => {
    const submit = await renderConfirm();

    expectSubmitState(submit, { busy: false, label: props.submitLabel });
    expect([harness.rootProps?.open]).toStrictEqual([true]);
  });

  it("shows a disabled button, busy state, and gerund label while the POST is in flight", async () => {
    const submit = await renderConfirm();

    await startSubmit(submit);

    expectSubmitState(submit, { busy: true, label: "Submitting\u2026" });
    expect([harness.rootProps?.open]).toStrictEqual([true]);
  });

  it("clears pending state and closes once after a successful outcome", async () => {
    const submit = await renderConfirm();
    const submitHandler = await startSubmit(submit);

    expectSubmitState(submit, { busy: true, label: "Submitting\u2026" });

    await submitHandler({
      update: async () => {
        await tick();
      },
    });
    await tick();

    expectSubmitState(submit, { busy: false, label: props.submitLabel });
    expect([harness.rootProps?.open]).toStrictEqual([false]);
  });

  it("clears pending state and closes once after a failed outcome", async () => {
    const submit = await renderConfirm();
    const submitHandler = await startSubmit(submit);

    expectSubmitState(submit, { busy: true, label: "Submitting\u2026" });

    const outcome = submitHandler({
      update: async () => {
        await Promise.reject(new Error("action failed"));
      },
    });

    await Promise.resolve(outcome).catch(() => null);
    await tick();

    expectSubmitState(submit, { busy: false, label: props.submitLabel });
    expect([harness.rootProps?.open]).toStrictEqual([false]);
  });
});
