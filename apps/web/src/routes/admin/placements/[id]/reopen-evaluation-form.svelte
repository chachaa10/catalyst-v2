<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"

  import Button from "#lib/components/ui/button/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import { reopenEvaluationSchema } from "./schema.js"

  import Notice from "#lib/ui/notice.svelte"
  import type { PageData } from "./$types"

  interface ReopenEvaluationFormProps {
    evaluationId: string
    initial: PageData["reopenForms"][string]
  }

  let { evaluationId, initial }: ReopenEvaluationFormProps = $props()
  const superform = superForm(initial, {
    id: `reopen-${evaluationId}`,
    validators: zod4Client(reopenEvaluationSchema),
  })

  const { form: formData, enhance, message, constraints } = superform
</script>

<form
  method="post"
  action="?/reopenEval"
  use:enhance
  class="mt-3 flex flex-col gap-2 sm:flex-row"
>
  <input
    type="hidden"
    name="evaluationId"
    bind:value={$formData.evaluationId}
  />

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <Form.Field form={superform} name="reason" class="flex-1">
    <Form.Control>
      {#snippet children({ props })}
        <Form.Label>Reopening reason</Form.Label>
        <input
          {...props}
          {...$constraints.reason}
          bind:value={$formData.reason}
          class={inputClass}
          placeholder="Why reopen this evaluation?"
          type="text"
        />
      {/snippet}
    </Form.Control>
    <Form.FieldErrors />
  </Form.Field>

  <Button size="sm" type="submit" variant="secondary">Reopen</Button>
</form>
