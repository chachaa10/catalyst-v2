import type { SubmitFunction } from "$app/forms";
import { render, screen } from "@testing-library/svelte";
import { SvelteComponent, tick } from "svelte";
import type { LegacyComponentType } from "svelte/legacy";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

type SubmitCallback = (input: { update: () => Promise<void> }) => Promise<void>;

interface Harness {
  call: SubmitCallback | undefined;
}

const harness = vi.hoisted<Harness>(() => ({ call: undefined }));

vi.mock(import("$app/forms"), () => ({
  enhance: <
    Success extends Record<string, unknown> | undefined,
    Failure extends Record<string, unknown> | undefined,
  >(
    formElement: HTMLFormElement,
    handler?: SubmitFunction<Success, Failure>
  ) => {
    harness.call = async ({ update }) => {
      const action = new URL(formElement.action, "http://localhost/");
      const formData = new FormData(formElement);

      const submitted = handler?.({
        action,
        cancel: () => {},
        controller: new AbortController(),
        formData,
        formElement,
        submitter: null,
      });

      const proceed = await submitted;

      if (proceed === undefined) {
        return;
      }

      await proceed({
        action,
        formData,
        formElement,
        result: { location: "/", status: 200, type: "success" },
        update,
      });
    };

    return { destroy: () => {} };
  },
}));

const stubComponent: LegacyComponentType = Object.assign(
  () => ({}),
  SvelteComponent
);

const selectPath = vi.hoisted(
  () => "#lib/components/ui/select/index.js" as const
);

vi.mock(import(selectPath), () => ({
  Root: stubComponent,
  Trigger: stubComponent,
  Value: stubComponent,
  Content: stubComponent,
  Item: stubComponent,
  Group: stubComponent,
}));

const { default: AssignmentForm } =
  await import("../../src/lib/features/admin/components/verification-assignment-form.svelte");

const renderForm = async () => {
  render(AssignmentForm, {
    props: {
      auditors: [
        { id: "auditor-1", name: "Auditor One" },
        { id: "auditor-2", name: "Auditor Two" },
      ],
      companyName: "Acme Corp",
      reference: "REF-1",
    },
  });

  const submit = await screen.findByRole("button", {
    name: "Reassign request",
  });

  if (!(submit instanceof HTMLButtonElement)) {
    throw new TypeError("submit button not found");
  }

  return submit;
};

const buttonState = (button: HTMLButtonElement) => ({
  ariaBusy: button.getAttribute("aria-busy"),
  disabled: button.disabled,
  label: button.textContent?.trim(),
});

describe("verification assignment form", () => {
  afterEach(() => {
    harness.call = undefined;
  });

  it("keeps pending state until settlement and maps rejection inline", async () => {
    const submit = await renderForm();
    const deferred = Promise.withResolvers<undefined>();

    if (harness.call === undefined) {
      throw new TypeError("enhance callback not captured");
    }

    const outcome = harness.call({
      update: async () => {
        await deferred.promise;
      },
    });

    await tick();

    expect(buttonState(submit)).toStrictEqual({
      ariaBusy: "true",
      disabled: true,
      label: "Reassigning…",
    });

    deferred.reject(new Error("network failed"));
    await outcome;
    await tick();

    expect(buttonState(submit)).toStrictEqual({
      ariaBusy: "false",
      disabled: false,
      label: "Reassign request",
    });
    expect(screen.getByRole("alert").textContent).toBe(
      "Could not reassign this request. Try again."
    );
  });

  it("clears pending state after a successful outcome", async () => {
    const submit = await renderForm();

    if (harness.call === undefined) {
      throw new TypeError("enhance callback not captured");
    }

    const resolved = Promise.withResolvers<undefined>();
    resolved.resolve(undefined);

    await harness.call({
      update: async () => {
        await resolved.promise;
      },
    });
    await tick();

    expect(buttonState(submit)).toStrictEqual({
      ariaBusy: "false",
      disabled: false,
      label: "Reassign request",
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
