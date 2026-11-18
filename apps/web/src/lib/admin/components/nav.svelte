<script lang="ts">
  import type { AdminNavGroup } from "../navigation.ts"
  import { adminGroups, isNavItemActive } from "../navigation.ts"
  import { cn } from "#lib/utils.ts"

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

<nav aria-label="Admin" class="flex-1 overflow-y-auto px-3 py-4">
  {#each groups as group (group.label)}
    <div class="mb-5 last:mb-0">
      <p
        class="px-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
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
              class={cn(
                "flex min-h-10 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-foreground/75 hover:bg-muted hover:text-foreground"
              )}
            >
              <item.icon class="size-4 shrink-0" />
              <span class="truncate">{item.label}</span>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</nav>
