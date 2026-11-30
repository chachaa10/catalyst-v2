<script lang="ts">
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert"
  import type { AdviserOption } from "@catalyst-v2/core/placements"
  import { untrack } from "svelte"
  import type { SuperValidated } from "sveltekit-superforms"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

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
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { ReassignPlacementForm } from "./schema.js"
  import { reassignPlacementSchema } from "./schema.js"

  let {
    advisers,
    currentAdviser,
    failure = "",
    form,
  }: {
    advisers: AdviserOption[]
    currentAdviser: string
    failure?: string
    form: SuperValidated<ReassignPlacementForm>
  } = $props()

  const {
    enhance: formEnhance,
    errors,
    form: formData,
    submitting,
  } = untrack(() =>
    superForm(form, {
      validationMethod: "onblur",
      validators: zod4Client(reassignPlacementSchema),
    })
  )

  const adviserError = $derived(fieldErrors($errors.adviserId)[0]?.message ?? "")
  const reasonError = $derived(fieldErrors($errors.reason)[0]?.message ?? "")
  const invalidReason = $derived(reasonError !== "" || failure !== "")
  const describedBy = $derived(
    [
      reasonError === "" ? "" : "handover-reason-error",
      failure === "" ? "" : "handover-failure",
    ]
      .filter((id) => id !== "")
      .join(" ") || undefined
  )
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
      use:formEnhance
    >
      <input
        name="placementId"
        type="hidden"
        value={$formData.placementId}
      />

      <Field.Field data-invalid={adviserError ? true : undefined}>
        <Field.Label for="handover-adviser">New adviser</Field.Label>
        <NativeSelect
          aria-describedby={adviserError
            ? "handover-adviser-error"
            : undefined}
          aria-invalid={adviserError ? true : undefined}
          bind:value={$formData.adviserId}
          class="w-full"
          id="handover-adviser"
          name="adviserId"
        >
          <NativeSelectOption value="">Choose the new adviser</NativeSelectOption>
          {#each advisers as adviser (adviser.id)}
            <NativeSelectOption value={adviser.id}>
              {adviser.name}
            </NativeSelectOption>
          {/each}
        </NativeSelect>
        <Field.Error
          errors={fieldErrors($errors.adviserId)}
          id="handover-adviser-error"
        />
      </Field.Field>

      <Field.Field data-invalid={invalidReason ? true : undefined}>
        <Field.Label for="handover-reason">Reason</Field.Label>
        <Textarea
          aria-describedby={describedBy}
          aria-invalid={invalidReason ? "true" : undefined}
          aria-required="true"
          bind:value={$formData.reason}
          id="handover-reason"
          maxlength={500}
          name="reason"
          placeholder="Why does the adviser change?"
        />
        <p class="text-[13px] leading-5 text-muted-foreground">
          Required. Use 5 characters or more. The audit row holds both advisers
          and the reason.
        </p>
        <Field.Error
          errors={fieldErrors($errors.reason)}
          id="handover-reason-error"
        />
        {#if failure}
          <p
            class="flex items-start gap-2 text-sm font-medium text-danger-ink"
            id="handover-failure"
            role="alert"
          >
            <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {failure}
          </p>
        {/if}
      </Field.Field>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          class="h-10"
          disabled={$submitting}
          type="submit"
          variant="outline"
        >
          Hand over the placement
        </Button>
      </div>
    </form>
  </CardContent>
</Card>
