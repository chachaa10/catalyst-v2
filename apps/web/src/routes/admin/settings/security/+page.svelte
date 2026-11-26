<script lang="ts">
  import {
    isPasswordValid,
    PASSWORD_POLICY_MESSAGE,
  } from "@catalyst-v2/auth/password-policy";

  import { authClient } from "#lib/auth-client.ts";
  import {
    Banner,
    FormActions,
    LiveRegion,
    LoadingButton,
    PageHeader,
    PasswordPolicy,
  } from "#lib/components/app/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";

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

  const announcement = $derived(
    errorMessage ?? successMessage ?? revokeMessage ?? ""
  );
</script>

<svelte:head>
  <title>Security · Admin · Catalyst</title>
  <meta
    name="description"
    content="Admin security with password change and sessions."
  />
</svelte:head>

<div class="max-w-[720px] space-y-6">
  <PageHeader
    description="Change the password and manage sessions. MFA is not available yet."
    title="Security"
  />

  <LiveRegion message={announcement} />

  {#if errorMessage}
    <Banner description={errorMessage} tone="error" />
  {/if}

  {#if successMessage}
    <Banner description={successMessage} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Change password</CardTitle>
      <CardDescription class="max-w-[60ch] leading-6">
        Use at least 8 characters with one number and one symbol. The change
        signs out other sessions.
      </CardDescription>
    </CardHeader>

    <CardContent>
      <form class="grid gap-5" novalidate onsubmit={changePassword}>
        <Field.Field>
          <Field.Label for="current-password">Current password</Field.Label>
          <Input
            autocomplete="current-password"
            bind:value={currentPassword}
            id="current-password"
            name="currentPassword"
            type="password"
          />
        </Field.Field>

        <Field.Field>
          <Field.Label for="new-password">New password</Field.Label>
          <Input
            autocomplete="new-password"
            bind:value={newPassword}
            id="new-password"
            name="newPassword"
            type="password"
          />
          <PasswordPolicy class="mt-1" password={newPassword} />
        </Field.Field>

        <Field.Field>
          <Field.Label for="confirm-password">Confirm new password</Field.Label>
          <Input
            autocomplete="new-password"
            bind:value={confirmPassword}
            id="confirm-password"
            name="confirmPassword"
            type="password"
          />
        </Field.Field>

        <FormActions>
          <LoadingButton
            loading={saving}
            loadingLabel="Changing..."
            type="submit"
          >
            Change password
          </LoadingButton>
        </FormActions>
      </form>
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Active sessions</CardTitle>
      <CardDescription class="max-w-[60ch] leading-6">
        A password change already signs out other sessions. Use this action to
        sign them out at any time.
      </CardDescription>
    </CardHeader>

    <CardContent class="grid gap-4">
      {#if revokeMessage}
        <Banner description={revokeMessage} tone="success" />
      {/if}

      <div>
        <LoadingButton
          loading={revoking}
          loadingLabel="Signing out..."
          onclick={revokeOthers}
          type="button"
          variant="destructive"
        >
          Sign out other sessions
        </LoadingButton>
      </div>
    </CardContent>
  </Card>
</div>
