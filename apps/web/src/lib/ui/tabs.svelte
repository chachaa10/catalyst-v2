<script lang="ts">
  import type { Snippet } from "svelte"
  import { accentText } from "./accent.ts"
  import type { Accent } from "./accent.ts"
  import Icon from "./icon.svelte"
  import type { IconName } from "./icons.ts"

  interface Tab {
    id: string
    label: string
    panel: Snippet
    accent?: Accent
    count?: number
    icon?: IconName
  }

  interface TabsProps {
    label: string
    name?: string
    tabs: Tab[]
  }

  let { label, name = "record", tabs }: TabsProps = $props()
  let active = $state("")
  const selected = $derived(active || (tabs[0]?.id ?? ""))

  const focusTab = (id: string) => {
    document.querySelector<HTMLElement>(`#${name}-tab-${id}`)?.focus()
  }

  const onKeydown = (event: KeyboardEvent, index: number) => {
    const last = tabs.length - 1
    let next = index

    if (event.key === "ArrowRight") {
      next = index === last ? 0 : index + 1
    } else if (event.key === "ArrowLeft") {
      next = index === 0 ? last : index - 1
    } else if (event.key === "Home") {
      next = 0
    } else if (event.key === "End") {
      next = last
    } else {
      return
    }

    event.preventDefault()
    const target = tabs[next]
    if (!target) {
      return
    }
    active = target.id
    focusTab(target.id)
  }
</script>

<div class="space-y-6">
  <div>
    <div
      role="tablist"
      aria-label={label}
      class="grid grid-cols-2 gap-1 sm:flex sm:gap-1 sm:border-b sm:border-lcc-line"
    >
      {#each tabs as tab, index (tab.id)}
        <button
          id={`${name}-tab-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={selected === tab.id}
          aria-controls={`${name}-panel-${tab.id}`}
          tabindex={selected === tab.id ? 0 : -1}
          onclick={() => (active = tab.id)}
          onkeydown={(event) => onKeydown(event, index)}
          class="flex min-h-11 items-center justify-start gap-2 rounded-lg border px-3 text-left text-[13px] font-semibold transition-colors duration-[160ms] ease-lcc focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-lcc-cobalt sm:-mb-px sm:justify-center sm:rounded-none sm:border-x-0 sm:border-t-0 sm:border-b-2 sm:px-3.5 sm:text-sm {selected ===
          tab.id
            ? 'border-lcc-blue-soft bg-lcc-blue-soft text-lcc-cobalt-deep sm:border-b-lcc-cobalt sm:bg-transparent'
            : 'border-transparent bg-lcc-paper text-lcc-stone hover:text-lcc-ink sm:bg-transparent'}"
        >
          {#if tab.icon}
            <Icon
              name={tab.icon}
              class="size-4 {selected === tab.id
                ? 'text-lcc-cobalt'
                : accentText[tab.accent ?? 'stone']}"
            />
          {/if}
          {tab.label}
          {#if tab.count !== undefined}
            <span
              class="rounded-full px-1.5 py-0.5 text-[10px] font-bold {selected ===
              tab.id
                ? 'bg-lcc-paper text-lcc-cobalt-deep'
                : 'bg-lcc-chalk text-lcc-stone'}"
            >
              {tab.count}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  </div>

  {#each tabs as tab (tab.id)}
    <div
      id={`${name}-panel-${tab.id}`}
      role="tabpanel"
      aria-labelledby={`${name}-tab-${tab.id}`}
      hidden={selected !== tab.id}
    >
      {@render tab.panel()}
    </div>
  {/each}
</div>
