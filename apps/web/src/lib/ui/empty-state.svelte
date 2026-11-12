<script lang="ts">
  import type { Snippet } from "svelte"
  import type { Accent } from "./accent.ts"
  import IconTile from "./icon-tile.svelte"
  import type { IconName } from "./icons.ts"

  interface EmptyStateProps {
    description?: string
    title: string
    icon?: IconName
    accent?: Accent
    children?: Snippet
  }

  let {
    description,
    title,
    icon = "inbox",
    accent = "stone",
    children,
  }: EmptyStateProps = $props()
</script>

<div class="flex flex-col items-center gap-3 px-6 py-14 text-center">
  <IconTile name={icon} {accent} size="lg" />
  <h3 class="text-base font-semibold text-lcc-ink">{title}</h3>
  {#if description}
    <p class="max-w-[46ch] text-sm leading-6 text-lcc-stone">{description}</p>
  {/if}
  {#if children}
    <div class="mt-2 flex flex-wrap items-center justify-center gap-3">
      {@render children()}
    </div>
  {/if}
</div>
