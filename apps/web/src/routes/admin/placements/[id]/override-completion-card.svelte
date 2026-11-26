<script lang="ts">
  import { untrack } from "svelte"
  import type { SuperValidated } from "sveltekit-superforms"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { ConfirmDialog } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { OverrideCompletionForm } from "./schema.js"
  import { overrideCompletionSchema } from "./schema.js"

  let {
    approvedHours,
    courseHours,
    form,
  }: {
    approvedHours: number
    courseHours: number
    form: SuperValidated<OverrideCompletionForm>
  } = $props()

  const { form: formData, errors, submit } = untrack(() =>
    superForm(form, { validators: zod4Client(overrideCompletionSchema) })
  )

  let open = $state(false)

  const reasonError = $derived(fieldErrors($errors.reason)[0]?.message ?? "")
</script>

<div class="grid gap-3 rounded-lg border border-border p-3">
  <p class="text-sm text-muted-foreground">
    The override needs both evaluations and the approved hours. Approved
    {approvedHours} of {courseHours} hours.
  </p>

  <div class="flex flex-wrap items-center gap-2">
    <Button onclick={() => (open = true)} size="sm" type="button">
      Override completion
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
  confirmLabel="Override completion"
  description="The completion closes without the employer confirmation. The audit row holds the guard result."
  onConfirm={(reason) => {
    $formData.reason = reason
    submit()
  }}
  reason="required"
  reasonLabel="Reason"
  reasonPlaceholder="Why does the completion override run?"
  title="Override the completion"
/>
