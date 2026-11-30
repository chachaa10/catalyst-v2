<script lang="ts">
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Building2 from "@lucide/svelte/icons/building-2";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ClipboardList from "@lucide/svelte/icons/clipboard-list";
  import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
  import Users from "@lucide/svelte/icons/users";
  import { untrack } from "svelte";

  import { adminSections } from "#lib/admin/navigation.ts";
  import { Button } from "#lib/components/ui/button/index.js";
  import type { WorkSection } from "#lib/navigation/work-nav.ts";
  import { cn } from "#lib/utils.js";

  let { pathname, section, onNavigate }: {
    pathname: string;
    section: WorkSection | null;
    onNavigate?: () => void;
  } = $props();

  const icons: Partial<Record<WorkSection["icon"], typeof LayoutDashboard>> = {
    "book-open": BookOpen,
    building: Building2,
    "clipboard-list": ClipboardList,
    "layout-dashboard": LayoutDashboard,
    users: Users,
  };

  // The section that holds the open screen starts open. The other sections
  // stay closed, so the rail reads as one accordion.
  let openId = $state<string | null>(untrack(() => section?.id ?? null));

  $effect(() => {
    const path = pathname;
    const next = section?.id ?? null;
    if (path && next) {
      openId = next;
    }
  });

  const within = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const toggle = (id: string) => {
    openId = openId === id ? null : id;
  };

  const itemClass = (active: boolean) =>
    cn(
      "flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 font-medium whitespace-normal hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
      active && "nav-active bg-group-soft font-semibold text-group-ink"
    );
</script>

<nav aria-label="Admin navigation" class="px-3 py-4">
  <ul class="grid gap-1">
    {#each adminSections as destination (destination.id)}
      {@const active = section?.id === destination.id}
      {@const hasPages = destination.pages.length > 1}
      {@const open = openId === destination.id}
      {@const Icon = icons[destination.icon] ?? LayoutDashboard}
      <li data-group={destination.id}>
        {#if hasPages}
          <Button
            aria-expanded={open}
            class={cn("h-auto justify-start gap-3 text-left", itemClass(active))}
            onclick={() => toggle(destination.id)}
            variant="ghost"
          >
            <Icon aria-hidden="true" class="size-5 shrink-0" strokeWidth={2} />
            <span class="min-w-0 flex-1 wrap-anywhere">{destination.label}</span>
            <ChevronDown
              aria-hidden="true"
              class={cn(
                "size-4 shrink-0 transition-transform motion-reduce:transition-none",
                open && "rotate-180"
              )}
            />
          </Button>
        {:else}
          <a
            aria-current={active ? "page" : undefined}
            class={itemClass(active)}
            href={destination.href}
            onclick={onNavigate}
          >
            <Icon aria-hidden="true" class="size-5 shrink-0" strokeWidth={2} />
            <span class="wrap-anywhere">{destination.label}</span>
          </a>
        {/if}

        {#if hasPages && open}
          <ul class="nav-pages ms-5 my-1 grid border-s border-border ps-3" aria-label={destination.label}>
            {#each destination.pages as item (item.href)}
              {@const current = within(item.href)}
              <li>
                <a
                  aria-current={current ? (pathname === item.href ? "page" : "location") : undefined}
                  class="flex min-h-11 items-center rounded-md px-3 py-2 text-sm wrap-anywhere hover:bg-muted"
                  class:current
                  href={item.href}
                  onclick={onNavigate}
                >{item.label}</a>
              </li>
            {/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
</nav>

<style>
  .current {
    color: var(--group-ink);
    font-weight: 650;
    text-decoration: underline;
    text-underline-offset: 0.25em;
  }

  @media (forced-colors: active) {
    :global(.nav-active) {
      outline: 1px solid LinkText;
      outline-offset: -2px;
    }
  }
</style>
