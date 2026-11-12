<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"

  import Button from "#lib/components/ui/button/button.svelte"
  import { selectClass, textareaClass } from "#lib/ui/controls.ts"
  import { decideMembershipSchema } from "./schema.js"

  import Notice from "#lib/ui/notice.svelte"
  import type { PageData } from "./$types"

  interface MembershipDecideFormProps {
    initial: PageData["decideForms"][string]
    memberStatus: string
  }

  let { initial, memberStatus }: MembershipDecideFormProps = $props()
  const superform = superForm(initial, {
    validators: zod4Client(decideMembershipSchema),
  })

  const { form: formData, enhance, message, constraints } = superform
</script>

<form method="post" action="?/decide" use:enhance class="mt-4 space-y-4">
  <input
    type="hidden"
    name="membershipId"
    bind:value={$formData.membershipId}
  />

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <Form.Field form={superform} name="decision">
    <Form.Control>
      {#snippet children({ props })}
        <Form.Label>Decision</Form.Label>
        <select
          {...props}
          {...$constraints.decision}
          bind:value={$formData.decision}
          class={selectClass}
        >
          {#if memberStatus === "pending"}
            <option value="approve">Approve access</option>
          {/if}
          <option value="revoke">Revoke access</option>
        </select>
      {/snippet}
    </Form.Control>
    <Form.FieldErrors />
  </Form.Field>

  <Form.Field form={superform} name="reason">
    <Form.Control>
      {#snippet children({ props })}
        <Form.Label>Reason</Form.Label>
        <textarea
          {...props}
          {...$constraints.reason}
          bind:value={$formData.reason}
          class={textareaClass}
          rows="2"
        ></textarea>
        <p class="mt-1 text-xs leading-5 text-muted-foreground">
          Revoking access needs a reason.
        </p>
      {/snippet}
    </Form.Control>
    <Form.FieldErrors />
  </Form.Field>

  <Form.Button>
    <Button size="sm" type="submit">Apply decision</Button>
  </Form.Button>
</form>
