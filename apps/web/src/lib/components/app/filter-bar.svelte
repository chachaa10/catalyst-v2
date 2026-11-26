<script lang="ts">
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import XIcon from "@lucide/svelte/icons/x";
  import type { Snippet } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
  } from "#lib/components/ui/sheet/index.js";
  import { cn } from "#lib/utils.js";
  import type { FilterChip } from "./types.js";

  let {
    activeCount = 0,
    chips = [],
    onRemoveChip,
    onClear,
    children,
    mobileChildren,
    class: className,
  }: {
    activeCount?: number;
    chips?: FilterChip[];
    onRemoveChip?: (id: string) => void;
    onClear?: () => void;
    children?: Snippet;
    mobileChildren?: Snippet;
    class?: string;
  } = $props();

  let open = $state(false);
  const mobileFilters = $derived(mobileChildren ?? children);
</script>

<div
  class={cn(
    "flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between",
    className
  )}
>
  <div class="hidden flex-1 flex-wrap items-center gap-2 sm:flex">
    {@render children?.()}
  </div>

  <div class="flex items-center justify-between gap-2 sm:hidden">
    <Sheet bind:open>
      <SheetTrigger>
        {#snippet child({ props })}
          <Button {...props} variant="outline" size="sm">
            <SlidersHorizontalIcon class="size-4" aria-hidden="true" />
            Filters{activeCount > 0 ? ` (${activeCount})` : ""}
          </Button>
        {/snippet}
      </SheetTrigger>

      <SheetContent side="bottom" class="max-h-[85vh]">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Narrow the list. The count updates.</SheetDescription>
        </SheetHeader>

        <div class="grid gap-4 overflow-y-auto px-4 pb-2">
          {@render mobileFilters?.()}
        </div>

        <SheetFooter>
          <Button class="w-full" onclick={() => (open = false)}>
            Apply filters
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>

    {#if activeCount > 0 && onClear}
      <Button variant="ghost" size="sm" onclick={onClear}>Clear all</Button>
    {/if}
  </div>

  {#if chips.length > 0}
    <div class="flex flex-wrap items-center gap-1.5">
      {#each chips as chip (chip.id)}
        <span
          class="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-1 text-xs font-medium text-primary-ink ring-1 ring-primary/20 ring-inset"
        >
          {chip.label}
          {#if onRemoveChip}
            <button
              type="button"
              class="grid size-4 place-items-center rounded-full text-primary-ink/70 transition-colors hover:bg-primary/15 hover:text-primary-ink focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              aria-label={`Remove ${chip.label} filter`}
              onclick={() => onRemoveChip(chip.id)}
            >
              <XIcon class="size-3" aria-hidden="true" />
            </button>
          {/if}
        </span>
      {/each}
    </div>
  {/if}

  {#if activeCount > 0 && onClear}
    <div class="hidden sm:block">
      <Button variant="ghost" size="sm" onclick={onClear}>Clear all</Button>
    </div>
  {/if}
</div>
