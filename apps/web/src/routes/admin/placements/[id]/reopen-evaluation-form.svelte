<script lang="ts">
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"

  import Button from "#lib/components/ui/button/button.svelte"
  import { Input } from "#lib/components/ui/input/index.js"
  import { reopenEvaluationSchema } from "./schema.js"

  import Notice from "#lib/ui/notice.svelte"
  import type { PageData } from "./$types"

  interface ReopenEvaluationFormProps {
    evaluationId: string
    initial: PageData["reopenForms"][string]
  }

  let { evaluationId, initial }: ReopenEvaluationFormProps = $props()
  const superform = untrack(() =>
    superForm(initial, {
      id: `reopen-${evaluationId}`,
      validators: zod4Client(reopenEvaluationSchema),
    })
  )

  const { form: formData, enhance, message, errors } = superform
</script>

<form novalidate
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

  <Field.Field
    class="flex-1"
    data-invalid={$errors.reason ? true : undefined}
  >
    <Field.Label for="reason">Reopening reason</Field.Label>

    <Input
      id="reason"
      name="reason"
      aria-invalid={$errors.reason ? true : undefined}
      bind:value={$formData.reason}
      placeholder="Why reopen this evaluation?"
      type="text"
    />

    <Field.Error errors={fieldErrors($errors.reason)} />
  </Field.Field>

  <Button size="sm" type="submit" variant="secondary">Reopen</Button>
</form>
