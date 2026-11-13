<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import Button from "#lib/ui/button.svelte";
  import { inputClass } from "#lib/ui/controls.ts";
  import Notice from "#lib/ui/notice.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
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
    "rounded-control border border-lcc-line bg-lcc-chalk px-4 py-3 text-sm text-lcc-stone";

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
    const result = await settle(() =>
      authClient.updateUser({ name: next })
    );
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

<div class="max-w-[720px] space-y-8">
  <PageHeader
    icon="user"
    accent="stone"
    title="Profile"
    description="The admin name, email, and role. The email stays read-only."
  />

  {#if errorMessage}
    <Notice tone="error">{errorMessage}</Notice>
  {/if}
  {#if successMessage}
    <Notice tone="success">{successMessage}</Notice>
  {/if}

  <Panel padding="lg">
    <h2 class="text-xl font-semibold">Account details</h2>
    <form novalidate class="mt-5 space-y-5" onsubmit={saveName}>
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Display name</span>
        <input
          class={inputClass}
          id="profile-name"
          name="name"
          type="text"
          autocomplete="name"
          bind:value={name}
        />
      </label>

      <div>
        <span class="mb-1.5 block text-sm font-semibold">Email</span>
        <p class={staticClass} id="profile-email">{data.user.email}</p>
        <p class="mt-1.5 text-xs leading-5 text-lcc-stone">
          The email is the signed-in admin email. It stays read-only.
        </p>
      </div>

      <div>
        <span class="mb-1.5 block text-sm font-semibold">Role</span>
        <p class="{staticClass} capitalize" id="profile-role">{data.actor.role}</p>
      </div>

      <div class="border-t border-lcc-line pt-5">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save name"}
        </Button>
      </div>
    </form>
  </Panel>
</div>
