<script lang="ts">
  import { goto } from "$app/navigation"
  import { page } from "$app/state"
  import AdminBrand from "#lib/admin/components/brand.svelte"
  import AdminNav from "#lib/admin/components/nav.svelte"
  import { buildBreadcrumbs } from "#lib/admin/navigation.ts"
  import { authClient } from "#lib/auth-client.ts"
  import Button from "#lib/ui/button.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import type { LayoutProps } from "./$types"

  let { data, children }: LayoutProps = $props()

  let drawerOpen = $state(false)
  let dialog = $state<HTMLDivElement>()
  let menuButton = $state<HTMLButtonElement>()
  let closeButton = $state<HTMLButtonElement>()

  const crumbs = $derived(buildBreadcrumbs(page.url.pathname))
  const displayName = $derived(
    data.user.name || data.user.email.split("@")[0] || "Admin"
  )
  const initial = $derived(displayName.slice(0, 1).toUpperCase())

  const openDrawer = () => {
    drawerOpen = true
  }

  const closeDrawer = () => {
    if (!drawerOpen) {
      return
    }

    drawerOpen = false
    menuButton?.focus()
  }

  const trapFocus = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !dialog) {
      return
    }

    const focusable = dialog.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]):not([tabindex="-1"])'
    )
    const first = focusable.item(0)
    const last = focusable.item(focusable.length - 1)

    if (!(first && last)) {
      return
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
      return
    }

    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  $effect(() => {
    if (drawerOpen) {
      closeButton?.focus()
    }
  })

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

<svelte:window
  onkeydown={(event) => {
    if (event.key === "Escape") {
      closeDrawer()
    }
  }}
/>

<a
  href="#admin-content"
  class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-lcc-line focus:bg-lcc-paper focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-lcc-cobalt-deep focus:shadow-lcc-panel"
>
  Skip to content
</a>

<div class="flex h-svh overflow-hidden bg-lcc-chalk text-lcc-ink">
  <div class="flex h-full w-full">
    <aside
      class="hidden h-full w-64 shrink-0 flex-col border-r border-lcc-line bg-lcc-paper md:flex"
      aria-label="Admin sidebar"
    >
      <div class="flex h-16 shrink-0 items-center border-b border-lcc-line px-5">
        <AdminBrand />
      </div>
      <AdminNav pathname={page.url.pathname} />
    </aside>

    {#if drawerOpen}
      <div
        class="fixed inset-0 z-40 md:hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Admin navigation"
        tabindex="-1"
        bind:this={dialog}
        onkeydown={trapFocus}
      >
        <button
          type="button"
          class="absolute inset-0 bg-lcc-ink/50"
          aria-label="Close navigation"
          tabindex="-1"
          onclick={closeDrawer}
        ></button>
        <aside
          class="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-lcc-line bg-lcc-paper shadow-lcc-panel"
        >
          <div
            class="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-lcc-line px-4"
          >
            <AdminBrand onNavigate={closeDrawer} />
            <button
              type="button"
              bind:this={closeButton}
              onclick={closeDrawer}
              class="flex size-11 shrink-0 items-center justify-center rounded-lg text-lcc-stone transition-colors duration-[160ms] hover:bg-lcc-chalk hover:text-lcc-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt"
              aria-label="Close navigation"
            >
              <Icon name="x" class="size-5" />
            </button>
          </div>
          <AdminNav pathname={page.url.pathname} onNavigate={closeDrawer} />
        </aside>
      </div>
    {/if}

    <div class="flex min-w-0 flex-1 flex-col">
      <header class="sticky top-0 z-30 border-b border-lcc-line bg-lcc-paper">
        <div class="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            bind:this={menuButton}
            onclick={openDrawer}
            class="flex size-11 shrink-0 items-center justify-center rounded-lg text-lcc-ink transition-colors duration-[160ms] hover:bg-lcc-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt md:hidden"
            aria-label="Open navigation"
          >
            <Icon name="menu" class="size-5" />
          </button>

          <nav aria-label="Breadcrumb" class="min-w-0 flex-1 sm:hidden">
            <p class="truncate text-[13px] font-semibold text-lcc-ink">
              {crumbs[crumbs.length - 1]?.label}
            </p>
          </nav>
          <nav aria-label="Breadcrumb" class="hidden min-w-0 flex-1 sm:block">
            <ol class="flex min-w-0 items-center gap-2">
              {#each crumbs as crumb, index}
                {#if index > 0}
                  <li aria-hidden="true" class="shrink-0">
                    <Icon name="chevron-right" class="size-3.5 text-lcc-line" />
                  </li>
                {/if}
                <li class="min-w-0 truncate text-[13px] sm:text-sm">
                  {#if index === crumbs.length - 1}
                    <span aria-current="page" class="font-semibold text-lcc-ink">
                      {crumb.label}
                    </span>
                  {:else if crumb.href}
                    <a
                      href={crumb.href}
                      class="text-lcc-stone transition-colors duration-[160ms] hover:text-lcc-cobalt-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt"
                    >
                      {crumb.label}
                    </a>
                  {:else}
                    <span class="text-lcc-stone">{crumb.label}</span>
                  {/if}
                </li>
              {/each}
            </ol>
          </nav>

          <div class="flex shrink-0 items-center gap-3">
            <div
              class="grid size-9 place-items-center rounded-full bg-lcc-cobalt text-xs font-bold text-white ring-2 ring-lcc-blue-soft"
              aria-hidden="true"
            >
              {initial}
            </div>
            <div class="hidden text-left sm:block">
              <p
                class="max-w-[180px] truncate text-[13px] font-semibold text-lcc-ink"
              >
                {displayName}
              </p>
              <p class="text-[11px] capitalize text-lcc-stone">
                {data.actor.role}
              </p>
            </div>
            <span class="sr-only sm:hidden">
              {displayName}, {data.actor.role}
            </span>
            <span
              class="hidden h-6 w-px bg-lcc-line sm:block"
              aria-hidden="true"
            ></span>
            <Button variant="secondary" size="sm" onclick={signOut}>
              <Icon name="logout" class="size-4" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main
        id="admin-content"
        tabindex="-1"
        class="min-h-0 flex-1 overflow-y-auto px-4 py-8 [scrollbar-color:var(--color-lcc-line)_transparent] [scrollbar-width:thin] sm:px-6 lg:px-10"
      >
        <div class="w-full">
          {@render children()}
        </div>
      </main>
    </div>
  </div>
</div>
