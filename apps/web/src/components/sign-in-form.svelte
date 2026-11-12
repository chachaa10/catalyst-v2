<script lang="ts">
  import * as Form from "#lib/components/ui/form/index.js"
  import Button from "#lib/components/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"

  import { makeSignInForm } from "#lib/auth/forms.ts"
  import ResendVerification from "./resend-verification.svelte"

  let { switchToSignUp }: { switchToSignUp: () => void } = $props()
  const ui = $state({ emailNotVerified: false, serverError: "", showPassword: false })
  const superform = makeSignInForm(ui)

  const { form: formData, enhance, errors } = superform
</script>

<form method="post" use:enhance class="space-y-5">
  {#if ui.serverError}
    <Notice tone="error">
      <p>{ui.serverError}</p>

      {#if ui.emailNotVerified}
        <ResendVerification identifier={$formData.identifier} />
      {/if}
    </Notice>
  {/if}

  <Form.Field form={superform} name="identifier">
    {#snippet children({ constraints })}
      <Form.Label>Email or student number</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$formData.identifier}
            class={inputClass}
            autocomplete="username"
            placeholder="you@school.edu.ph or 12341234"
            type="text"
          />
        {/snippet}
      </Form.Control>

      <Form.Description>
        Students use their student number. Staff and employers use their email.
      </Form.Description>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={superform} name="password">
    {#snippet children({ constraints })}
      <Form.Label>Password</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <div class="relative">
            <input
              {...props}
              {...constraints}
              bind:value={$formData.password}
              class={`${inputClass} pr-12`}
              autocomplete="current-password"
              placeholder="Your password"
              type={ui.showPassword ? "text" : "password"}
            />

            <button
              type="button"
              class="absolute inset-y-0 right-0 flex w-12 items-center justify-center"
              aria-label={ui.showPassword ? "Hide password" : "Show password"}
              onclick={() => (ui.showPassword = !ui.showPassword)}
            >
              {ui.showPassword ? "Hide" : "Show"}
            </button>
          </div>
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <div class="flex justify-end">
    <a href="/forgot-password" class="text-sm font-semibold">
      Forgot password?
    </a>
  </div>

  <Form.Button>
    <Button class="w-full" type="submit">Sign in</Button>
  </Form.Button>
</form>

<div class="mt-8 border-t border-border pt-6">
  <p class="text-sm text-muted-foreground">
    New here?
    <button
      type="button"
      class="font-semibold underline underline-offset-4"
      onclick={switchToSignUp}
    >
      Create a company account
    </button>
  </p>

  <p class="mt-3 text-xs leading-5 text-muted-foreground">
    Students, advisers, and auditors receive accounts from the OJT office.
  </p>
</div>
