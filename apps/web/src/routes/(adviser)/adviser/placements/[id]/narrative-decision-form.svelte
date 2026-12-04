<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";

  import { ConfirmDialog } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";

  import { narrativeDecisionSchema } from "@/routes/(adviser)/adviser/adviser-schemas.js";
  import { emptyQueuePayload } from "@/routes/(adviser)/adviser/reviews/queue.js";
  import {
    reviewQueueOptions,
    writeReviewCase,
  } from "@/routes/(adviser)/adviser/reviews/review-query.js";

  import type { ReviewScope } from "@/routes/(adviser)/adviser/reviews/review-query.js";
  import type { PageProps } from "./$types";

  type AdvisoryNarrative = PageProps["data"]["placement"]["narratives"][number];

  let {
    disabled,
    gateOpen,
    narrative,
    scope,
    studentName,
  }: {
    disabled: boolean;
    gateOpen: boolean;
    narrative: AdvisoryNarrative;
    scope: ReviewScope;
    studentName: string;
  } = $props();

  const client = useQueryClient();
  const options = $derived(reviewQueueOptions(client, scope, emptyQueuePayload));

  const change = $derived.by(() => ({
    focusId: `review-narratives-${narrative.id}`,
    pendingLabel: "Saving the decision",
    removeOnSuccess: true,
  }));

  let acceptOpen = $state(false);
  let approved = $state(false);
  let failure = $state("");

  const write = async (values: Record<string, string>) => {
    const answer = await writeReviewCase(client, options, scope, {
      action: "decideNarrative",
      assignmentId: scope.assignmentId,
      change,
      values,
    });

    if (!answer.ok) {
      failure = answer.error;

      return false;
    }

    failure = "";

    return true;
  };

  const defaults = (decision: "accepted" | "returned") => ({
    assignment: scope.assignmentId,
    decision,
    reason: "",
    submissionId: narrative.id,
  });

  const acceptForm = createForm(() => ({
    defaultValues: defaults("accepted"),
    onSubmit: async ({ value }) => {
      if (!approved) {
        acceptOpen = true;

        return;
      }

      approved = false;
      await write(value);
    },
    onSubmitInvalid: () => {
      approved = false;
    },
    validators: { onSubmit: narrativeDecisionSchema },
  }));

  const returnForm = createForm(() => ({
    defaultValues: defaults("returned"),
    onSubmit: async ({ value, formApi }) => {
      if (await write(value)) {
        formApi.reset(defaults("returned"));
      }
    },
    validators: {
      onChange: narrativeDecisionSchema,
      onSubmit: narrativeDecisionSchema,
    },
  }));

  const returnMeta = returnForm.useSelector((state) => state.fieldMeta);

  const reasonErrors = $derived(
    (returnMeta.current.reason?.errors ?? [])
      .map((error) => error?.message ?? "")
      .filter((message) => message.length > 0)
  );

  const acceptBusy = acceptForm.useSelector((state) => state.isSubmitting);
  const returnBusy = returnForm.useSelector((state) => state.isSubmitting);
</script>

{#if failure}
  <p class="text-[13px] font-medium text-destructive" role="alert">{failure}</p>
{/if}

<div class="mt-3 grid gap-3 border-t border-border pt-3">
  <p class="text-[13px] leading-5 text-muted-foreground">
    An acceptance completes OJT for {studentName}.
  </p>
  <form
    action="?/decideNarrative"
    onsubmit={(event) => {
      event.preventDefault();
      if (!acceptBusy.current) {
        void acceptForm.handleSubmit();
      }
    }}
  >
    <input name="assignment" type="hidden" value={scope.assignmentId} />
    <acceptForm.Field name="submissionId">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </acceptForm.Field>
    <acceptForm.Field name="decision">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </acceptForm.Field>
    <Button
      disabled={!gateOpen || disabled || acceptBusy.current}
      type="submit"
    >
      Accept the finished report
    </Button>
  </form>
  <form
    action="?/decideNarrative"
    class="grid gap-2"
    novalidate
    onsubmit={(event) => {
      event.preventDefault();
      if (!returnBusy.current) {
        void returnForm.handleSubmit();
      }
    }}
  >
    <input name="assignment" type="hidden" value={scope.assignmentId} />
    <returnForm.Field name="submissionId">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </returnForm.Field>
    <returnForm.Field name="decision">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </returnForm.Field>
    <returnForm.Field name="reason">
      {#snippet children(field)}
        {@const error = reasonErrors[0]}
        <Field.Field data-invalid={error ? true : undefined}>
          <Field.Label for={`reason-${narrative.id}`}>Return with a reason</Field.Label>
          <Input
            aria-describedby={error ? `reason-${narrative.id}-error` : undefined}
            aria-invalid={error ? "true" : undefined}
            id={`reason-${narrative.id}`}
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="The signed PEF is missing."
            value={field.state.value}
          />
          {#if error}
            <Field.Error id={`reason-${narrative.id}-error`} errors={[{ message: error }]} />
          {/if}
        </Field.Field>
      {/snippet}
    </returnForm.Field>
    <div class="flex justify-end">
      <Button disabled={disabled || returnBusy.current} type="submit" variant="outline">Return the report</Button>
    </div>
  </form>
</div>

<ConfirmDialog
  bind:open={acceptOpen}
  confirmLabel="Accept and complete OJT"
  description={`This completes OJT for ${studentName}. The decision is final, and the official grade stays with the school.`}
  onConfirm={() => {
    approved = true;
    void acceptForm.handleSubmit();
  }}
  title="Accept the finished Narrative Report?"
/>
