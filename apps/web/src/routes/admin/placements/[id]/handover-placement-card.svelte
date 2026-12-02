<script lang="ts">
  import { deserialize } from "$app/forms"
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert"
  import type { AdviserOption } from "@catalyst-v2/core/placements"
  import { createForm } from "@tanstack/svelte-form"

  import { Button } from "#lib/components/ui/button/index.js"
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
  } from "#lib/components/ui/card/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"

  import type { ReassignPlacementForm } from "./schema.js"
  import { reassignPlacementSchema } from "./schema.js"

  let {
    advisers,
    currentAdviser,
    failure = "",
    values,
    onResult,
  }: {
    advisers: AdviserOption[];
    currentAdviser: string;
    failure?: string;
    values: ReassignPlacementForm;
    onResult: (data: Record<string, unknown>) => void;
  } = $props()

  let localFailure = $state("")

  const handoverForm = createForm(() => ({
    defaultValues: values,
    onSubmit: async ({ value }) => {
      localFailure = ""
      const response = await fetch(`?/reassign`, {
        body: new URLSearchParams({
          adviserId: value.adviserId,
          placementId: value.placementId,
          reason: value.reason,
        }),
        headers: { accept: "application/json", "x-sveltekit-action": "true" },
        method: "POST",
      })
      const result = deserialize<Record<string, unknown>, Record<string, unknown>>(
        await response.text()
      )
      if (result.type === "success" && result.data) {
        onResult(result.data)
        return
      }
      localFailure =
        result.type === "failure" && result.data && typeof result.data["error"] === "string"
          ? withoutBracketHint(result.data["error"])
          : "The placement was not moved. Try again."
    },
    validators: { onBlur: reassignPlacementSchema, onSubmit: reassignPlacementSchema },
  }))
  const submitting = handoverForm.useSelector((state) => state.isSubmitting)

  const messages = (errors: unknown[]) =>
    errors.map((entry) =>
      typeof entry === "object" && entry !== null && "message" in entry
        ? String((entry as { message: unknown }).message ?? "")
        : String(entry ?? "")
    ).filter(Boolean)

  const shownFailure = $derived(failure || localFailure)
</script>

<Card class="gap-3 py-4">
  <CardHeader class="px-4">
    <h2 class="text-xl leading-snug font-semibold">
      Hand the placement to a new adviser
    </h2>
    <CardDescription>
      The placement keeps its record, its recorded hours, and its decision
      history. The adviser of record is {currentAdviser}. That account loses
      access after the handover.
    </CardDescription>
  </CardHeader>

  <CardContent class="px-4">
    <form
      action="?/reassign"
      class="grid gap-3"
      method="post"
      novalidate
      onsubmit={(event) => {
        event.preventDefault()
        void handoverForm.handleSubmit()
      }}
    >
      <input name="placementId" type="hidden" value={values.placementId} />

      <handoverForm.Field name="adviserId">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="handover-adviser">New adviser</Field.Label>
            <NativeSelect
              aria-describedby={errors.length ? "handover-adviser-error" : undefined}
              aria-invalid={errors.length ? true : undefined}
              id="handover-adviser"
              name={field.name}
              onchange={(event) => field.handleChange(event.currentTarget.value)}
              value={field.state.value}
            >
              <NativeSelectOption value="">Choose the new adviser</NativeSelectOption>
              {#each advisers as adviser (adviser.id)}
                <NativeSelectOption value={adviser.id}>
                  {adviser.name}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
            {#if errors.length}
              <Field.Error errors={errors.map((message) => ({ message }))} id="handover-adviser-error" />
            {/if}
          </Field.Field>
        {/snippet}
      </handoverForm.Field>

      <handoverForm.Field name="reason">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length || shownFailure ? true : undefined}>
            <Field.Label for="handover-reason">Reason</Field.Label>
            <Textarea
              aria-describedby={errors.length || shownFailure
                ? "handover-reason-hint handover-reason-error handover-failure"
                : "handover-reason-hint"}
              aria-invalid={errors.length || shownFailure ? "true" : undefined}
              aria-required="true"
              id="handover-reason"
              maxlength={500}
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              placeholder="Why does the adviser change?"
              value={field.state.value}
            />
            <p class="text-[13px] leading-5 text-muted-foreground">
              Required. Use 5 characters or more. The audit row holds both advisers
              and the reason.
            </p>
            {#if errors.length}
              <Field.Error errors={errors.map((message) => ({ message }))} id="handover-reason-error" />
            {/if}
            {#if shownFailure}
              <p
                class="flex items-start gap-2 text-sm font-medium text-danger-ink"
                id="handover-failure"
                role="alert"
              >
                <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {shownFailure}
              </p>
            {/if}
          </Field.Field>
        {/snippet}
      </handoverForm.Field>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          class="h-10"
          disabled={submitting.current}
          type="submit"
          variant="outline"
        >
          Hand over the placement
        </Button>
      </div>
    </form>
  </CardContent>
</Card>
