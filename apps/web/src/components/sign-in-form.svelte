<script lang="ts">
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Input } from "#lib/components/ui/input/index.js"
  import Button from "#lib/ui/button.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import { makeSignInForm } from "#lib/auth/forms.ts"
  import ResendVerification from "./resend-verification.svelte"

  let { switchToSignUp }: { switchToSignUp: () => void } = $props()
  const ui = $state({ emailNotVerified: false, serverError: "", showPassword: false })
  const superform = makeSignInForm(ui)

  const { form: formData, enhance, errors, constraints } = superform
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

  <Field.Field data-invalid={$errors.identifier ? true : undefined}>
    <Field.Label for="identifier">Email or student number</Field.Label>
    <Input
      id="identifier"
      name="identifier"
      aria-invalid={$errors.identifier ? true : undefined}
      {...$constraints.identifier}
      bind:value={$formData.identifier}
      autocomplete="username"
      placeholder="you@school.edu.ph or 12341234"
      type="text"
    />

    <Field.Description>
      Students use their student number. Staff and employers use their email.
    </Field.Description>

    <Field.Error errors={fieldErrors($errors.identifier)} />
  </Field.Field>

  <Field.Field data-invalid={$errors.password ? true : undefined}>
    <Field.Label for="password">Password</Field.Label>
    <div class="relative">
      <Input
        id="password"
        name="password"
        aria-invalid={$errors.password ? true : undefined}
        {...$constraints.password}
        bind:value={$formData.password}
        class="pr-12"
        autocomplete="current-password"
        placeholder="Your password"
        type={ui.showPassword ? "text" : "password"}
      />

      <button
        type="button"
        class="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={ui.showPassword ? "Hide password" : "Show password"}
        aria-pressed={ui.showPassword}
        onclick={() => (ui.showPassword = !ui.showPassword)}
      >
        <Icon name={ui.showPassword ? "eye-off" : "eye"} class="size-4" />
      </button>
    </div>

    <Field.Error errors={fieldErrors($errors.password)} />
  </Field.Field>

  <div class="flex justify-end">
    <a href="/forgot-password" class="text-sm font-semibold">
      Forgot password?
    </a>
  </div>

  <Button class="w-full" type="submit">Sign in</Button>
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
