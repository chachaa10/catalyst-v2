<script lang="ts">
  import { page } from "$app/state";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Briefcase from "@lucide/svelte/icons/briefcase";
  import Building2 from "@lucide/svelte/icons/building-2";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ClipboardList from "@lucide/svelte/icons/clipboard-list";
  import Clock3 from "@lucide/svelte/icons/clock-3";
  import FileText from "@lucide/svelte/icons/file-text";
  import GraduationCap from "@lucide/svelte/icons/graduation-cap";
  import Inbox from "@lucide/svelte/icons/inbox";
  import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
  import LogOut from "@lucide/svelte/icons/log-out";
  import Users from "@lucide/svelte/icons/users";
  import type { Snippet } from "svelte";

  import SignOutForm from "#lib/auth/sign-out-form.svelte";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
  } from "#lib/components/ui/dropdown-menu/index.js";
  import {
    isCurrentPage,
    sectionOfPath,
    workSections,
  } from "#lib/navigation/work-nav.ts";
  import type { WorkNavIcon } from "#lib/navigation/work-nav.ts";
  import { cn } from "#lib/utils.js";

  interface Props {
    children: Snippet;
    user: {
      email: string;
      name: string;
    };
  }

  let { children, user }: Props = $props();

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

  const sections = workSections.student;

  const pathname = $derived(page.url.pathname);
  const currentSection = $derived(sectionOfPath("student", pathname));

  const displayName = $derived(user.name.trim() || user.email);

  const initials = $derived.by(() => {
    const parts = displayName.split(/\s+/u).slice(0, 2);

    return parts.map((part) => part.charAt(0).toUpperCase()).join("");
  });
</script>

<div class="flex h-svh flex-col bg-background text-foreground">
  <header
    class="sticky top-0 z-40 grid h-15 shrink-0 grid-cols-[1fr_auto] items-center border-b border-border bg-card px-4 sm:px-6 lg:grid-cols-[1fr_auto_1fr]"
  >
    <a
      href="/"
      class="flex min-h-11 shrink-0 items-center gap-3 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span
        class="grid size-10 place-items-center rounded-lg bg-primary text-xs font-bold tracking-tight text-primary-foreground"
      >
        LCC
      </span>
      <span>
        <span class="block text-sm leading-5 font-semibold tracking-tight text-foreground">
          Catalyst
        </span>
        <span class="block text-xs leading-4 text-muted-foreground">
          Record system
        </span>
      </span>
    </a>

    <nav
      aria-label="Student"
      class="hidden items-center justify-self-center gap-1 lg:flex"
    >
      {#each sections as section (section.href)}
        {@const active = currentSection?.href === section.href}
        <a
          href={section.href}
          aria-current={active ? "page" : undefined}
          class={cn(
            "inline-flex min-h-11 items-center rounded-lg px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            active
              ? "bg-primary-soft font-semibold text-primary-ink"
              : "font-normal text-muted-foreground hover:text-foreground"
          )}
        >
          <span>{section.label}</span>
        </a>
      {/each}
    </nav>

    <div class="col-start-2 shrink-0 justify-self-end lg:col-start-3">
      <DropdownMenu>
        <DropdownMenuTrigger>
          {#snippet child({ props })}
            <Button
              {...props}
              variant="ghost"
              aria-label="Account menu"
              title="Account menu"
              class="min-h-11 gap-2 px-2"
            >
              <span
                class="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-ink"
                aria-hidden="true"
              >
                {initials}
              </span>
              <span class="hidden max-w-40 truncate text-sm md:block">
                {displayName}
              </span>
              <ChevronDown class="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
            </Button>
          {/snippet}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          class="w-64 max-w-[calc(100vw-2rem)] motion-reduce:animate-none"
        >
          <DropdownMenuLabel>
            <span class="block font-semibold wrap-anywhere">{displayName}</span>
            <span class="block font-normal wrap-anywhere text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            {#snippet child({ props })}
              <a
                {...props}
                href="/student/data-requests"
                class="flex min-h-11 w-full items-center gap-2"
              >
                <FileText class="size-4 shrink-0" aria-hidden="true" />
                Data requests
              </a>
            {/snippet}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {#each [
            { href: "/privacy", label: "Privacy statement" },
            { href: "/terms-and-conditions", label: "Terms and conditions" },
          ] as item (item.href)}
            <DropdownMenuItem>
              {#snippet child({ props })}
                <a
                  {...props}
                  href={item.href}
                  class="flex min-h-11 w-full items-center gap-2 text-muted-foreground"
                >
                  {item.label}
                </a>
              {/snippet}
            </DropdownMenuItem>
          {/each}
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            {#snippet child({ props })}
              <div {...props} class="flex min-h-11 w-full items-center gap-2">
                <LogOut class="size-4 shrink-0" aria-hidden="true" />
                <SignOutForm variant="ghost" />
              </div>
            {/snippet}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </header>

  <main class="min-h-0 flex-1 overflow-y-auto">
    {#if currentSection && currentSection.pages.length > 1}
      <nav
        aria-label={`${currentSection.label} pages`}
        class="border-b border-border"
      >
        <div
          class="mx-auto flex w-full max-w-[55rem] overflow-x-auto px-4 sm:px-6 lg:max-w-[64rem] xl:max-w-[80rem] 2xl:max-w-[88rem]"
        >
          {#each currentSection.pages as item (item.href)}
            {@const active = isCurrentPage(pathname, item.href)}
            <a
              href={item.href}
              aria-current={active ? "page" : undefined}
              class={cn(
                "inline-flex min-h-11 shrink-0 items-center px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                active
                  ? "border-b-2 border-primary font-semibold text-foreground"
                  : "border-b-2 border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </a>
          {/each}
        </div>
      </nav>
    {/if}

    <div
      class="mx-auto w-full max-w-[55rem] px-4 py-6 sm:px-6 lg:max-w-[64rem] xl:max-w-[80rem] 2xl:max-w-[88rem]"
    >
      {@render children()}
    </div>
  </main>

  <nav
    aria-label="Student"
    class="flex shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
  >
    {#each sections as section (section.href)}
      {@const Icon = icons[section.icon]}
      {@const active = currentSection?.href === section.href}
      <a
        href={section.href}
        aria-current={active ? "page" : undefined}
        class={cn(
          "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 py-2 text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          active && "font-semibold text-primary-ink"
        )}
      >
        <Icon class="size-5 shrink-0" aria-hidden="true" />
        <span class="text-center text-xs leading-4">{section.label}</span>
      </a>
    {/each}
  </nav>
</div>
