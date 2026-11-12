<script lang="ts">
  import * as Form from "#lib/components/ui/form/index.js"
  import Button from "#lib/components/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"

  import { page } from "$app/state"
  import AuthShell from "../../components/auth-shell.svelte"
  import { makeResetForm } from "#lib/auth/forms.ts"
  import PasswordPolicy from "#lib/ui/password-policy.svelte"

  const token = $derived(page.url.searchParams.get("token"))
  const ui = $state({ done: false, serverError: "" })
  const superform = makeResetForm(ui, token)

  const { enhance, form: formData } = superform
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
      <Form.Field form={superform} name="password">
        {#snippet children({ constraints })}
          <Form.Label>New password</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <input
                {...props}
                {...constraints}
                bind:value={$formData.password}
                autocomplete="new-password"
                class={inputClass}
                type="password"
              />
            {/snippet}
          </Form.Control>

          <PasswordPolicy value={$formData.password} />
          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      <Form.Field form={superform} name="confirmPassword">
        {#snippet children({ constraints })}
          <Form.Label>Confirm password</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <input
                {...props}
                {...constraints}
                bind:value={$formData.confirmPassword}
                autocomplete="new-password"
                class={inputClass}
                type="password"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      {#if ui.serverError}
        <Notice tone="error">

          <p>{ui.serverError}</p>
        </Notice>
      {/if}

      <Form.Button>
        <Button class="w-full" type="submit">Update password</Button>
      </Form.Button>
    </form>
  {/if}

  <p class="mt-6 text-center text-sm leading-6">
    <a class="font-semibold underline underline-offset-4" href="/login">Back to login</a>
  </p>
</AuthShell>
