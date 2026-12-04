<script lang="ts">
  import ChevronLeftIcon from "@lucide/svelte/icons/chevron-left";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";

  import { Button } from "#lib/components/ui/button/index.js";
  import { cn } from "#lib/utils.js";

  let {
    page = $bindable(1),
    pageSize = $bindable(20),
    total,
    pageSizes = [20, 50, 100],
    onPageChange,
    onPageSizeChange,
    class: className,
  }: {
    page?: number;
    pageSize?: number;
    total: number;
    pageSizes?: number[];
    onPageChange?: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
    class?: string;
  } = $props();

  const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
  const start = $derived(total === 0 ? 0 : (page - 1) * pageSize + 1);
  const end = $derived(Math.min(page * pageSize, total));

  const pages = $derived.by(() => {
    const max = 5;

    if (pageCount <= max) {
      return Array.from({ length: pageCount }, (_, index) => index + 1);
    }

    let first = Math.max(1, page - 2);
    const last = Math.min(pageCount, first + max - 1);
    first = Math.max(1, last - max + 1);

    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  });

  const showFirstEllipsis = $derived(!pages.includes(1));
  const showLastEllipsis = $derived(!pages.includes(pageCount));

  const go = (next: number) => {
    const value = Math.min(pageCount, Math.max(1, next));

    if (value === page) {
      return;
    }

    page = value;
    onPageChange?.(value);
  };

  const changeSize = (event: Event) => {
    const target = event.currentTarget;

    const value =
      target instanceof HTMLSelectElement ? Number(target.value) : pageSize;

    pageSize = value;
    page = 1;
    onPageSizeChange?.(value);
    onPageChange?.(1);
  };
</script>

<div
  class={cn(
    "flex flex-col gap-3 rounded-xl border border-border bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between",
    className
  )}
>
  <p class="text-[13px] text-muted-foreground">
    Showing {start}-{end} of {total}
  </p>

  <div class="flex flex-wrap items-center gap-1">
    <Button
      variant="ghost"
      size="sm"
      disabled={page <= 1}
      onclick={() => go(page - 1)}
    >
      <ChevronLeftIcon class="size-4" aria-hidden="true" />
      Previous
    </Button>

    {#if showFirstEllipsis}
      <Button variant="ghost" size="icon-sm" onclick={() => go(1)} aria-label="Page 1">
        1
      </Button>
      <span class="px-1 text-muted-foreground" aria-hidden="true">...</span>
    {/if}

    {#each pages as pageNumber (pageNumber)}
      <Button
        variant={pageNumber === page ? "outline" : "ghost"}
        size="icon-sm"
        class={pageNumber === page
          ? "border-primary/30 bg-primary-soft font-semibold text-primary-ink"
          : undefined}
        aria-current={pageNumber === page ? "page" : undefined}
        onclick={() => go(pageNumber)}
      >
        {pageNumber}
      </Button>
    {/each}

    {#if showLastEllipsis}
      <span class="px-1 text-muted-foreground" aria-hidden="true">...</span>
      <Button
        variant="ghost"
        size="icon-sm"
        onclick={() => go(pageCount)}
        aria-label={`Page ${pageCount}`}
      >
        {pageCount}
      </Button>
    {/if}

    <Button
      variant="ghost"
      size="sm"
      disabled={page >= pageCount}
      onclick={() => go(page + 1)}
    >
      Next
      <ChevronRightIcon class="size-4" aria-hidden="true" />
    </Button>
  </div>

  <label class="flex items-center gap-2 text-[13px] text-muted-foreground">
    Rows per page
    <select
      class="h-8 rounded-md border border-input bg-transparent px-2 text-[13px] text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      value={pageSize}
      onchange={changeSize}
    >
      {#each pageSizes as size (size)}
        <option value={size}>{size}</option>
      {/each}
    </select>
  </label>
</div>
