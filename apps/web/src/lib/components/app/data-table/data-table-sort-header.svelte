<script lang="ts">
  import ArrowDownIcon from "@lucide/svelte/icons/arrow-down"
  import ArrowUpIcon from "@lucide/svelte/icons/arrow-up"
  import ArrowUpDownIcon from "@lucide/svelte/icons/arrow-up-down"

  let {
    label,
    direction,
    onToggle,
  }: {
    label: string
    direction: false | "asc" | "desc"
    onToggle: () => void
  } = $props()
</script>

<button
  type="button"
  class="inline-flex items-center gap-1 rounded-sm text-left font-semibold text-table-head-ink transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
  onclick={onToggle}
>
  {label}
  {#if direction === "asc"}
    <ArrowUpIcon class="size-3.5" aria-hidden="true" />
  {:else if direction === "desc"}
    <ArrowDownIcon class="size-3.5" aria-hidden="true" />
  {:else}
    <ArrowUpDownIcon class="size-3.5 opacity-40" aria-hidden="true" />
  {/if}
</button>
