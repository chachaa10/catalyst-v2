<script lang="ts">
  import IconTile from "./icon-tile.svelte"

  import type { SectionHeadingProps } from "./models.js"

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
      <h2 class="text-xl font-semibold tracking-[-0.01em] text-foreground">{title}</h2>

      {#if caption}
        <p class="mt-1 max-w-[70ch] text-sm leading-6 text-muted-foreground">{caption}</p>
      {/if}
    </div>
  </div>

  {#if children}
    <div class="flex shrink-0 items-center gap-2">
      {@render children()}
    </div>
  {/if}
</div>
