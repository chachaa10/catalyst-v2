<script lang="ts">
  import { afterNavigate, goto } from "$app/navigation";
  import { navigating, page } from "$app/state";
  import Bell from "@lucide/svelte/icons/bell";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import LogOut from "@lucide/svelte/icons/log-out";
  import Menu from "@lucide/svelte/icons/menu";
  import Monitor from "@lucide/svelte/icons/monitor";
  import Moon from "@lucide/svelte/icons/moon";
  import Sun from "@lucide/svelte/icons/sun";
  import WifiOff from "@lucide/svelte/icons/wifi-off";
  import { mode, resetMode, toggleMode, userPrefersMode } from "mode-watcher";
  import { onMount, setContext } from "svelte";

  import AdminBrand from "#lib/admin/components/brand.svelte";
  import WorkspaceNav from "#lib/admin/components/workspace-nav.svelte";
  import { buildBreadcrumbs, groupForPath } from "#lib/admin/navigation.ts";
  import { adminPageIcon } from "#lib/admin/page-icons.ts";
  import { authClient } from "#lib/auth-client.ts";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
  } from "#lib/components/ui/dropdown-menu/index.js";
  import { sectionOfPath } from "#lib/navigation/work-nav.ts";

  import "./workspace.css";
  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();

  let mobileNav = $state<HTMLDetailsElement>();
  let offline = $state(false);
  let signOutFailed = $state(false);
  let signingOut = $state(false);

  const pathname = $derived(page.url.pathname);
  const crumbs = $derived(buildBreadcrumbs(pathname));
  const group = $derived(groupForPath(pathname));
  const section = $derived(sectionOfPath("admin", pathname));
  const displayName = $derived(data.user.name || data.user.email.split("@")[0] || "Admin");
  const initial = $derived([...displayName][0]?.toLocaleUpperCase() ?? "A");

  setContext("admin-page-icon", {
    get current() {
      return adminPageIcon(pathname);
    },
  });

  const checkConnection = () => {
    offline = !navigator.onLine;
  };
  onMount(checkConnection);

  afterNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") {
      return;
    }

    if (mobileNav) {
      mobileNav.open = false;
    }
  });

  const signOut = async () => {
    if (signingOut) {
      return;
    }
    signingOut = true;
    signOutFailed = false;
    await authClient.signOut()
      .then((result) => {
      if (result.error) {
        signOutFailed = true;
        return;
      }
      return goto("/login");
      })
      .catch(() => {
      signOutFailed = true;
      })
      .finally(() => {
      signingOut = false;
    });
  };
</script>

<svelte:head>
  <title>{pathname === "/admin" ? "Admin workspace" : crumbs.at(-1)?.label ?? "Admin"} · Catalyst</title>
</svelte:head>

<svelte:window
  ononline={checkConnection}
  onoffline={checkConnection}
></svelte:window>

<div class="admin-workspace bg-background text-foreground" data-group={group}>
  {#if navigating.to}
    <div class="admin-progress" aria-hidden="true"></div>
  {/if}

  <a href="#admin-content" class="admin-skip sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground">Skip to content</a>

  <aside
    class="admin-rail hidden min-w-0 border-e border-border bg-card lg:block"
    aria-label="Admin sidebar"
  >
    <div class="p-4"><AdminBrand /></div>
    <WorkspaceNav pathname={pathname} section={section} />
  </aside>

  <div class="admin-column min-w-0">
    <header class="admin-header border-b border-border bg-card">
      <div class="admin-masthead mx-auto flex min-h-16 max-w-[75rem] flex-wrap items-center gap-x-4 gap-y-1 py-2">
        <div class="min-w-0 flex-1 lg:hidden">
          <AdminBrand compact />
        </div>

        <nav aria-label="Breadcrumb" class="order-last w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
          <ol class="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            {#each crumbs as crumb, index (index)}
              <li class="flex min-w-0 items-center gap-1.5">
                {#if index > 0}
                  <ChevronRight class="size-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
                {/if}
                {#if index === crumbs.length - 1}
                  <span aria-current="page" class="font-semibold wrap-anywhere text-foreground">{crumb.label}</span>
                {:else if crumb.href}
                  <a href={crumb.href} class="inline-flex min-h-11 items-center rounded-md underline decoration-transparent underline-offset-4 hover:decoration-current">{crumb.label}</a>
                {:else}
                  <span>{crumb.label}</span>
                {/if}
              </li>
            {/each}
          </ol>
        </nav>

        <div class="ms-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <Button href="/admin?notice=failed#failed-notices" variant="ghost" size="lg" title="Failed notices" aria-label="Failed notices" class="px-2.5 sm:px-3">
            <Bell class="size-5" aria-hidden="true" />
            <span class="hidden sm:inline">Notices</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger>
              {#snippet child({ props })}
                <Button {...props} variant="ghost" size="lg" aria-label="Account menu" title="Account menu" class="px-2">
                  <span class="grid size-8 shrink-0 place-items-center rounded-full bg-muted font-semibold text-foreground" aria-hidden="true">{initial}</span>
                  <span class="hidden max-w-40 truncate md:block">{displayName}</span>
                  <ChevronDown class="hidden size-4 sm:block" aria-hidden="true" />
                </Button>
              {/snippet}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-64 max-w-[calc(100vw-2rem)] motion-reduce:animate-none">
              <DropdownMenuLabel>
                <span class="block font-semibold wrap-anywhere">{displayName}</span>
                <span class="block font-normal wrap-anywhere text-muted-foreground">{data.user.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem class="min-h-11 gap-2" onSelect={toggleMode}>
                {#if mode.current === "dark"}
                  <Sun class="size-4" aria-hidden="true" />
                  Use light mode
                {:else}
                  <Moon class="size-4" aria-hidden="true" />
                  Use dark mode
                {/if}
              </DropdownMenuItem>
              {#if userPrefersMode.current !== "system"}
                <DropdownMenuItem class="min-h-11 gap-2" onSelect={resetMode}>
                  <Monitor class="size-4" aria-hidden="true" />
                  Use system setting
                </DropdownMenuItem>
              {/if}
              <DropdownMenuSeparator />
              {#each [
                { href: "/admin/settings/profile", label: "Profile" },
                { href: "/admin/settings/security", label: "Security" },
                { href: "/privacy", label: "Privacy statement" },
                { href: "/terms-and-conditions", label: "Terms and conditions" },
              ] as item (item.href)}
                <DropdownMenuItem>
                  {#snippet child({ props })}
                    <a {...props} href={item.href} class="flex min-h-11 w-full items-center">{item.label}</a>
                  {/snippet}
                </DropdownMenuItem>
              {/each}
              <DropdownMenuSeparator />
              <DropdownMenuItem class="min-h-11 gap-2" onclick={signOut} disabled={signingOut}>
                <LogOut class="size-4" aria-hidden="true" />
                {signingOut ? "Signing out…" : "Sign out"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <details bind:this={mobileNav} class="admin-mobile-nav border-t border-border lg:hidden">
        <summary class="admin-masthead flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          <Menu class="size-5 shrink-0" aria-hidden="true" />
          Admin navigation
          <ChevronDown class="admin-chevron ms-auto size-4 shrink-0" aria-hidden="true" />
        </summary>
        <WorkspaceNav pathname={pathname} section={section} />
      </details>
    </header>

    <main id="admin-content" tabindex="-1" class="admin-main mx-auto w-full min-w-0 max-w-[75rem]">
      <div class="sr-only" role="status">{navigating.to ? "Loading page…" : ""}</div>
      {#if offline}
        <p role="status" class="mb-6 flex items-start gap-2 rounded-md bg-warning-soft p-4 text-warning-ink">
          <WifiOff class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span><strong>You are offline.</strong> Keep this page open and wait until you reconnect before submitting changes.</span>
        </p>
      {/if}
      {#if signOutFailed}
        <p role="alert" class="mb-6 rounded-md bg-danger-soft p-4 text-danger-ink">
          You are still signed in. Check your connection and try signing out again from the account menu.
        </p>
      {/if}
      {@render children()}
    </main>
  </div>
</div>
