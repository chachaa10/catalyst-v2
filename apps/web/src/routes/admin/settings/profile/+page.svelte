<script lang="ts">
  import { untrack } from "svelte";

  import { authClient } from "#lib/auth-client.ts";
  import { LoadingButton, PageHeader } from "#lib/components/app/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { actionToast } from "#lib/feedback/action-toast.ts";

  import { settle } from "../../../../lib/settle.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let name = $state(untrack(() => data.user.name || ""));
  let nameError = $state<string | null>(null);
  let saving = $state(false);

  const dirty = $derived(name.trim() !== (data.user.name || "").trim());

  const saveName = async (event: SubmitEvent) => {
    event.preventDefault();
    nameError = null;
    const next = name.trim();
    if (next.length === 0) {
      nameError = "Enter a display name.";
      return;
    }
    saving = true;
    const result = await settle(() => authClient.updateUser({ name: next }));
    if (!result.ok) {
      actionToast({ text: "The service is unavailable. Try again.", tone: "error", title: "Name not saved" });
    } else if (result.value.error) {
      actionToast({ text: "The name did not save. Try again.", tone: "error", title: "Name not saved" });
    } else {
      actionToast({ text: "The name is saved.", tone: "success", title: "Name saved" });
    }
    saving = false;
  };
</script>

<svelte:head>
  <title>Profile · Admin · Catalyst</title>
  <meta name="description" content="Admin profile with name, email, and role." />
</svelte:head>

<div class="grid gap-8">
  <PageHeader
    description="Update your display name and review the account you are signed in with."
    title="Profile"
  />

  <section aria-labelledby="profile-details" class="grid gap-5 pt-1 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
    <div>
      <h2 id="profile-details" class="text-lg font-semibold text-foreground">Account details</h2>
      <p class="mt-1 max-w-[38ch] text-muted-foreground">
        Your email and role are read-only.
      </p>
    </div>

    <form aria-busy={saving} class="grid gap-5" novalidate onsubmit={saveName}>
      <Field.Field data-invalid={nameError ? true : undefined}>
        <Field.Label for="profile-name">Display name</Field.Label>
        <Input
          aria-describedby={nameError ? "profile-name-error" : undefined}
          aria-invalid={nameError ? true : undefined}
          autocomplete="name"
          bind:value={name}
          class="h-12 max-w-xl"
          id="profile-name"
          name="name"
          type="text"
        />
        {#if nameError}
          <p class="text-sm font-medium text-danger-ink" id="profile-name-error">
            {nameError}
          </p>
        {/if}
      </Field.Field>

      <dl class="divide-y divide-border border-y border-border bg-card">
        <div class="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt class="text-muted-foreground">Email</dt>
          <dd class="font-medium wrap-break-word text-foreground" id="profile-email">{data.user.email}</dd>
        </div>
        <div class="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt class="text-muted-foreground">Role</dt>
          <dd class="font-medium text-foreground capitalize" id="profile-role">{data.actor.role}</dd>
        </div>
      </dl>

      <div class="flex flex-wrap items-center gap-3">
        {#if !dirty}
          <span class="text-sm text-muted-foreground">No unsaved changes.</span>
        {/if}
        <LoadingButton
          class="min-h-11"
          disabled={!dirty}
          loading={saving}
          loadingLabel="Saving..."
          type="submit"
        >
          Save name
        </LoadingButton>
      </div>

    </form>
  </section>
</div>
