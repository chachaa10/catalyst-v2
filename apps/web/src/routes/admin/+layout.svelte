<script lang="ts">
  import { goto } from "$app/navigation"
  import { page } from "$app/state"
  import Bell from "@lucide/svelte/icons/bell"
  import ChevronDown from "@lucide/svelte/icons/chevron-down"
  import LogOut from "@lucide/svelte/icons/log-out"
  import Menu from "@lucide/svelte/icons/menu"
  import Search from "@lucide/svelte/icons/search"
  import AdminBrand from "#lib/admin/components/brand.svelte"
  import { buildBreadcrumbs, groupForPath } from "#lib/admin/navigation.ts"
  import AccountUtilities from "#lib/navigation/account-utilities.svelte"
  import SectionBar from "#lib/navigation/section-bar.svelte"
  import WorkDestinations from "#lib/navigation/work-destinations.svelte"
  import { sectionOfPath } from "#lib/navigation/work-nav.ts"
  import { authClient } from "#lib/auth-client.ts"
  import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
  } from "#lib/components/ui/breadcrumb/index.js"
  import { Avatar, AvatarFallback } from "#lib/components/ui/avatar/index.js"
  import { Badge } from "#lib/components/ui/badge/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
  } from "#lib/components/ui/dropdown-menu/index.js"
  import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
  } from "#lib/components/ui/sheet/index.js"
  import type { LayoutProps } from "./$types"

  let { data, children }: LayoutProps = $props()

  let sheetOpen = $state(false)

  const crumbs = $derived(buildBreadcrumbs(page.url.pathname))
  const group = $derived(groupForPath(page.url.pathname))
  const section = $derived(sectionOfPath("admin", page.url.pathname))
  const displayName = $derived(
    data.user.name || data.user.email.split("@")[0] || "Admin"
  )
  const initial = $derived(displayName.slice(0, 1).toUpperCase())

  const signOut = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => goto("/login"),
      },
    })
  }
</script>

<svelte:head>
  <title>Admin · Catalyst</title>
</svelte:head>

<a
  href="#admin-content"
  class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground"
>
  Skip to content
</a>

<div class="flex h-svh overflow-hidden bg-background text-foreground">
  <aside
    class="hidden h-full w-64 shrink-0 flex-col border-r border-border bg-card md:flex"
    aria-label="Admin sidebar"
  >
    <div class="flex h-16 shrink-0 items-center border-b border-border px-5">
      <AdminBrand />
    </div>
    <WorkDestinations pathname={page.url.pathname} role="admin" />
    <AccountUtilities role="admin" onSignOut={signOut} />
  </aside>

  <div class="flex min-w-0 flex-1 flex-col">
    <header class="sticky top-0 z-30 border-b border-border bg-card" data-group={group}>
      <div class="flex h-16 items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Sheet bind:open={sheetOpen}>
          <SheetTrigger class="md:hidden">
            {#snippet child({ props })}
              <Button {...props} variant="ghost" size="icon" aria-label="Open navigation">
                <Menu class="size-5" />
              </Button>
            {/snippet}
          </SheetTrigger>
          <SheetContent side="left" class="w-72 p-0">
            <SheetHeader class="h-16 border-b border-border px-5">
              <SheetTitle class="sr-only">Admin navigation</SheetTitle>
              <SheetDescription class="sr-only">
                The six admin groups.
              </SheetDescription>
              <AdminBrand onNavigate={() => (sheetOpen = false)} />
            </SheetHeader>
            <WorkDestinations
              pathname={page.url.pathname}
              role="admin"
              onNavigate={() => (sheetOpen = false)}
            />
            <AccountUtilities role="admin" onSignOut={signOut} />
          </SheetContent>
        </Sheet>

        <Breadcrumb class="min-w-0 flex-1">
          <BreadcrumbList>
            {#each crumbs as crumb, index (crumb.label + index)}
              {#if index > 0}
                <BreadcrumbSeparator class="hidden sm:block" />
              {/if}
              <BreadcrumbItem class={index === 0 ? "hidden sm:flex" : ""}>
                {#if index === crumbs.length - 1}
                  <BreadcrumbPage class="truncate">{crumb.label}</BreadcrumbPage>
                {:else if crumb.href}
                  <BreadcrumbLink href={crumb.href} class="truncate">
                    {crumb.label}
                  </BreadcrumbLink>
                {:else}
                  <span class="truncate font-medium text-group">{crumb.label}</span>
                {/if}
              </BreadcrumbItem>
            {/each}
          </BreadcrumbList>
        </Breadcrumb>

        <div class="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Search the admin records"
            onclick={() => goto("/admin/students")}
          >
            <Search class="size-4" />
          </Button>

          <Button variant="ghost" size="icon" class="relative" aria-label="Notices" onclick={() => goto("/admin")}>
            <Bell class="size-4" />
            {#if data.failedNotices > 0}
              <Badge
                variant="destructive"
                class="absolute -top-0.5 -right-0.5 min-w-4 rounded-full px-1 text-[10px]"
              >
                {data.failedNotices}
              </Badge>
            {/if}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger>
              {#snippet child({ props })}
                <Button {...props} variant="ghost" class="gap-2 pl-1" aria-label="Account menu">
                  <Avatar class="size-8">
                    <AvatarFallback class="text-xs font-semibold">
                      {initial}
                    </AvatarFallback>
                  </Avatar>
                  <span class="hidden text-left sm:block">
                    <span class="block max-w-[140px] truncate text-[13px] font-semibold">
                      {displayName}
                    </span>
                    <span class="block text-[11px] text-muted-foreground capitalize">
                      {data.actor.role}
                    </span>
                  </span>
                  <ChevronDown class="hidden size-4 text-muted-foreground sm:block" />
                </Button>
              {/snippet}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-56">
              <DropdownMenuLabel>
                <span class="block truncate text-sm font-semibold">{displayName}</span>
                <span class="block truncate text-xs font-normal text-muted-foreground">
                  {data.user.email}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onclick={() => goto("/admin/settings/profile")}>
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem onclick={() => goto("/admin/settings/security")}>
                  Security
                </DropdownMenuItem>
                <DropdownMenuItem onclick={() => goto("/terms-and-conditions")}>
                  Terms and Conditions
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem class="gap-2" onclick={signOut}>
                <LogOut class="size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>

    <main
      id="admin-content"
      tabindex="-1"
      class="admin-band min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8"
      data-group={group}
    >
      <div class="mx-auto w-full max-w-[1200px]">
        <SectionBar pathname={page.url.pathname} {section} />
        {@render children()}
      </div>
    </main>
  </div>
</div>
