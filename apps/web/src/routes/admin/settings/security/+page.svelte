<script lang="ts">
  import { isPasswordValid, PASSWORD_POLICY_MESSAGE } from "@catalyst-v2/auth/password-policy"

  import { authClient } from "#lib/auth-client.ts";
  import Button from "#lib/ui/button.svelte";
  import { inputClass } from "#lib/ui/controls.ts";
  import Notice from "#lib/ui/notice.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
  import PasswordPolicy from "#lib/ui/password-policy.svelte";
  import { settle } from "../../../../lib/settle.ts";

  let currentPassword = $state("");
  let newPassword = $state("");
  let confirmPassword = $state("");
  let errorMessage = $state<string | null>(null);
  let successMessage = $state<string | null>(null);
  let saving = $state(false);
  let revoking = $state(false);
  let revokeMessage = $state<string | null>(null);

  const resetForm = () => {
    currentPassword = "";
    newPassword = "";
    confirmPassword = "";
  };

  const changePassword = async (event: SubmitEvent) => {
    event.preventDefault();
    errorMessage = null;
    successMessage = null;
    if (!isPasswordValid(newPassword)) {
      errorMessage = PASSWORD_POLICY_MESSAGE;
      return;
    }
    if (newPassword !== confirmPassword) {
      errorMessage = "The new passwords do not match.";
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
      errorMessage = "The service is unavailable. Try again.";
    } else if (result.value.error) {
      errorMessage = "The password did not change. Check the current password.";
    } else {
      successMessage = "The password changed. Other sessions signed out.";
      resetForm();
    }
    saving = false;
  };

  const revokeOthers = async () => {
    errorMessage = null;
    revokeMessage = null;
    revoking = true;
    const result = await settle(() => authClient.revokeSessions());
    if (!result.ok) {
      errorMessage = "The service is unavailable. Try again.";
    } else if (result.value.error) {
      errorMessage = "The sessions did not revoke. Try again.";
    } else {
      revokeMessage = "All other sessions signed out.";
    }
    revoking = false;
  };
</script>

<svelte:head>
  <title>Security · Admin · Catalyst</title>
  <meta name="description" content="Admin security with password change and sessions." />
</svelte:head>

<div class="max-w-[720px] space-y-8">
  <PageHeader
    icon="settings"
    accent="stone"
    title="Security"
    description="Change the password and manage sessions. MFA is not available yet."
  />

  {#if errorMessage}
    <Notice tone="error">{errorMessage}</Notice>
  {/if}
  {#if successMessage}
    <Notice tone="success">{successMessage}</Notice>
  {/if}

  <Panel padding="lg">
    <h2 class="text-xl font-semibold">Change password</h2>
    <p class="mt-1 max-w-[60ch] text-sm leading-6 text-lcc-stone">
      Use at least 8 characters with one number and one symbol. The change signs out other sessions.
    </p>
    <form novalidate class="mt-5 space-y-5" onsubmit={changePassword}>
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Current password</span>
        <input
          class={inputClass}
          id="current-password"
          name="currentPassword"
          type="password"
          autocomplete="current-password"
          bind:value={currentPassword}
        />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">New password</span>
        <input
          class={inputClass}
          id="new-password"
          name="newPassword"
          type="password"
          autocomplete="new-password"
          bind:value={newPassword}
        />
        <PasswordPolicy value={newPassword} class="mt-3" />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Confirm new password</span>
        <input
          class={inputClass}
          id="confirm-password"
          name="confirmPassword"
          type="password"
          autocomplete="new-password"
          bind:value={confirmPassword}
        />
      </label>
      <div class="border-t border-lcc-line pt-5">
        <Button type="submit" disabled={saving}>
          {saving ? "Changing..." : "Change password"}
        </Button>
      </div>
    </form>
  </Panel>

  <Panel padding="lg">
    <h2 class="text-xl font-semibold">Active sessions</h2>
    <p class="mt-1 max-w-[60ch] text-sm leading-6 text-lcc-stone">
      A password change already signs out other sessions. Use this action to sign them out at any time.
    </p>
    {#if revokeMessage}
      <div class="mt-4">
        <Notice tone="success">{revokeMessage}</Notice>
      </div>
    {/if}
    <div class="mt-5">
      <Button type="button" variant="danger" onclick={revokeOthers} disabled={revoking}>
        {revoking ? "Signing out..." : "Sign out other sessions"}
      </Button>
    </div>
  </Panel>
</div>
