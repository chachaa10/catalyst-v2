<script lang="ts">
  import { iconPaths } from "./icons.ts"
  import type { IconName } from "./icons.ts"

  let {
    name,
    class: className = "",
    strokeWidth = 1.8,
    label,
  }: {
    name: IconName
    class?: string
    strokeWidth?: number
    label?: string
  } = $props()

  const paths = $derived(iconPaths[name])
</script>

<svg
  class={className}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden={label ? undefined : true}
  role={label ? "img" : undefined}
  aria-label={label}
>
  {#if label}
    <title>{label}</title>
  {/if}
  {#each paths as path}
    <path d={path} />
  {/each}
</svg>
