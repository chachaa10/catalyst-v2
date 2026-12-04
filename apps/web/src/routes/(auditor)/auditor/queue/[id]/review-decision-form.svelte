<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { tick, untrack } from "svelte";

  import { LoadingButton } from "#lib/components/app/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";

  import type { ReviewFailure, ReviewScope } from "./review.js";
  import type { DecideValues } from "./schema.js";
  import { decideSchema } from "./schema.js";

  let {
    answer,
    caseId,
    disabled,
    failure,
    onDecide,
    revision,
    scope,
  }: {
    answer: DecideValues["decision"];
    caseId: string;
    disabled: boolean;
    failure: ReviewFailure | null;
    onDecide: (values: DecideValues) => Promise<boolean>;
    revision: string;
    scope: ReviewScope;
  } = $props();

  const initial = untrack(() => failure);

  const labels = {
    approved: "Approve",
    rejected: "Reject the request",
    returned: "Return the request",
  };

  const reasons = {
    approved: "",
    rejected: "Reject with a reason",
    returned: "Return for correction",
  };

  const placeholders = {
    approved: "",
    rejected: "The document is not a registration of this company.",
    returned: "The document date does not match the profile.",
  };

  let formElement: HTMLFormElement | undefined;

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const decideForm = createForm(() => ({
    defaultValues: {
      assignment: scope.assignmentId,
      decision: answer,
      expectedRevision: revision,
      reason: initial?.values?.reason ?? "",
      requestId: caseId,
    },
    onSubmit: async ({ formApi, value }) => {
      if (await onDecide(value)) {
        formApi.reset({ ...value, reason: "" });
      }
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement
        ?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
        ?.focus();
    },
    validators: { onBlur: decideSchema, onSubmit: decideSchema },
  }));

  const submitting = decideForm.useSelector((state) => state.isSubmitting);
</script>

<form
  action="?/decide"
  {@attach rememberForm}
  class="grid gap-3"
  method="post"
  onsubmit={(event) => {
    event.preventDefault();
    if (!disabled && !decideForm.state.isSubmitting) {
      void decideForm.handleSubmit();
    }
  }}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="decision" type="hidden" value={answer} />
  <input name="expectedRevision" type="hidden" value={revision} />
  <input name="requestId" type="hidden" value={caseId} />

  {#if answer !== "approved"}
    <decideForm.Field name="reason">
      {#snippet children(field)}
        {@const errors =
          initial?.fieldErrors?.reason ??
          field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for={`review-${answer}-reason`}>{reasons[answer]} *</Field.Label>
          <Input
            aria-describedby={errors.length ? `review-${answer}-error` : undefined}
            aria-invalid={errors.length ? true : undefined}
            autocomplete="off"
            id={`review-${answer}-reason`}
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder={placeholders[answer]}
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((message) => ({ message }))} id={`review-${answer}-error`} />
          {/if}
        </Field.Field>
      {/snippet}
    </decideForm.Field>
  {/if}

  <div class="flex justify-end">
    <LoadingButton
      disabled={disabled || submitting.current}
      loading={submitting.current}
      loadingLabel="Saving…"
      type="submit"
      variant={answer === "approved" ? "default" : "outline"}
    >
      {labels[answer]}
    </LoadingButton>
  </div>
</form>
