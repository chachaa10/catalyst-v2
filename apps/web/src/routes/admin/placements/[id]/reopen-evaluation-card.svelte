<script lang="ts">
  import { untrack } from "svelte"
  import type { SuperValidated } from "sveltekit-superforms"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { ConfirmDialog } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { formatStatus } from "#lib/admin/format.ts"

  import type { ReopenEvaluationForm } from "./schema.js"
  import { reopenEvaluationSchema } from "./schema.js"

  let {
    form,
    role,
    status,
  }: {
    form: SuperValidated<ReopenEvaluationForm>
    role: string
    status: string
  } = $props()

  const { form: formData, errors, submit } = untrack(() =>
    superForm(form, { validators: zod4Client(reopenEvaluationSchema) })
  )

  let open = $state(false)

  const reasonError = $derived(fieldErrors($errors.reason)[0]?.message ?? "")
</script>

<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
  <div>
    <p class="text-sm font-medium text-foreground">
      {formatStatus(role)} evaluation
    </p>
    <p class="text-[13px] text-muted-foreground">
      {formatStatus(status)}. A reopen lets the evaluator correct the scores.
    </p>
  </div>

  <div class="flex flex-wrap items-center gap-2">
    <Button onclick={() => (open = true)} size="sm" type="button" variant="outline">
      Reopen evaluation
    </Button>
    {#if reasonError}
      <p class="text-[13px] font-medium text-destructive" role="alert">
        {reasonError}
      </p>
    {/if}
  </div>
</div>

<ConfirmDialog
  bind:open
  cancelLabel="Cancel"
  confirmLabel="Reopen evaluation"
  description="The evaluation returns to the evaluator. The adviser is told."
  onConfirm={(reason) => {
    $formData.reason = reason
    submit()
  }}
  reason="required"
  reasonLabel="Reason"
  reasonPlaceholder="Why does the evaluation reopen?"
  title="Reopen the evaluation"
/>
