<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { authClient } from '#lib/auth-client.ts';
  import { Badge } from '#lib/components/ui/badge/index.js';
  import AccountUtilities from '#lib/navigation/account-utilities.svelte';
  import SectionBar from '#lib/navigation/section-bar.svelte';
  import WorkDestinations from '#lib/navigation/work-destinations.svelte';
  import { roleLabels, sectionOfPath } from '#lib/navigation/work-nav.ts';
  import type { RoleKey } from '#lib/navigation/work-nav.ts';
  import type { Snippet } from 'svelte';

  interface Props {
    children: Snippet;
    role: RoleKey;
    user: {
      email: string;
      name: string;
    };
  }

  let { children, role, user }: Props = $props();

  let drawerOpen = $state(false);

  const roleLabel = $derived(roleLabels[role]);

  /** The section that holds the open screen. It marks one destination. */
  const current = $derived(sectionOfPath(role, page.url.pathname));

  const displayName = $derived(user.name.trim() || user.email);

  const initials = $derived.by(() => {
    const parts = displayName.split(/\s+/u).slice(0, 2);
    return parts.map((part) => part.charAt(0).toUpperCase()).join('');
  });

  const signOut = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => goto('/login')
      }
    });
  };
</script>

<div class="flex h-svh bg-background text-foreground">
  <aside
    class="hidden w-72 shrink-0 flex-col border-r border-border bg-card lg:flex"
    aria-label={`${roleLabel} sidebar`}
  >
    <div class="border-b border-border px-6 py-6">
      <a href="/" class="flex items-center gap-3">
        <span
          class="grid size-10 place-items-center rounded-lg bg-primary text-xs font-bold tracking-tight text-primary-foreground"
        >
          LCC
        </span>
        <span>
          <span class="block text-sm font-semibold tracking-tight text-foreground">Catalyst</span>
          <span class="block text-[11px] text-muted-foreground">Record system</span>
        </span>
      </a>
      <p class="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-ink">
        {roleLabel} workspace
      </p>
    </div>
    <WorkDestinations pathname={page.url.pathname} {role} />
    <div class="border-t border-border p-4">
      <div class="flex items-center gap-3 rounded-xl bg-muted p-3">
        <span
          class="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-ink"
        >
          {initials}
        </span>
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-foreground">{displayName}</p>
          <p class="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
      </div>
    </div>
    <AccountUtilities {role} onSignOut={signOut} />
  </aside>

  <div class="flex min-w-0 flex-1 flex-col">
    <header
      class="flex h-16 shrink-0 items-center gap-4 border-b border-border bg-card px-4 sm:px-6"
    >
      <button
        type="button"
        class="grid size-11 place-items-center rounded-lg border border-border text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:hidden"
        aria-label="Open navigation"
        onclick={() => (drawerOpen = true)}
      >
        <span class="text-lg leading-none">≡</span>
      </button>
      <div class="min-w-0">
        <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {roleLabel} workspace
        </p>
        <p class="truncate text-sm font-semibold text-foreground">
          {current?.label ?? 'Overview'}
        </p>
      </div>
      <div class="ml-auto flex items-center gap-3">
        <Badge variant="secondary" class="hidden h-6 px-2 font-medium sm:inline-flex">
          {roleLabel}
        </Badge>
      </div>
    </header>
    <main class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <SectionBar pathname={page.url.pathname} section={current} />
        {@render children()}
      </div>
    </main>
  </div>
</div>

{#if drawerOpen}
  <div class="fixed inset-0 z-50 lg:hidden">
    <button
      type="button"
      class="absolute inset-0 bg-foreground/40"
      aria-label="Close navigation"
      onclick={() => (drawerOpen = false)}
    ></button>
    <aside
      class="relative flex h-full w-[min(20rem,85vw)] flex-col border-r border-border bg-card shadow-xl"
      aria-label={`${roleLabel} navigation drawer`}
    >
      <div class="flex items-center justify-between border-b border-border px-4 py-4">
        <span class="text-sm font-semibold text-foreground">{roleLabel} workspace</span>
        <button
          type="button"
          class="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onclick={() => (drawerOpen = false)}
        >
          Close
        </button>
      </div>
      <WorkDestinations
        pathname={page.url.pathname}
        {role}
        onNavigate={() => (drawerOpen = false)}
      />
      <AccountUtilities {role} onSignOut={signOut} />
    </aside>
  </div>
{/if}
