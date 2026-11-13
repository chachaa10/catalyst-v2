<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Input } from "#lib/components/ui/input/index.js"
  import Notice from "#lib/ui/notice.svelte"

  import Button from "#lib/ui/button.svelte"
  import { updateAuditorSchema } from "./schema.js"
  import type { PageData } from "./$types"

  interface EditorProps {
    auditor: PageData["auditor"]
    updateForm: PageData["updateForm"]
  }

  let { auditor, updateForm }: EditorProps = $props()
  const updateSuper = superForm(updateForm, { validators: zod4Client(updateAuditorSchema) })

  const { form: updateData, enhance: updateEnhance, message: updateMessage, errors, constraints } = updateSuper
</script>

{#if $updateMessage}
  <Notice tone="error">{$updateMessage}</Notice>
{/if}

<form method="post" action="?/update" use:updateEnhance class="mt-4 space-y-3">
  <Field.Field data-invalid={$errors.firstName ? true : undefined}>
    <Field.Label for="firstName">Full name</Field.Label>
    <Input
      id="firstName"
      name="firstName"
      aria-invalid={$errors.firstName ? true : undefined}
      {...$constraints.firstName}
      bind:value={$updateData.firstName}
      autocomplete="name"
    />

    <Field.Error errors={fieldErrors($errors.firstName)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.email ? true : undefined}>
    <Field.Label for="email">Email</Field.Label>
    <Input
      id="email"
      name="email"
      aria-invalid={$errors.email ? true : undefined}
      {...$constraints.email}
      bind:value={$updateData.email}
      inputmode="email"
    />

    <Field.Error errors={fieldErrors($errors.email)} />
  </Field.Field>

  <Button type="submit" size="sm">Save record</Button>
</form>
