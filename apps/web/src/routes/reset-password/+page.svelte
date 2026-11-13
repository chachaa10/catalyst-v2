<script lang="ts">
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Input } from "#lib/components/ui/input/index.js"
  import Button from "#lib/ui/button.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import { page } from "$app/state"
  import AuthShell from "../../components/auth-shell.svelte"
  import { makeResetForm } from "#lib/auth/forms.ts"
  import PasswordPolicy from "#lib/ui/password-policy.svelte"

  const token = $derived(page.url.searchParams.get("token"))
  const ui = $state({ done: false, serverError: "" })
  const superform = makeResetForm(ui, token)

  const { enhance, form: formData, errors, constraints } = superform
</script>

<AuthShell
  lead="Choose a new password for your account."
  title="Reset password"
>

  {#if ui.done}
    <Notice tone="success">

      <p>Password updated. Return to login and sign in.</p>
    </Notice>
  {:else}
    <form method="post" use:enhance class="space-y-5">
      <Field.Field data-invalid={$errors.password ? true : undefined}>
        <Field.Label for="password">New password</Field.Label>
        <Input
          id="password"
          name="password"
          aria-invalid={$errors.password ? true : undefined}
          {...$constraints.password}
          bind:value={$formData.password}
          autocomplete="new-password"
          type="password"
        />

        <PasswordPolicy value={$formData.password} />
        <Field.Error errors={fieldErrors($errors.password)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.confirmPassword ? true : undefined}>
        <Field.Label for="confirmPassword">Confirm password</Field.Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          aria-invalid={$errors.confirmPassword ? true : undefined}
          {...$constraints.confirmPassword}
          bind:value={$formData.confirmPassword}
          autocomplete="new-password"
          type="password"
        />

        <Field.Error errors={fieldErrors($errors.confirmPassword)} />
      </Field.Field>

      {#if ui.serverError}
        <Notice tone="error">

          <p>{ui.serverError}</p>
        </Notice>
      {/if}

      <Button class="w-full" type="submit">Update password</Button>
    </form>
  {/if}

  <p class="mt-6 text-center text-sm leading-6">
    <a class="font-semibold underline underline-offset-4" href="/login">Back to login</a>
  </p>
</AuthShell>
