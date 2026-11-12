<script lang="ts">
  // Item accents color the icon tiles.
  import type { AdminNavGroup } from "../navigation.ts"
  import { adminGroups, isNavItemActive } from "../navigation.ts"
  import { accentTile } from "#lib/ui/accent.ts"
  import Icon from "#lib/ui/icon.svelte"

  interface AdminNavProps {
    pathname: string
    groups?: AdminNavGroup[]
    onNavigate?: () => void
  }

  let {
    pathname,
    groups = adminGroups,
    onNavigate,
  }: AdminNavProps = $props()
</script>

<nav
  aria-label="Admin"
  class="flex-1 overflow-y-auto px-3 py-4 [scrollbar-color:var(--color-lcc-line)_transparent] [scrollbar-width:thin]"
>
  {#each groups as group, index (group.label)}
    <div class={index === 0 ? "" : "mt-6"}>
      <p
        class="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-lcc-stone"
      >
        {group.label}
      </p>
      <ul class="space-y-0.5">
        {#each group.items as item (item.href)}
          {@const active = isNavItemActive(pathname, item.href)}
          <li>
            <a
              href={item.href}
              onclick={onNavigate}
              aria-current={active ? "page" : undefined}
              class="group flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-[160ms] ease-lcc focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-lcc-cobalt {active
                ? 'bg-lcc-blue-soft font-semibold text-lcc-cobalt-deep'
                : 'font-medium text-lcc-ink/80 hover:bg-lcc-chalk hover:text-lcc-ink'}"
            >
              <span
                class="flex size-7 shrink-0 items-center justify-center rounded-lg {active
                  ? 'bg-lcc-paper text-lcc-cobalt shadow-[0_1px_2px_rgba(27,36,40,0.06)]'
                  : accentTile[item.accent]}"
              >
                <Icon name={item.icon} class="size-4" />
              </span>
              <span class="min-w-0 flex-1 truncate">{item.label}</span>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</nav>
