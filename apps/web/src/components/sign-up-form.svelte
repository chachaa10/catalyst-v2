<script lang="ts">
  import * as Form from "#lib/components/ui/form/index.js"
  import Button from "#lib/components/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"

  import { makeSignUpForm } from "#lib/auth/forms.ts"
  import PasswordPolicy from "#lib/ui/password-policy.svelte"

  let { switchToSignIn }: { switchToSignIn: () => void } = $props()
  const ui = $state({ accountCreated: false, serverError: "" })
  const superform = makeSignUpForm(ui)

  const { enhance, form: formData } = superform
</script>

{#if ui.accountCreated}
  <Notice tone="success">
    <p>Account created. Check your email for a verification link.</p>
  </Notice>
{:else}
<form method="post" use:enhance class="space-y-5">
  {#if ui.serverError}
    <Notice tone="error">
      <p>{ui.serverError}</p>
    </Notice>
  {/if}

  <Form.Field form={superform} name="companyName">
    {#snippet children({ constraints })}
      <Form.Label>Company name</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$formData.companyName}
            class={inputClass}
            autocomplete="organization"
            placeholder="Acme Corporation"
            type="text"
          />
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={superform} name="contactName">
    {#snippet children({ constraints })}
      <Form.Label>Contact person</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$formData.contactName}
            class={inputClass}
            autocomplete="name"
            placeholder="Maria Santos"
            type="text"
          />
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={superform} name="email">
    {#snippet children({ constraints })}
      <Form.Label>Work email</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$formData.email}
            class={inputClass}
            autocomplete="email"
            placeholder="you@company.com"
            type="email"
          />
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={superform} name="password">
    {#snippet children({ constraints })}
      <Form.Label>Password</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$formData.password}
            class={inputClass}
            autocomplete="new-password"
            placeholder="Create a strong password"
            type="password"
          />
        {/snippet}
      </Form.Control>

      <PasswordPolicy value={$formData.password} />

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={superform} name="industry">
    {#snippet children({ constraints })}
      <Form.Label>Industry</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$formData.industry}
            class={inputClass}
            autocomplete="off"
            placeholder="Information technology"
            type="text"
          />
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={superform} name="address">
    {#snippet children({ constraints })}
      <Form.Label>Office address</Form.Label>

      <Form.Control>
        {#snippet children({ props })}
          <input
            {...props}
            {...constraints}
            bind:value={$formData.address}
            class={inputClass}
            autocomplete="street-address"
            placeholder="Street, city, province"
            type="text"
          />
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Field form={superform} name="acceptTerms">
    {#snippet children({ constraints })}
      <Form.Control>
        {#snippet children({ props })}
          <label class="flex cursor-pointer items-start gap-3">

            <input
              {...props}
              {...constraints}
              bind:checked={$formData.acceptTerms}
              class="mt-1 size-4 accent-current"
              type="checkbox"
            />

            <span class="text-sm leading-6">
              I accept the terms of the internship partnership.
            </span>
          </label>
        {/snippet}
      </Form.Control>

      <Form.FieldErrors />
    {/snippet}
  </Form.Field>

  <Form.Button>
    <Button class="w-full" type="submit">Create company account</Button>
  </Form.Button>
</form>
{/if}

<div class="mt-8 border-t border-border pt-6">
  <p class="text-sm text-muted-foreground">
    Have an account?
    <button
      type="button"
      class="font-semibold underline underline-offset-4"
      onclick={switchToSignIn}
    >
      Sign in
    </button>
  </p>
</div>
