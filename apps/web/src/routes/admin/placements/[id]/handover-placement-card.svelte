<script lang="ts">
  import type { AdviserOption } from "@catalyst-v2/core/placements";
  import { untrack } from "svelte";
  import type { SuperValidated } from "sveltekit-superforms";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import { ConfirmDialog } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { Field, Label } from "#lib/components/ui/field/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { ReassignPlacementForm } from "./schema.js";
  import { reassignPlacementSchema } from "./schema.js";

  let {
    advisers,
    currentAdviser,
    form,
  }: {
    advisers: AdviserOption[];
    currentAdviser: string;
    form: SuperValidated<ReassignPlacementForm>;
  } = $props();

  const { form: formData, errors, submit } = untrack(() =>
    superForm(form, { validators: zod4Client(reassignPlacementSchema) })
  );

  let open = $state(false);

  const adviserError = $derived(fieldErrors($errors.adviserId)[0]?.message ?? "");
  const reasonError = $derived(fieldErrors($errors.reason)[0]?.message ?? "");
  const nextAdviser = $derived(
    advisers.find((adviser) => adviser.id === $formData.adviserId)?.name ?? ""
  );
</script>

<Card class="gap-3 py-4">
  <CardHeader class="px-4">
    <CardTitle class="text-base">Hand the placement to a new adviser</CardTitle>
    <CardDescription>
      The placement keeps its record, its recorded hours, and its decision history.
      The adviser of record is {currentAdviser}. That account loses access after the
      handover.
    </CardDescription>
  </CardHeader>

  <CardContent class="grid gap-3 px-4">
    <Field data-invalid={adviserError ? true : undefined}>
      <Label for="handover-adviser">New adviser</Label>
      <NativeSelect
        aria-invalid={adviserError ? true : undefined}
        bind:value={$formData.adviserId}
        class="h-11 w-full"
        id="handover-adviser"
      >
        <NativeSelectOption value="">Choose the new adviser</NativeSelectOption>
        {#each advisers as adviser (adviser.id)}
          <NativeSelectOption value={adviser.id}>{adviser.name}</NativeSelectOption>
        {/each}
      </NativeSelect>
      {#if adviserError}
        <p class="text-[13px] font-medium text-destructive" role="alert">
          {adviserError}
        </p>
      {/if}
    </Field>

    <p class="text-[13px] leading-5 text-muted-foreground">
      Write the reason. The audit row holds both advisers, the reason, and the time.
      The Admin does not make an OJT decision here.
    </p>

    <div class="flex flex-wrap items-center gap-2">
      <Button onclick={() => (open = true)} type="button" variant="outline">
        Hand over the placement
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
  confirmLabel="Hand over"
  description={`The placement moves from ${currentAdviser} to ${nextAdviser || "the new adviser"}. The former adviser loses access. The records and the history stay.`}
  onConfirm={(reason) => {
    $formData.reason = reason;
    submit();
  }}
  reason="required"
  reasonLabel="Reason"
  reasonPlaceholder="Why does the adviser change?"
  title="Hand the placement to a new adviser?"
/>
