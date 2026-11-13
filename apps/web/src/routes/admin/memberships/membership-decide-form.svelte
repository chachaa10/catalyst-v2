<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Textarea } from "#lib/components/ui/textarea/index.js"

  import Button from "#lib/components/ui/button/button.svelte"
  import { selectClass } from "#lib/ui/controls.ts"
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

  const { form: formData, enhance, message, constraints, errors } = superform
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

  <Field.Field data-invalid={$errors.decision ? true : undefined}>
    <Field.Label for="decision">Decision</Field.Label>
    <select
      id="decision"
      name="decision"
      aria-invalid={$errors.decision ? true : undefined}
      {...$constraints.decision}
      bind:value={$formData.decision}
      class={selectClass}
    >
      {#if memberStatus === "pending"}
        <option value="approve">Approve access</option>
      {/if}
      <option value="revoke">Revoke access</option>
    </select>
    <Field.Error errors={fieldErrors($errors.decision)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.reason ? true : undefined}>
    <Field.Label for="reason">Reason</Field.Label>
    <Textarea
      id="reason"
      name="reason"
      aria-invalid={$errors.reason ? true : undefined}
      {...$constraints.reason}
      bind:value={$formData.reason}
      rows={2}
    />
    <Field.Description>
      Revoking access needs a reason.
    </Field.Description>
    <Field.Error errors={fieldErrors($errors.reason)} />
  </Field.Field>

  <Button size="sm" type="submit">Apply decision</Button>
</form>
