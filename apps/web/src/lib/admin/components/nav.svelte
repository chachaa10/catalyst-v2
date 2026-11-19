<script lang="ts">
  import BadgeCheck from "@lucide/svelte/icons/badge-check"
  import BarChart3 from "@lucide/svelte/icons/bar-chart-3"
  import BookOpen from "@lucide/svelte/icons/book-open"
  import Building2 from "@lucide/svelte/icons/building-2"
  import CalendarDays from "@lucide/svelte/icons/calendar-days"
  import CalendarOff from "@lucide/svelte/icons/calendar-off"
  import ClipboardList from "@lucide/svelte/icons/clipboard-list"
  import Clock3 from "@lucide/svelte/icons/clock-3"
  import GraduationCap from "@lucide/svelte/icons/graduation-cap"
  import History from "@lucide/svelte/icons/history"
  import Inbox from "@lucide/svelte/icons/inbox"
  import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard"
  import Lock from "@lucide/svelte/icons/lock"
  import Users from "@lucide/svelte/icons/users"
  import Archive from "@lucide/svelte/icons/archive"
  import type { AdminIconName, AdminNavGroup } from "../navigation.ts"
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

  const icons: Record<AdminIconName, typeof LayoutDashboard> = {
    archive: Archive,
    "badge-check": BadgeCheck,
    "bar-chart": BarChart3,
    "book-open": BookOpen,
    building: Building2,
    "calendar-days": CalendarDays,
    "calendar-off": CalendarOff,
    "clipboard-list": ClipboardList,
    clock: Clock3,
    "graduation-cap": GraduationCap,
    history: History,
    inbox: Inbox,
    "layout-dashboard": LayoutDashboard,
    lock: Lock,
    users: Users,
  }
</script>

<nav aria-label="Admin" class="flex-1 overflow-y-auto px-3 py-4">
  {#each groups as group (group.label)}
    <div class="mb-5 last:mb-0" data-group={group.id}>
      <p
        class="flex items-center gap-1.5 px-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
      >
        <span class="size-1.5 shrink-0 rounded-full bg-group" aria-hidden="true"
        ></span>
        {group.label}
      </p>
      <ul class="space-y-0.5">
        {#each group.items as item (item.href)}
          {@const active = isNavItemActive(pathname, item.href)}
          {@const Icon = icons[item.icon]}
          <li>
            <a
              href={item.href}
              onclick={onNavigate}
              aria-current={active ? "page" : undefined}
              class={cn(
                "group flex min-h-10 items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                active
                  ? "bg-group-soft font-semibold text-group-ink"
                  : "font-medium text-foreground/75 hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon
                class={cn(
                  "size-4 shrink-0 transition-colors",
                  active ? "text-group" : "text-group/75 group-hover:text-group"
                )}
              />
              <span class="truncate">{item.label}</span>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</nav>
