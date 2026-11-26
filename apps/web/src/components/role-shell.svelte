<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { authClient } from '#lib/auth-client.ts';
  import type { Snippet } from 'svelte';

  interface NavItem {
    href?: string;
    label: string;
  }

  interface NavGroup {
    items: NavItem[];
    label: string;
  }

  interface Props {
    children: Snippet;
    navGroups: NavGroup[];
    roleLabel: string;
    user: {
      email: string;
      name: string;
    };
  }

  let { children, navGroups, roleLabel, user }: Props = $props();

  let drawerOpen = $state(false);

  const displayName = $derived(user.name.trim() || user.email);

  const initials = $derived.by(() => {
    const parts = displayName.split(/\s+/u).slice(0, 2);
    return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
  });

  const currentLabel = $derived.by(() => {
    const items = navGroups.flatMap((group) => group.items);
    const active = items.find((item) => item.href === page.url.pathname);
    return active?.label ?? 'Overview';
  });

  const signOut = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => goto('/login')
      }
    });
  };
</script>

{#snippet navigation()}
  {#each navGroups as group}
    <div class="mb-6">
      <p class="px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-lcc-stone">
        {group.label}
      </p>
      <ul class="mt-2 space-y-1">
        {#each group.items as item}
          <li>
            {#if item.href}
              <a
                href={item.href}
                class="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-lcc-ink transition hover:bg-lcc-chalk hover:text-lcc-cobalt-deep"
                class:bg-lcc-cobalt-soft={item.href === page.url.pathname}
                class:text-lcc-cobalt-deep={item.href === page.url.pathname}
                onclick={() => (drawerOpen = false)}
              >
                <span>{item.label}</span>
              </a>
            {:else}
              <span class="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-lcc-stone">
                <span>{item.label}</span>
                <span class="rounded-full bg-lcc-chalk px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-lcc-stone">
                  Soon
                </span>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
{/snippet}

<div class="flex h-svh bg-lcc-chalk text-lcc-ink">
  <aside class="hidden w-72 shrink-0 border-r border-lcc-line bg-lcc-paper lg:flex lg:flex-col">
    <div class="border-b border-lcc-line px-6 py-6">
      <a href="/" class="flex items-center gap-3">
        <span class="grid h-10 w-10 place-items-center rounded-lg bg-lcc-cobalt text-xs font-bold tracking-tight text-white">
          LCC
        </span>
        <span>
          <span class="block text-sm font-semibold tracking-tight text-lcc-ink">Catalyst</span>
          <span class="block text-[11px] text-lcc-stone">Record system</span>
        </span>
      </a>
      <p class="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-lcc-cobalt">
        {roleLabel} workspace
      </p>
    </div>
    <nav class="flex-1 overflow-y-auto px-4 py-6" aria-label={`${roleLabel} navigation`}>
      {@render navigation()}
    </nav>
    <div class="border-t border-lcc-line p-4">
      <div class="flex items-center gap-3 rounded-xl bg-lcc-chalk p-3">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lcc-cobalt-soft text-xs font-bold text-lcc-cobalt-deep">
          {initials}
        </span>
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-lcc-ink">{displayName}</p>
          <p class="truncate text-xs text-lcc-stone">{user.email}</p>
        </div>
      </div>
      <button
        type="button"
        class="mt-3 w-full rounded-lg border border-lcc-line px-3 py-2 text-sm font-semibold text-lcc-ink transition hover:border-lcc-cobalt hover:text-lcc-cobalt"
        onclick={signOut}
      >
        Sign out
      </button>
    </div>
  </aside>

  <div class="flex min-w-0 flex-1 flex-col">
    <header class="flex h-16 shrink-0 items-center gap-4 border-b border-lcc-line bg-lcc-paper px-4 sm:px-6">
      <button
        type="button"
        class="grid h-9 w-9 place-items-center rounded-lg border border-lcc-line text-lcc-ink lg:hidden"
        aria-label="Open navigation"
        onclick={() => (drawerOpen = true)}
      >
        <span class="text-lg leading-none">≡</span>
      </button>
      <div class="min-w-0">
        <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-lcc-stone">
          {roleLabel} workspace
        </p>
        <p class="truncate text-sm font-semibold text-lcc-ink">{currentLabel}</p>
      </div>
      <div class="ml-auto flex items-center gap-3">
        <span class="hidden text-xs text-lcc-stone sm:block">{displayName}</span>
        <button
          type="button"
          class="rounded-lg border border-lcc-line px-3 py-2 text-xs font-semibold text-lcc-ink transition hover:border-lcc-cobalt hover:text-lcc-cobalt lg:hidden"
          onclick={signOut}
        >
          Sign out
        </button>
      </div>
    </header>
    <main class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {@render children()}
        <footer class="mt-8 border-t border-border pt-4">
          <a class="inline-flex min-h-11 items-center text-foreground underline underline-offset-4" href="/terms-and-conditions">
            Terms and Conditions
          </a>
        </footer>
      </div>
    </main>
  </div>
</div>

{#if drawerOpen}
  <div class="fixed inset-0 z-50 lg:hidden">
    <button
      type="button"
      class="absolute inset-0 bg-lcc-ink/40"
      aria-label="Close navigation"
      onclick={() => (drawerOpen = false)}
    ></button>
    <aside class="relative flex h-full w-[min(20rem,85vw)] flex-col border-r border-lcc-line bg-lcc-paper shadow-xl">
      <div class="flex items-center justify-between border-b border-lcc-line px-4 py-4">
        <span class="text-sm font-semibold text-lcc-ink">{roleLabel} workspace</span>
        <button
          type="button"
          class="rounded-lg border border-lcc-line px-3 py-1.5 text-xs font-semibold text-lcc-ink"
          onclick={() => (drawerOpen = false)}
        >
          Close
        </button>
      </div>
      <nav class="flex-1 overflow-y-auto px-4 py-4" aria-label={`${roleLabel} navigation`}>
        {@render navigation()}
      </nav>
      <div class="border-t border-lcc-line p-4">
        <button
          type="button"
          class="w-full rounded-lg border border-lcc-line px-3 py-2 text-sm font-semibold text-lcc-ink"
          onclick={signOut}
        >
          Sign out
        </button>
      </div>
    </aside>
  </div>
{/if}
