<script lang="ts">
  import { inviteStaffSchema, staffRoleSchema } from "@catalyst-v2/core/identity/contract"
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    Banner,
    FormActions,
    PageHeader,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { feedback, fill } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, { validators: zod4Client(inviteStaffSchema) })
  )
  const { form: fields, enhance, message, errors, submitting } = superform

  const roleLabel = (role: string) =>
    role.charAt(0).toUpperCase() + role.slice(1)

  const sent = $derived(form && "email" in form ? form.email : null)

  const announcement = $derived(
    sent ? feedback.sendInvitation.announce : ($message ?? "")
  )
</script>

<div class="space-y-6">
  <PageHeader
    title="Invite a staff account"
    description="The invitation sends one link. The link works one time and expires in 48 hours."
  />

  {#if sent}
    <Banner
      tone="success"
      description={fill(feedback.sendInvitation.success, { email: sent })}
    />
  {:else if $message}
    <Banner tone="error" description={$message} />
  {/if}

  <p role="status" class="sr-only">{announcement}</p>

  <form
    novalidate
    method="post"
    use:enhance
    class="max-w-[720px] space-y-6 rounded-xl border border-border bg-card p-6"
  >
    <Field.Field data-invalid={$errors.name ? true : undefined}>
      <Field.Label for="name">Name</Field.Label>
      <Input
        id="name"
        name="name"
        aria-invalid={$errors.name ? true : undefined}
        bind:value={$fields.name}
        autocomplete="name"
      />
      <Field.Error errors={fieldErrors($errors.name)} />
    </Field.Field>

    <Field.Field data-invalid={$errors.email ? true : undefined}>
      <Field.Label for="email">Email</Field.Label>
      <Input
        id="email"
        name="email"
        type="email"
        aria-invalid={$errors.email ? true : undefined}
        bind:value={$fields.email}
        autocomplete="email"
      />
      <Field.Error errors={fieldErrors($errors.email)} />
    </Field.Field>

    <Field.Field data-invalid={$errors.role ? true : undefined}>
      <Field.Label for="role">Role</Field.Label>
      <NativeSelect
        id="role"
        name="role"
        aria-invalid={$errors.role ? true : undefined}
        bind:value={$fields.role}
      >
        {#each staffRoleSchema.options as role (role)}
          <option value={role}>{roleLabel(role)}</option>
        {/each}
      </NativeSelect>
      <Field.Description>
        An adviser account holds the institution scope. The form holds no
        section.
      </Field.Description>
      <Field.Error errors={fieldErrors($errors.role)} />
    </Field.Field>

    <p class="text-sm text-muted-foreground">
      The mail holds one link and no password. Two active admins is the cap.
    </p>

    <FormActions>
      <Button href="/admin/staff" variant="secondary">Cancel</Button>
      <Button type="submit" disabled={$submitting}>
        {$submitting ? "Sending..." : "Send invitation"}
      </Button>
    </FormActions>
  </form>
</div>
