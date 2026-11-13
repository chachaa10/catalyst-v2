<script lang="ts">
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Input } from "#lib/components/ui/input/index.js"
  import Button from "#lib/ui/button.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import AuthShell from "../../components/auth-shell.svelte"
  import { makeForgotForm } from "#lib/auth/forms.ts"

  const ui = $state({ sent: false, serverError: "" })
  const superform = makeForgotForm(ui)

  const { enhance, form: formData, errors, constraints } = superform
</script>

<AuthShell
  lead="Enter your account email to receive a reset link."
  title="Forgot password"
>

  {#if ui.sent}
    <Notice tone="success">

      <p>If the account exists, a reset link is on the way.</p>
    </Notice>
  {:else}
    <form method="post" use:enhance class="space-y-5">
      <Field.Field data-invalid={$errors.email ? true : undefined}>
        <Field.Label for="email">Email</Field.Label>
        <Input
          id="email"
          name="email"
          aria-invalid={$errors.email ? true : undefined}
          {...$constraints.email}
          bind:value={$formData.email}
          autocomplete="email"
          placeholder="you@example.com"
          type="email"
        />

        <Field.Description>Use the email you signed up with.</Field.Description>
        <Field.Error errors={fieldErrors($errors.email)} />
      </Field.Field>

      {#if ui.serverError}
        <Notice tone="error">
          <p>{ui.serverError}</p>
        </Notice>
      {/if}

      <Button class="w-full" type="submit">Send reset link</Button>
    </form>
  {/if}

  <p class="mt-6 text-center text-sm leading-6">
    <a class="font-semibold underline underline-offset-4" href="/login">Back to login</a>
  </p>
</AuthShell>
