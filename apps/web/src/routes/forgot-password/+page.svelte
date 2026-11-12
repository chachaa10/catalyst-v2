<script lang="ts">
  import * as Form from "#lib/components/ui/form/index.js"
  import Button from "#lib/components/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"

  import AuthShell from "../../components/auth-shell.svelte"
  import { makeForgotForm } from "#lib/auth/forms.ts"

  const ui = $state({ sent: false, serverError: "" })
  const superform = makeForgotForm(ui)

  const { enhance, form: formData } = superform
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
      <Form.Field form={superform} name="email">
        {#snippet children({ constraints })}
          <Form.Label>Email</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <input
                {...props}
                {...constraints}
                bind:value={$formData.email}
                autocomplete="email"
                class={inputClass}
                placeholder="you@example.com"
                type="email"
              />
            {/snippet}
          </Form.Control>

          <Form.Description>Use the email you signed up with.</Form.Description>
          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      {#if ui.serverError}
        <Notice tone="error">
          <p>{ui.serverError}</p>
        </Notice>
      {/if}

      <Form.Button>
        <Button class="w-full" type="submit">Send reset link</Button>
      </Form.Button>
    </form>
  {/if}

  <p class="mt-6 text-center text-sm leading-6">
    <a class="font-semibold underline underline-offset-4" href="/login">Back to login</a>
  </p>
</AuthShell>
