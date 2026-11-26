<script lang="ts">
  import { untrack } from "svelte"
  import type { SuperValidated } from "sveltekit-superforms"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import type { AdviserOption } from "@catalyst-v2/core/placements"

  import { ConfirmDialog } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js"
  import { Field, Label } from "#lib/components/ui/field/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { MovePlacementForm } from "./schema.js"
  import { movePlacementSchema } from "./schema.js"

  let {
    advisers,
    currentAdviser,
    form,
  }: {
    advisers: AdviserOption[]
    currentAdviser: string
    form: SuperValidated<MovePlacementForm>
  } = $props()

  const { form: formData, errors, submit } = untrack(() =>
    superForm(form, { validators: zod4Client(movePlacementSchema) })
  )

  let open = $state(false)

  const adviserError = $derived(fieldErrors($errors.adviserId)[0]?.message ?? "")
  const reasonError = $derived(fieldErrors($errors.reason)[0]?.message ?? "")
  const nextAdviser = $derived(
    advisers.find((adviser) => adviser.id === $formData.adviserId)?.name ?? ""
  )
</script>

<Card class="gap-3 py-4">
  <CardHeader class="px-4">
    <CardTitle class="text-base">Move the placement</CardTitle>
    <CardDescription>
      A move gives one placement a new active adviser. The old adviser is
      {currentAdviser}.
    </CardDescription>
  </CardHeader>

  <CardContent class="grid gap-3 px-4">
    <Field data-invalid={adviserError ? true : undefined}>
      <Label for="move-adviser">New adviser</Label>
      <NativeSelect
        aria-invalid={adviserError ? true : undefined}
        bind:value={$formData.adviserId}
        class="h-10 w-full"
        id="move-adviser"
      >
        <option value="">Choose the new adviser</option>
        {#each advisers as adviser (adviser.id)}
          <option value={adviser.id}>{adviser.name}</option>
        {/each}
      </NativeSelect>
      {#if adviserError}
        <p class="text-[13px] font-medium text-destructive" role="alert">
          {adviserError}
        </p>
      {/if}
    </Field>

    <div class="flex flex-wrap items-center gap-2">
      <Button onclick={() => (open = true)} type="button" variant="outline">
        Move placement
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
  confirmLabel="Move placement"
  description={`The placement moves from ${currentAdviser} to ${nextAdviser || "the new adviser"}. The audit row holds both advisers.`}
  onConfirm={(reason) => {
    $formData.reason = reason
    submit()
  }}
  reason="required"
  reasonLabel="Reason"
  reasonPlaceholder="Why does the placement move?"
  title="Move the placement"
/>
