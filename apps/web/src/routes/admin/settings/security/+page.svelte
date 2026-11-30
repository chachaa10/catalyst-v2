<script lang="ts">
  import {
    isPasswordValid,
    PASSWORD_POLICY_MESSAGE,
  } from "@catalyst-v2/auth/password-policy";
  import EyeIcon from "@lucide/svelte/icons/eye";
  import EyeOffIcon from "@lucide/svelte/icons/eye-off";

  import { authClient } from "#lib/auth-client.ts";
  import {
    ConfirmDialog,
    LoadingButton,
    PageHeader,
    PasswordPolicy,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { actionToast } from "#lib/feedback/action-toast.ts";

  import { settle } from "../../../../lib/settle.ts";

  let currentPassword = $state("");
  let newPassword = $state("");
  let confirmPassword = $state("");
  let newPasswordError = $state<string | null>(null);
  let confirmError = $state<string | null>(null);
  let saving = $state(false);
  let revoking = $state(false);
  let showCurrent = $state(false);
  let showNew = $state(false);
  let showConfirm = $state(false);
  let revokeOpen = $state(false);

  const resetForm = () => {
    currentPassword = "";
    newPassword = "";
    confirmPassword = "";
  };

  const changePassword = async (event: SubmitEvent) => {
    event.preventDefault();
    newPasswordError = null;
    confirmError = null;
    if (!isPasswordValid(newPassword)) {
      newPasswordError = PASSWORD_POLICY_MESSAGE;
      return;
    }
    if (newPassword !== confirmPassword) {
      confirmError = "The new passwords do not match.";
      return;
    }
    saving = true;
    const result = await settle(() =>
      authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      })
    );
    if (!result.ok) {
      actionToast({ text: "The service is unavailable. Try again.", tone: "error", title: "Password not changed" });
    } else if (result.value.error) {
      actionToast({ text: "The password did not change. Check the current password.", tone: "error", title: "Password not changed" });
    } else {
      actionToast({ text: "The password changed. Other sessions signed out.", tone: "success", title: "Password changed" });
      resetForm();
    }
    saving = false;
  };

  const revokeOthers = async () => {
    revoking = true;
    const result = await settle(() => authClient.revokeSessions());
    if (!result.ok) {
      actionToast({ text: "The service is unavailable. Try again.", tone: "error", title: "Sessions not closed" });
    } else if (result.value.error) {
      actionToast({ text: "Other sessions did not sign out. Try again.", tone: "error", title: "Sessions not closed" });
    } else {
      actionToast({ text: "All other sessions signed out.", tone: "success", title: "Sessions closed" });
    }
    revoking = false;
  };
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

  <section aria-labelledby="password-heading" class="grid gap-5 pt-1 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
    <div>
      <h2 id="password-heading" class="text-lg font-semibold text-foreground">Change password</h2>
      <p class="mt-1 max-w-[38ch] text-muted-foreground">
        Changing your password signs out other sessions. All three fields are
        required.
      </p>
    </div>

    <form aria-busy={saving} class="grid max-w-xl gap-5" novalidate onsubmit={changePassword}>
      <Field.Field>
        <Field.Label for="current-password">Current password</Field.Label>
        <div class="relative">
          <Input
            autocomplete="current-password"
            bind:value={currentPassword}
            class="h-12 pe-12"
            id="current-password"
            name="currentPassword"
            type={showCurrent ? "text" : "password"}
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

      <Field.Field>
        <Field.Label for="new-password">New password</Field.Label>
        <div class="relative">
          <Input
            aria-describedby={newPasswordError ? "new-password-policy new-password-error" : "new-password-policy"}
            aria-invalid={newPasswordError ? true : undefined}
            autocomplete="new-password"
            bind:value={newPassword}
            class="h-12 pe-12"
            id="new-password"
            name="newPassword"
            type={showNew ? "text" : "password"}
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
          <PasswordPolicy class="mt-1" password={newPassword} />
        </div>
        {#if newPasswordError}
          <p class="text-sm font-medium text-danger-ink" id="new-password-error">
            {newPasswordError}
          </p>
        {/if}
      </Field.Field>

      <Field.Field>
        <Field.Label for="confirm-password">Confirm new password</Field.Label>
        <div class="relative">
          <Input
            aria-describedby={confirmError ? "confirm-password-error" : undefined}
            aria-invalid={confirmError ? true : undefined}
            autocomplete="new-password"
            bind:value={confirmPassword}
            class="h-12 pe-12"
            id="confirm-password"
            name="confirmPassword"
            type={showConfirm ? "text" : "password"}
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
        {#if confirmError}
          <p class="text-sm font-medium text-danger-ink" id="confirm-password-error">
            {confirmError}
          </p>
        {/if}
      </Field.Field>

      <div>
        <LoadingButton class="min-h-11" loading={saving} loadingLabel="Changing..." type="submit">
          Change password
        </LoadingButton>
      </div>

    </form>
  </section>

  <section aria-labelledby="sessions-heading" class="grid gap-5 border-t border-border pt-5 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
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
