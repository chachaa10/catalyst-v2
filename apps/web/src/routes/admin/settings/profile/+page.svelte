<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import {
    Banner,
    FormActions,
    LiveRegion,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";

  import { settle } from "../../../../lib/settle.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let name = $state("");
  let errorMessage = $state<string | null>(null);
  let successMessage = $state<string | null>(null);
  let saving = $state(false);

  $effect(() => {
    name = data.user.name || "";
  });

  const staticClass =
    "rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground";

  const saveName = async (event: SubmitEvent) => {
    event.preventDefault();
    errorMessage = null;
    successMessage = null;
    const next = name.trim();
    if (next.length === 0) {
      errorMessage = "Enter a display name.";
      return;
    }
    saving = true;
    const result = await settle(() => authClient.updateUser({ name: next }));
    if (!result.ok) {
      errorMessage = "The service is unavailable. Try again.";
    } else if (result.value.error) {
      errorMessage = "The name did not save. Try again.";
    } else {
      successMessage = "The name is saved.";
    }
    saving = false;
  };
</script>

<svelte:head>
  <title>Profile · Admin · Catalyst</title>
  <meta name="description" content="Admin profile with name, email, and role." />
</svelte:head>

<div class="max-w-[720px] space-y-6">
  <PageHeader
    description="The admin name, email, and role. The email stays read-only."
    title="Profile"
  />

  <LiveRegion message={errorMessage ?? successMessage ?? ""} />

  {#if errorMessage}
    <Banner description={errorMessage} tone="error" />
  {/if}

  {#if successMessage}
    <Banner description={successMessage} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Account details</CardTitle>
    </CardHeader>

    <CardContent>
      <form class="grid gap-5" novalidate onsubmit={saveName}>
        <Field.Field>
          <Field.Label for="profile-name">Display name</Field.Label>
          <Input
            autocomplete="name"
            bind:value={name}
            id="profile-name"
            name="name"
            type="text"
          />
        </Field.Field>

        <div class="grid gap-1.5">
          <span class="text-sm font-semibold text-foreground">Email</span>
          <p class={staticClass} id="profile-email">{data.user.email}</p>
          <p class="text-xs leading-5 text-muted-foreground">
            The email is the signed-in admin email. It stays read-only.
          </p>
        </div>

        <div class="grid gap-1.5">
          <span class="text-sm font-semibold text-foreground">Role</span>
          <p class="{staticClass} capitalize" id="profile-role">
            {data.actor.role}
          </p>
        </div>

        <FormActions>
          <LoadingButton
            loading={saving}
            loadingLabel="Saving..."
            type="submit"
          >
            Save name
          </LoadingButton>
        </FormActions>
      </form>
    </CardContent>
  </Card>
</div>
