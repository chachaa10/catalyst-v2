<script lang="ts">
  import IconTile from "./icon-tile.svelte"

  import type { EmptyStateProps } from "./models.js"

  let {
    description,
    title,
    icon,
    accent = "blue",
    children,
  }: EmptyStateProps = $props()
</script>

<div class="flex flex-col items-center px-6 py-12 text-center">
  {#if icon}
    <IconTile name={icon} {accent} size="lg" />
  {/if}

  <h2 class="mt-4 text-lg font-semibold text-foreground">{title}</h2>

  {#if description}
    <p class="mt-1 max-w-[60ch] text-sm leading-6 text-muted-foreground">{description}</p>
  {/if}

  {#if children}
    <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
      {@render children()}
    </div>
  {/if}
</div>
