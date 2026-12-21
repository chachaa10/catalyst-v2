<script lang="ts">
  import {
    isPasswordValid,
    PASSWORD_POLICY_MESSAGE,
  } from "@catalyst-v2/auth/password-policy"
  import EyeIcon from "@lucide/svelte/icons/eye"
  import EyeOffIcon from "@lucide/svelte/icons/eye-off"
  import { createForm } from "@tanstack/svelte-form"
  import { z } from "zod"

  import { authClient } from "#lib/auth-client.ts"
  import {
    ConfirmDialog,
    LoadingButton,
    PageHeader,
    PasswordPolicy,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { actionToast } from "#lib/feedback/action-toast.ts"

  import { settle } from "@/lib/settle.ts"

  const messageTextSchema = z.string();
  const messageObjectSchema = z.object({ message: z.string() });

  const passwordSchema = z.object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().refine(isPasswordValid, PASSWORD_POLICY_MESSAGE),
    confirmPassword: z.string().min(1, "Confirm the new password."),
  }).refine((value) => value.newPassword === value.confirmPassword, {
    message: "The new passwords do not match.",
    path: ["confirmPassword"],
  })

  const passwordForm = createForm(() => ({
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
    onSubmit: async ({ value, formApi }) => {
      const result = await settle(() =>
        authClient.changePassword({
          currentPassword: value.currentPassword,
          newPassword: value.newPassword,
          revokeOtherSessions: true,
        })
      )

      if (!result.ok) {
        actionToast({ text: "The service is unavailable. Try again.", tone: "error", title: "Password not changed" })
      } else if (result.value.error) {
        actionToast({ text: "The password did not change. Check the current password.", tone: "error", title: "Password not changed" })
      } else {
        actionToast({ text: "The password changed. Other sessions signed out.", tone: "success", title: "Password changed" })
        formApi.reset({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        })
      }
    },
    validators: { onBlur: passwordSchema, onSubmit: passwordSchema },
  }))

  const saving = passwordForm.useSelector((state) => state.isSubmitting)

  let revoking = $state(false)
  let showCurrent = $state(false)
  let showNew = $state(false)
  let showConfirm = $state(false)
  let revokeOpen = $state(false)

  const revokeOthers = async () => {
    revoking = true
    const result = await settle(() => authClient.revokeSessions())

    if (!result.ok) {
      actionToast({ text: "The service is unavailable. Try again.", tone: "error", title: "Sessions not closed" })
    } else if (result.value.error) {
      actionToast({ text: "Other sessions did not sign out. Try again.", tone: "error", title: "Sessions not closed" })
    } else {
      actionToast({ text: "All other sessions signed out.", tone: "success", title: "Sessions closed" })
    }

    revoking = false
  }

  const messages = (errors: unknown[]) =>
    errors.flatMap((entry) => {
      const text = messageTextSchema.safeParse(entry);

      if (text.success) {
        return text.data === "" ? [] : [text.data];
      }

      const parsed = messageObjectSchema.safeParse(entry);

      return parsed.success && parsed.data.message !== ""
        ? [parsed.data.message]
        : [];
    });
</script>

<svelte:head>
  <title>Security · Admin · Catalyst</title>
  <meta
    name="description"
    content="Admin security with password change and sessions."
  />
</svelte:head>

<div class="grid gap-8">
  <PageHeader
    description="Change your password or sign out other sessions. Multi-factor authentication is not available yet."
    title="Security"
  />

  <section aria-labelledby="password-heading" class="grid gap-5 rounded-xl border border-border bg-card p-4 pt-5 sm:p-5 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
    <div>
      <h2 id="password-heading" class="text-lg font-semibold text-foreground">Change password</h2>
      <p class="mt-1 max-w-[38ch] text-muted-foreground">
        Changing your password signs out other sessions. All three fields are
        required.
      </p>
    </div>

    <form
      aria-busy={saving.current}
      class="grid max-w-xl gap-5"
      novalidate
      onsubmit={(event) => {
        event.preventDefault()
        void passwordForm.handleSubmit()
      }}
    >
      <passwordForm.Field name="currentPassword">
        {#snippet children(field)}
          <Field.Field>
            <Field.Label for="current-password">Current password</Field.Label>
            <div class="relative">
              <Input
                autocomplete="current-password"
                id="current-password"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                class="h-12 pe-12"
                type={showCurrent ? "text" : "password"}
                value={field.state.value}
              />
              <Button
                aria-label={showCurrent ? "Hide current password" : "Show current password"}
                class="absolute inset-y-0 end-0 my-auto me-1"
                title={showCurrent ? "Hide current password" : "Show current password"}
                onclick={() => (showCurrent = !showCurrent)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                {#if showCurrent}
                  <EyeOffIcon class="size-4" aria-hidden="true" />
                {:else}
                  <EyeIcon class="size-4" aria-hidden="true" />
                {/if}
              </Button>
            </div>
          </Field.Field>
        {/snippet}
      </passwordForm.Field>

      <passwordForm.Field name="newPassword">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="new-password">New password</Field.Label>
            <div class="relative">
              <Input
                aria-describedby={errors.length ? "new-password-policy new-password-error" : "new-password-policy"}
                aria-invalid={errors.length ? true : undefined}
                autocomplete="new-password"
                class="h-12 pe-12"
                id="new-password"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type={showNew ? "text" : "password"}
                value={field.state.value}
              />
              <Button
                aria-label={showNew ? "Hide new password" : "Show new password"}
                class="absolute inset-y-0 end-0 my-auto me-1"
                title={showNew ? "Hide new password" : "Show new password"}
                onclick={() => (showNew = !showNew)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                {#if showNew}
                  <EyeOffIcon class="size-4" aria-hidden="true" />
                {:else}
                  <EyeIcon class="size-4" aria-hidden="true" />
                {/if}
              </Button>
            </div>
            <div id="new-password-policy">
              <span class="sr-only">{PASSWORD_POLICY_MESSAGE}</span>
              <PasswordPolicy class="mt-1" password={field.state.value} />
            </div>
            {#if errors.length}
              <p class="text-sm font-medium text-danger-ink" id="new-password-error">
                {errors[0]}
              </p>
            {/if}
          </Field.Field>
        {/snippet}
      </passwordForm.Field>

      <passwordForm.Field name="confirmPassword">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="confirm-password">Confirm new password</Field.Label>
            <div class="relative">
              <Input
                aria-describedby={errors.length ? "confirm-password-error" : undefined}
                aria-invalid={errors.length ? true : undefined}
                autocomplete="new-password"
                class="h-12 pe-12"
                id="confirm-password"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type={showConfirm ? "text" : "password"}
                value={field.state.value}
              />
              <Button
                aria-label={showConfirm ? "Hide confirmed password" : "Show confirmed password"}
                class="absolute inset-y-0 end-0 my-auto me-1"
                title={showConfirm ? "Hide confirmed password" : "Show confirmed password"}
                onclick={() => (showConfirm = !showConfirm)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                {#if showConfirm}
                  <EyeOffIcon class="size-4" aria-hidden="true" />
                {:else}
                  <EyeIcon class="size-4" aria-hidden="true" />
                {/if}
              </Button>
            </div>
            {#if errors.length}
              <p class="text-sm font-medium text-danger-ink" id="confirm-password-error">
                {errors[0]}
              </p>
            {/if}
          </Field.Field>
        {/snippet}
      </passwordForm.Field>

      <div>
        <LoadingButton class="min-h-11" loading={saving.current} loadingLabel="Changing..." type="submit">
          Change password
        </LoadingButton>
      </div>
    </form>
  </section>

  <section aria-labelledby="sessions-heading" class="grid gap-5 rounded-xl border border-border bg-card p-4 pt-5 sm:p-5 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
    <div>
      <h2 id="sessions-heading" class="text-lg font-semibold text-foreground">Active sessions</h2>
      <p class="mt-1 max-w-[38ch] text-muted-foreground">Sign out on other devices and browsers without changing your password.</p>
    </div>

    <div aria-busy={revoking} class="grid max-w-xl gap-4">
      <div>
        <LoadingButton
          class="min-h-11"
          loading={revoking}
          loadingLabel="Signing out..."
          onclick={() => (revokeOpen = true)}
          type="button"
          variant="destructive"
        >
          Sign out other sessions
        </LoadingButton>
      </div>
    </div>
  </section>
</div>

<ConfirmDialog
  bind:open={revokeOpen}
  confirmLabel="Sign out other sessions"
  danger
  description="Every other device and browser signs out. This browser stays signed in. The password does not change."
  onConfirm={revokeOthers}
  reason="none"
  title="Sign out other sessions?"
/>
