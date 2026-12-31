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
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
}

type SubmittedResult =
  | { location: string; status: number; type: "failure" }
  | { location: string; status: number; type: "success" };

type ResultCallback = (info: {
  result?: SubmittedResult;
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
  dialogModuleSpecifier: "#lib/components/ui/alert-dialog/index.js",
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
          async ({ result, update }) => {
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
              result: result ?? { location: "/", status: 200, type: "success" },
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
  Header: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Cancel: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Title: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Description: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
}));

const { default: ConfirmDialog } =
  await import("../../src/lib/components/shared/confirm-dialog.svelte");

const props = {
  action: "/admin/memberships/remove",
  label: "Remove member",
  title: "Remove member?",
  description: "The member loses access immediately.",
  submitLabel: "Remove",
};

const renderConfirm = async () => {
  render(ConfirmDialog, { props });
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

describe("ConfirmDialog pending feedback", () => {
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

describe("ConfirmDialog extensions", () => {
  beforeEach(() => {
    harness.callback = undefined;
    harness.rootProps = undefined;
    harness.setOpen = undefined;
  });

  it("forwards open changes through onOpenChange", async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();

    render(ConfirmDialog, { props: { ...props, onOpenChange } });
    await fireEvent.click(screen.getByRole("button", { name: props.label }));
    harness.rootProps?.onOpenChange?.(false);

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("calls onSubmit and keeps the dialog open when onResult handles a failure", async () => {
    const onSubmit = vi.fn<() => void>();
    const onResult = vi.fn<(context: { close: () => void }) => void>();

    render(ConfirmDialog, { props: { ...props, onResult, onSubmit } });
    await fireEvent.click(screen.getByRole("button", { name: props.label }));
    const submit = screen.getByRole("button", { name: props.submitLabel });

    if (!(submit instanceof HTMLButtonElement)) {
      throw new TypeError("submit button not found");
    }

    const submitHandler = await startSubmit(submit);

    expect(onSubmit).toHaveBeenCalledOnce();

    await submitHandler({
      result: {
        location: "/",
        status: 400,
        type: "failure",
      },
      update: async () => {
        await tick();
      },
    });
    await tick();

    expect(onResult).toHaveBeenCalledOnce();
    expectSubmitState(submit, { busy: false, label: props.submitLabel });
    expect([harness.rootProps?.open]).toStrictEqual([true]);
  });

  it("disables the trigger when triggerDisabled is true", () => {
    render(ConfirmDialog, { props: { ...props, triggerDisabled: true } });

    const trigger = screen.getByRole<HTMLButtonElement>("button", {
      name: props.label,
    });

    expect(trigger.disabled).toBeTruthy();
  });

  it("disables the submit button when submitDisabled is true", async () => {
    render(ConfirmDialog, { props: { ...props, submitDisabled: true } });
    await fireEvent.click(screen.getByRole("button", { name: props.label }));

    const submit = screen.getByRole<HTMLButtonElement>("button", {
      name: props.submitLabel,
    });

    expect(submit.disabled).toBeTruthy();
  });

  it("lets onResult close the dialog on success", async () => {
    const onResult = vi.fn<(context: { close: () => void }) => void>(
      (context) => {
        context.close();
      }
    );

    render(ConfirmDialog, { props: { ...props, onResult } });
    await fireEvent.click(screen.getByRole("button", { name: props.label }));
    const submit = screen.getByRole("button", { name: props.submitLabel });

    if (!(submit instanceof HTMLButtonElement)) {
      throw new TypeError("submit button not found");
    }

    const submitHandler = await startSubmit(submit);

    await submitHandler({
      update: async () => {
        await tick();
      },
    });
    await tick();

    expect(onResult).toHaveBeenCalledOnce();
    expect([harness.rootProps?.open]).toStrictEqual([false]);
  });
});
