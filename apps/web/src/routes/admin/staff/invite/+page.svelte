<script lang="ts">
  import { inviteStaffSchema, staffRoleSchema } from "@catalyst-v2/core/identity/contract"
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import { feedback, fill } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, {
      validationMethod: "onblur",
      validators: zod4Client(inviteStaffSchema),
    })
  )
  const { form: fields, enhance, message, errors, submitting } = superform

  const roleLabel = (role: string) =>
    role.charAt(0).toUpperCase() + role.slice(1)

  const sent = $derived(form && "email" in form ? form.email : null)

  const invitation = $derived(
    sent ? fill(feedback.sendInvitation.success, { email: sent }) : null
  )
</script>

<svelte:head>
  <title>Invite a staff account · Catalyst</title>
</svelte:head>

<div class="grid gap-6">
  <PageHeader
    title="Invite a staff account"
    description="The invitation sends one link. The link works once and expires in 48 hours. All fields are required."
  >
    {#snippet breadcrumb()}
      <Button href="/admin/staff" variant="ghost" class="min-h-11 w-fit -ml-3">
        Back to staff accounts
      </Button>
    {/snippet}
  </PageHeader>

  <ActionFeedback message={$message} notice={invitation} />

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="post"
    novalidate
    use:enhance
  >
    <div class="grid min-w-0 content-start gap-8">
      <fieldset class="min-w-0">
        <legend class="text-xl font-semibold text-foreground">Account</legend>

        <div class="mt-4 grid gap-5">
          <Field.Field data-invalid={$errors.name ? true : undefined}>
            <Field.Label for="name">Full name</Field.Label>
            <Input
              aria-invalid={$errors.name ? true : undefined}
              autocomplete="name"
              bind:value={$fields.name}
              id="name"
              name="name"
            />
            <Field.Error errors={fieldErrors($errors.name)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.email ? true : undefined}>
            <Field.Label for="email">School email</Field.Label>
            <Input
              aria-invalid={$errors.email ? true : undefined}
              autocomplete="email"
              bind:value={$fields.email}
              id="email"
              name="email"
              type="email"
            />
            <Field.Error errors={fieldErrors($errors.email)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.role ? true : undefined}>
            <Field.Label for="role">Role</Field.Label>
            <NativeSelect
              aria-invalid={$errors.role ? true : undefined}
              bind:value={$fields.role}
              id="role"
              name="role"
            >
              {#each staffRoleSchema.options as role (role)}
                <option value={role}>{roleLabel(role)}</option>
              {/each}
            </NativeSelect>
            <Field.Description>
              Assign the sections after the account accepts the invitation.
            </Field.Description>
            <Field.Error errors={fieldErrors($errors.role)} />
          </Field.Field>
        </div>
      </fieldset>

      <FormActions>
        <Button href="/admin/staff" variant="secondary">Cancel</Button>
        <LoadingButton
          loading={$submitting}
          loadingLabel="Sending invitation"
          type="submit"
        >
          Send invitation
        </LoadingButton>
      </FormActions>
    </div>

    <aside class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
      <h2 class="text-xl font-semibold text-foreground">Before you start</h2>
      <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li>The link shows once. The account holder sets the password.</li>
        <li>An Admin invitation needs an existing active Admin to approve it.</li>
        <li>The school allows two active Admin accounts.</li>
        <li>The role sets the starting permissions. You can change them later.</li>
      </ul>
    </aside>
  </form>
</div>
