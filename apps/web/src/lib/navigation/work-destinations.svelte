<script lang="ts">
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Briefcase from "@lucide/svelte/icons/briefcase";
  import Building2 from "@lucide/svelte/icons/building-2";
  import ClipboardList from "@lucide/svelte/icons/clipboard-list";
  import Clock3 from "@lucide/svelte/icons/clock-3";
  import FileText from "@lucide/svelte/icons/file-text";
  import GraduationCap from "@lucide/svelte/icons/graduation-cap";
  import Inbox from "@lucide/svelte/icons/inbox";
  import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
  import Users from "@lucide/svelte/icons/users";
  import { cn } from "#lib/utils.js";
  import { roleLabels, sectionOfPath, workSections } from "./work-nav.ts";
  import type { RoleKey, WorkNavIcon } from "./work-nav.ts";

  interface Props {
    onNavigate?: () => void;
    pathname: string;
    role: RoleKey;
  }

  let { onNavigate, pathname, role }: Props = $props();

  const icons: Record<WorkNavIcon, typeof LayoutDashboard> = {
    "book-open": BookOpen,
    briefcase: Briefcase,
    building: Building2,
    "clipboard-list": ClipboardList,
    clock: Clock3,
    "file-text": FileText,
    "graduation-cap": GraduationCap,
    inbox: Inbox,
    "layout-dashboard": LayoutDashboard,
    users: Users,
  };

  const sections = $derived(workSections[role]);
  const current = $derived(sectionOfPath(role, pathname));
</script>

<!-- The five work destinations. The current section carries aria-current. -->
<nav
  aria-label={`${roleLabels[role]} navigation`}
  class="flex-1 overflow-y-auto px-3 py-4"
>
  <ul class="space-y-1">
    {#each sections as section (section.href)}
      {@const active = current?.href === section.href}
      {@const Icon = icons[section.icon]}
      <li>
        <a
          href={section.href}
          onclick={onNavigate}
          aria-current={active ? "page" : undefined}
          class={cn(
            "group flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            active
              ? "bg-primary-soft font-semibold text-primary-ink"
              : "font-medium text-foreground/80 hover:bg-muted hover:text-foreground"
          )}
        >
          <Icon
            class={cn(
              "size-4 shrink-0",
              active
                ? "text-primary"
                : "text-muted-foreground group-hover:text-primary"
            )}
          />
          <span class="truncate">{section.label}</span>
        </a>
      </li>
    {/each}
  </ul>
</nav>
