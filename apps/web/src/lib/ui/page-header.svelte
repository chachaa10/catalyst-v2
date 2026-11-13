<script lang="ts">
  import IconTile from "./icon-tile.svelte"

  import type { PageHeaderProps } from "./models.js"

  let {
    title,
    description,
    icon,
    accent = "blue",
    children,
  }: PageHeaderProps = $props()
</script>

<div class="flex flex-wrap items-start justify-between gap-4">
  <div class="flex min-w-0 items-start gap-3">
    {#if icon}
      <IconTile name={icon} {accent} size="md" />
    {/if}

    <div class="min-w-0">
      <h1 class="text-2xl font-semibold tracking-[-0.01em] text-foreground">{title}</h1>

      {#if description}
        <p class="mt-1 max-w-[70ch] text-[15px] leading-6 text-muted-foreground">
          {description}
        </p>
      {/if}
    </div>
  </div>

  {#if children}
    <div class="flex shrink-0 flex-wrap items-center gap-2">
      {@render children()}
    </div>
  {/if}
</div>
