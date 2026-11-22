<script lang="ts">
  import { untrack } from "svelte"
  import type { SuperValidated } from "sveltekit-superforms"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { ConfirmDialog, DatePicker } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { EndPlacementForm } from "./schema.js"
  import { endPlacementSchema } from "./schema.js"

  let { form }: { form: SuperValidated<EndPlacementForm> } = $props()

  const { form: formData, errors, submit } = untrack(() =>
    superForm(form, { validators: zod4Client(endPlacementSchema) })
  )

  let open = $state(false)
  let date = $state("")

  const dateError = $derived(fieldErrors($errors.effectiveDate)[0]?.message ?? "")
  const reasonError = $derived(fieldErrors($errors.reason)[0]?.message ?? "")
</script>

<Card class="gap-3 py-4">
  <CardHeader class="px-4">
    <CardTitle class="text-base">End the placement</CardTitle>
    <CardDescription>
      Ending stops the placement on the effective date. The hours and the
      reports stay readable.
    </CardDescription>
  </CardHeader>

  <CardContent class="grid gap-3 px-4">
    <Field.Field data-invalid={dateError ? true : undefined}>
      <Field.Label for="end-effective-date">Effective date</Field.Label>
      <DatePicker
        bind:value={date}
        id="end-effective-date"
        invalid={Boolean(dateError)}
        name="endEffectiveDateView"
      />
      <Field.Error errors={fieldErrors($errors.effectiveDate)} />
    </Field.Field>

    <div class="flex flex-wrap items-center gap-2">
      <Button
        onclick={() => (open = true)}
        type="button"
        variant="destructive"
      >
        End placement
      </Button>
      {#if reasonError}
        <p class="text-[13px] font-medium text-destructive" role="alert">
          {reasonError}
        </p>
      {/if}
    </div>
  </CardContent>
</Card>

<ConfirmDialog
  bind:open
  cancelLabel="Cancel"
  confirmLabel="End placement"
  danger
  description="The placement state becomes ended. The student and the employer are told."
  onConfirm={(reason) => {
    $formData.reason = reason
    $formData.effectiveDate = date
    submit()
  }}
  reason="required"
  reasonLabel="Reason"
  reasonPlaceholder="Why does the placement end?"
  title="End the placement"
/>
