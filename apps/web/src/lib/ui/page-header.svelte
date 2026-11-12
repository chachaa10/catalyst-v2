<script lang="ts">
  import type { Snippet } from "svelte"
  import type { Accent } from "./accent.ts"
  import IconTile from "./icon-tile.svelte"
  import type { IconName } from "./icons.ts"

  interface PageHeaderProps {
    title: string
    description?: string
    icon?: IconName
    accent?: Accent
    children?: Snippet
  }

  let {
    title,
    description,
    icon,
    accent = "blue",
    children,
  }: PageHeaderProps = $props()
</script>

<header class="flex flex-wrap items-end justify-between gap-4">
  <div class="flex min-w-0 items-start gap-3 sm:gap-4">
    {#if icon}
      <IconTile name={icon} {accent} size="lg" class="mt-0.5" />
    {/if}
    <div class="min-w-0">
      <h1
        class="text-3xl font-bold leading-[1.08] tracking-[-0.02em] text-lcc-ink sm:text-[40px]"
      >
        {title}
      </h1>
      {#if description}
        <p class="mt-2 max-w-[68ch] text-base leading-7 text-lcc-stone">
          {description}
        </p>
      {/if}
    </div>
  </div>
  {#if children}
    <div class="flex flex-wrap items-center gap-3">
      {@render children()}
    </div>
  {/if}
</header>
