<script lang="ts">
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Checkbox } from "#lib/components/ui/checkbox/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import Button from "#lib/ui/button.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import { makeSignUpForm } from "#lib/auth/forms.ts"
  import PasswordPolicy from "#lib/ui/password-policy.svelte"

  let { switchToSignIn }: { switchToSignIn: () => void } = $props()
  const ui = $state({ accountCreated: false, serverError: "" })
  const superform = makeSignUpForm(ui)

  const { enhance, form: formData, errors, constraints } = superform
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

  <Field.Field data-invalid={$errors.companyName ? true : undefined}>
    <Field.Label for="companyName">Company name</Field.Label>
    <Input
      id="companyName"
      name="companyName"
      aria-invalid={$errors.companyName ? true : undefined}
      {...$constraints.companyName}
      bind:value={$formData.companyName}
      autocomplete="organization"
      placeholder="Acme Corporation"
      type="text"
    />

    <Field.Error errors={fieldErrors($errors.companyName)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.contactName ? true : undefined}>
    <Field.Label for="contactName">Contact person</Field.Label>
    <Input
      id="contactName"
      name="contactName"
      aria-invalid={$errors.contactName ? true : undefined}
      {...$constraints.contactName}
      bind:value={$formData.contactName}
      autocomplete="name"
      placeholder="Maria Santos"
      type="text"
    />

    <Field.Error errors={fieldErrors($errors.contactName)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.email ? true : undefined}>
    <Field.Label for="email">Work email</Field.Label>
    <Input
      id="email"
      name="email"
      aria-invalid={$errors.email ? true : undefined}
      {...$constraints.email}
      bind:value={$formData.email}
      autocomplete="email"
      placeholder="you@company.com"
      type="email"
    />

    <Field.Error errors={fieldErrors($errors.email)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.password ? true : undefined}>
    <Field.Label for="password">Password</Field.Label>
    <Input
      id="password"
      name="password"
      aria-invalid={$errors.password ? true : undefined}
      {...$constraints.password}
      bind:value={$formData.password}
      autocomplete="new-password"
      placeholder="Create a strong password"
      type="password"
    />

    <PasswordPolicy value={$formData.password} />

    <Field.Error errors={fieldErrors($errors.password)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.industry ? true : undefined}>
    <Field.Label for="industry">Industry</Field.Label>
    <Input
      id="industry"
      name="industry"
      aria-invalid={$errors.industry ? true : undefined}
      {...$constraints.industry}
      bind:value={$formData.industry}
      autocomplete="off"
      placeholder="Information technology"
      type="text"
    />

    <Field.Error errors={fieldErrors($errors.industry)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.address ? true : undefined}>
    <Field.Label for="address">Office address</Field.Label>
    <Input
      id="address"
      name="address"
      aria-invalid={$errors.address ? true : undefined}
      {...$constraints.address}
      bind:value={$formData.address}
      autocomplete="street-address"
      placeholder="Street, city, province"
      type="text"
    />

    <Field.Error errors={fieldErrors($errors.address)} />
  </Field.Field>

  <Field.Field
    orientation="horizontal"
    data-invalid={$errors.acceptTerms ? true : undefined}
  >
    <Checkbox
      id="acceptTerms"
      name="acceptTerms"
      aria-invalid={$errors.acceptTerms ? true : undefined}
      {...$constraints.acceptTerms}
      bind:checked={$formData.acceptTerms}
    />

    <Field.Label for="acceptTerms" class="font-normal">
      I accept the terms of the internship partnership.
    </Field.Label>

    <Field.Error errors={fieldErrors($errors.acceptTerms)} />
  </Field.Field>

  <Button class="w-full" type="submit">Create company account</Button>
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
