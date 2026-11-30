<script lang="ts">
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import FunnelIcon from "@lucide/svelte/icons/funnel";
  import XIcon from "@lucide/svelte/icons/x";
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import { cn } from "#lib/utils.js";
  import type { FilterChip } from "./types.js";

  let {
    activeCount = 0,
    chips = [],
    onRemoveChip,
    onClear,
    children,
    class: className,
  }: {
    activeCount?: number;
    chips?: FilterChip[];
    onRemoveChip?: (id: string) => void;
    onClear?: () => void;
    children?: Snippet;
    class?: string;
  } = $props();

  let details = $state<HTMLDetailsElement>();

  // The desk keeps the filters open. The phone opens them on request.
  onMount(() => {
    const desk = window.matchMedia("(min-width: 640px)");
    const sync = () => {
      if (details) {
        details.open = desk.matches;
      }
    };
    sync();
    desk.addEventListener("change", sync);
    return () => desk.removeEventListener("change", sync);
  });
</script>

<div
  class={cn(
    "grid gap-3 rounded-xl border border-border bg-card p-3",
    className
  )}
>
  <details bind:this={details} class="group min-w-0" open>
    <summary
      class="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-1 text-sm font-semibold text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:hidden"
    >
      <FunnelIcon class="size-4" aria-hidden="true" />
      Filters{activeCount > 0 ? ` (${activeCount})` : ""}
      <ChevronDownIcon
        class="ms-auto size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        aria-hidden="true"
      />
    </summary>

    <div
      class="mt-3 grid min-w-0 gap-3 sm:mt-0 sm:flex sm:flex-wrap sm:items-end"
    >
      {@render children?.()}
    </div>
  </details>

  {#if chips.length > 0}
    <div class="flex flex-wrap items-center gap-1.5">
      {#each chips as chip (chip.id)}
        <span
          class="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-1 text-[13px] font-medium text-primary-ink ring-1 ring-primary/20 ring-inset"
        >
          {chip.label}
          {#if onRemoveChip}
            <button
              type="button"
              class="grid size-6 place-items-center rounded-full text-primary-ink/70 transition-colors hover:bg-primary/15 hover:text-primary-ink focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              aria-label={`Remove ${chip.label} filter`}
              title={`Remove ${chip.label} filter`}
              onclick={() => onRemoveChip(chip.id)}
            >
              <XIcon class="size-4" aria-hidden="true" />
            </button>
          {/if}
        </span>
      {/each}
    </div>
  {/if}

  {#if activeCount > 0 && onClear}
    <div>
      <Button variant="ghost" size="sm" onclick={onClear}>Clear all</Button>
    </div>
  {/if}
</div>
