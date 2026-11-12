<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "$lib/components/ui/form/index.js"
  import Notice from "#lib/ui/notice.svelte"

  import Button from "#lib/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import { updateAdviserSchema } from "./schema.js"
  import type { PageData } from "./$types"

  interface EditorProps {
    adviser: PageData["adviser"]
    updateForm: PageData["updateForm"]
  }

  let { adviser, updateForm }: EditorProps = $props()
  const updateSuper = superForm(updateForm, { validators: zod4Client(updateAdviserSchema) })

  const { form: updateData, enhance: updateEnhance, message: updateMessage } = updateSuper
</script>

{#if $updateMessage}
  <Notice tone="error">{$updateMessage}</Notice>
{/if}

<form method="post" action="?/update" use:updateEnhance class="mt-4 space-y-3">
  <Form.Field form={updateSuper} name="firstName">
    {#snippet children({ constraints })}
      <Form.Label>Full name</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$updateData.firstName}
            class={inputClass}
            autocomplete="name"
          />
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={updateSuper} name="email">
    {#snippet children({ constraints })}
      <Form.Label>Email</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$updateData.email}
            class={inputClass}
            inputmode="email"
          />
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Button type="submit" size="sm">Save record</Button>
</form>
