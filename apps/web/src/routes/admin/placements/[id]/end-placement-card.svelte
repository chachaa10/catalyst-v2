<script lang="ts">
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert"
  import { untrack } from "svelte"
  import type { SuperValidated } from "sveltekit-superforms"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { DatePicker } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
  } from "#lib/components/ui/card/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { EndPlacementForm } from "./schema.js"
  import { endPlacementSchema } from "./schema.js"

  let {
    failure = "",
    form,
  }: { failure?: string; form: SuperValidated<EndPlacementForm> } = $props()

  const {
    enhance: formEnhance,
    errors,
    form: formData,
    submitting,
  } = untrack(() =>
    superForm(form, {
      validationMethod: "onblur",
      validators: zod4Client(endPlacementSchema),
    })
  )

  const dateError = $derived(
    fieldErrors($errors.effectiveDate)[0]?.message ?? ""
  )
  const reasonError = $derived(fieldErrors($errors.reason)[0]?.message ?? "")
  const invalidReason = $derived(reasonError !== "" || failure !== "")
  const describedBy = $derived(
    [
      reasonError === "" ? "" : "end-reason-error",
      failure === "" ? "" : "end-failure",
    ]
      .filter((id) => id !== "")
      .join(" ") || undefined
  )
</script>

<Card class="gap-3 py-4">
  <CardHeader class="px-4">
    <h2 class="text-xl leading-snug font-semibold">End the placement</h2>
    <CardDescription>
      Ending stops the placement on the effective date. The hours and the
      reports stay readable.
    </CardDescription>
  </CardHeader>

  <CardContent class="px-4">
    <form
      action="?/end"
      class="grid gap-3"
      method="post"
      use:formEnhance
    >
      <input
        name="placementId"
        type="hidden"
        value={$formData.placementId}
      />

      <Field.Field data-invalid={dateError ? true : undefined}>
        <Field.Label for="end-effective-date">Effective date</Field.Label>
        <DatePicker
          bind:value={$formData.effectiveDate}
          class="h-10 w-full"
          id="end-effective-date"
          invalid={Boolean(dateError)}
          name="effectiveDate"
        />
        <Field.Error errors={fieldErrors($errors.effectiveDate)} />
      </Field.Field>

      <Field.Field data-invalid={invalidReason ? true : undefined}>
        <Field.Label for="end-reason">Reason</Field.Label>
        <Textarea
          aria-describedby={describedBy}
          aria-invalid={invalidReason ? "true" : undefined}
          aria-required="true"
          bind:value={$formData.reason}
          id="end-reason"
          maxlength={500}
          name="reason"
          placeholder="Why does the placement end?"
        />
        <Field.Description>
          Required. Use 10 characters or more.
        </Field.Description>
        <Field.Error errors={fieldErrors($errors.reason)} id="end-reason-error" />
        {#if failure}
          <p
            class="flex items-start gap-2 text-sm font-medium text-danger-ink"
            id="end-failure"
            role="alert"
          >
            <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {failure}
          </p>
        {/if}
      </Field.Field>

      <div class="grid gap-2">
        <p class="text-[13px] leading-5 text-muted-foreground">
          Ending is final. The student and the employer are told.
        </p>
        <Button
          class="h-10 w-fit"
          disabled={$submitting}
          type="submit"
          variant="destructive"
        >
          End placement
        </Button>
      </div>
    </form>
  </CardContent>
</Card>
