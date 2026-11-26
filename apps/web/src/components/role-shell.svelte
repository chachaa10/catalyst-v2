<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { authClient } from '#lib/auth-client.ts';
  import { Badge } from '#lib/components/ui/badge/index.js';
  import { cn } from '#lib/utils.js';
  import type { Snippet } from 'svelte';

  interface NavItem {
    href: string;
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
    return parts.map((part) => part.charAt(0).toUpperCase()).join('');
  });

  /** A role item stays active on its own child routes. */
  const isActive = (href: string, pathname: string) => {
    const home = href.split('/').filter(Boolean).length === 1;
    if (home) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const currentLabel = $derived.by(() => {
    const items = navGroups.flatMap((group) => group.items);
    const [active] = items
      .filter((item) => isActive(item.href, page.url.pathname))
      .toSorted((left, right) => right.href.length - left.href.length);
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
  {#each navGroups as group (group.label)}
    <div class="mb-6">
      <p class="px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        {group.label}
      </p>
      <ul class="mt-2 space-y-1">
        {#each group.items as item (item.href)}
          {@const active = isActive(item.href, page.url.pathname)}
          <li>
            <a
              href={item.href}
              aria-current={active ? 'page' : undefined}
              class={cn(
                'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                active && 'bg-primary-soft text-primary-ink'
              )}
              onclick={() => (drawerOpen = false)}
            >
              <span>{item.label}</span>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
{/snippet}

<div class="flex h-svh bg-background text-foreground">
  <aside class="hidden w-72 shrink-0 border-r border-border bg-card lg:flex lg:flex-col">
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
    <nav class="flex-1 overflow-y-auto px-4 py-6" aria-label={`${roleLabel} navigation`}>
      {@render navigation()}
    </nav>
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
      <button
        type="button"
        class="mt-3 w-full rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        onclick={signOut}
      >
        Sign out
      </button>
    </div>
  </aside>

  <div class="flex min-w-0 flex-1 flex-col">
    <header
      class="flex h-16 shrink-0 items-center gap-4 border-b border-border bg-card px-4 sm:px-6"
    >
      <button
        type="button"
        class="grid size-9 place-items-center rounded-lg border border-border text-foreground lg:hidden"
        aria-label="Open navigation"
        onclick={() => (drawerOpen = true)}
      >
        <span class="text-lg leading-none">≡</span>
      </button>
      <div class="min-w-0">
        <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {roleLabel} workspace
        </p>
        <p class="truncate text-sm font-semibold text-foreground">{currentLabel}</p>
      </div>
      <div class="ml-auto flex items-center gap-3">
        <Badge variant="secondary" class="hidden h-6 px-2 font-medium sm:inline-flex">
          {roleLabel}
        </Badge>
        <button
          type="button"
          class="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground lg:hidden"
          onclick={signOut}
        >
          Sign out
        </button>
      </div>
    </header>
    <main class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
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
      class="absolute inset-0 bg-foreground/40"
      aria-label="Close navigation"
      onclick={() => (drawerOpen = false)}
    ></button>
    <aside
      class="relative flex h-full w-[min(20rem,85vw)] flex-col border-r border-border bg-card shadow-xl"
    >
      <div class="flex items-center justify-between border-b border-border px-4 py-4">
        <span class="text-sm font-semibold text-foreground">{roleLabel} workspace</span>
        <button
          type="button"
          class="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground"
          onclick={() => (drawerOpen = false)}
        >
          Close
        </button>
      </div>
      <nav class="flex-1 overflow-y-auto px-4 py-4" aria-label={`${roleLabel} navigation`}>
        {@render navigation()}
      </nav>
      <div class="border-t border-border p-4">
        <button
          type="button"
          class="w-full rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground"
          onclick={signOut}
        >
          Sign out
        </button>
      </div>
    </aside>
  </div>
{/if}
