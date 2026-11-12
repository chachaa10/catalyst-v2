<script lang="ts">
  import type { Snippet } from "svelte"
  import type { Accent } from "./accent.ts"
  import IconTile from "./icon-tile.svelte"
  import type { IconName } from "./icons.ts"

  interface SectionHeadingProps {
    title: string
    caption?: string
    icon?: IconName
    accent?: Accent
    children?: Snippet
  }

  let {
    title,
    caption,
    icon,
    accent = "blue",
    children,
  }: SectionHeadingProps = $props()
</script>

<div class="flex flex-wrap items-end justify-between gap-3">
  <div class="flex min-w-0 items-center gap-3">
    {#if icon}
      <IconTile name={icon} {accent} size="sm" />
    {/if}
    <div class="min-w-0">
      <h2 class="text-xl font-semibold tracking-[-0.01em] text-lcc-ink">
        {title}
      </h2>
      {#if caption}
        <p class="mt-1 max-w-[70ch] text-sm leading-6 text-lcc-stone">
          {caption}
        </p>
      {/if}
    </div>
  </div>
  {#if children}
    <div class="flex shrink-0 items-center gap-2">
      {@render children()}
    </div>
  {/if}
</div>
