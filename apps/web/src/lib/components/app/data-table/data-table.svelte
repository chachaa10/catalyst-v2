<script lang="ts" generics="T">
  import ArrowDownIcon from "@lucide/svelte/icons/arrow-down";
  import ArrowUpIcon from "@lucide/svelte/icons/arrow-up";
  import ArrowUpDownIcon from "@lucide/svelte/icons/arrow-up-down";
  import type { Snippet } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Skeleton } from "#lib/components/ui/skeleton/index.js";
  import {
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "#lib/components/ui/table/index.js";
  import { cn } from "#lib/utils.js";
  import type { DataTableColumn, DataTableSort } from "./types.js";

  let {
    rows,
    columns,
    getRowId,
    selectedIds = $bindable<string[]>([]),
    selectable = false,
    loading = false,
    sort,
    caption,
    empty,
    mobileCard,
    bulkActions,
    onSort,
    onRowClick,
    frame = true,
    class: className,
  }: {
    rows: T[];
    columns: DataTableColumn<T>[];
    getRowId: (row: T) => string;
    selectedIds?: string[];
    selectable?: boolean;
    loading?: boolean;
    sort?: DataTableSort;
    caption?: string;
    empty?: Snippet;
    mobileCard?: Snippet<[T]>;
    bulkActions?: Snippet<[string[]]>;
    onSort?: (key: string) => void;
    onRowClick?: (row: T) => void;
    /** Draw the bordered card around the desktop table. Off inside a Card. */
    frame?: boolean;
    class?: string;
  } = $props();

  const ids = $derived(rows.map(getRowId));
  const allSelected = $derived(ids.length > 0 && ids.every((id) => selectedIds.includes(id)));
  const someSelected = $derived(selectedIds.length > 0 && !allSelected);

  const isSelected = (row: T) => selectedIds.includes(getRowId(row));

  const toggleRow = (row: T, checked: boolean | "indeterminate") => {
    const id = getRowId(row);
    selectedIds =
      checked === true
        ? [...selectedIds.filter((value) => value !== id), id]
        : selectedIds.filter((value) => value !== id);
  };

  const toggleAll = (checked: boolean | "indeterminate") => {
    selectedIds = checked === true ? [...ids] : [];
  };

  const sortDirection = (key: string): "asc" | "desc" | "none" =>
    sort?.key === key ? sort.direction : "none";

  const openRow = (row: T, event: MouseEvent | KeyboardEvent) => {
    if (!onRowClick) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea, [data-row-action]")) {
      return;
    }
    onRowClick(row);
  };

  const alignClass = (column: DataTableColumn<T>) =>
    column.align === "right" ? "text-right" : undefined;
</script>

<div class={cn("grid gap-3", className)}>
  {#if selectable && selectedIds.length > 0}
    <div
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary-soft px-3 py-2"
      role="status"
    >
      <p class="text-sm font-semibold text-primary-ink">
        {selectedIds.length} selected
      </p>
      <div class="flex flex-wrap items-center gap-2">
        {@render bulkActions?.(selectedIds)}
        <Button variant="ghost" size="sm" onclick={() => (selectedIds = [])}>
          Clear
        </Button>
      </div>
    </div>
  {/if}

  <div
    class={cn(
      "hidden md:block",
      frame &&
        rows.length > 0 &&
        "overflow-hidden rounded-xl border border-border bg-card"
    )}
  >
    <Table>
      {#if caption}
        <TableCaption>{caption}</TableCaption>
      {/if}
      <TableHeader>
        <TableRow>
          {#if selectable}
            <TableHead class="w-10">
              <Checkbox
                checked={allSelected}
                indeterminate={someSelected}
                onCheckedChange={toggleAll}
                aria-label="Select all rows"
              />
            </TableHead>
          {/if}

          {#each columns as column (column.key)}
            <TableHead
              class={cn(alignClass(column), column.headerClass)}
              aria-sort={sortDirection(column.key) === "none"
                ? undefined
                : sortDirection(column.key) === "asc"
                  ? "ascending"
                  : "descending"}
            >
              {#if column.sortable && onSort}
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-sm text-left font-semibold text-table-head-ink transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  onclick={() => onSort(column.key)}
                >
                  {column.header}
                  {#if sortDirection(column.key) === "asc"}
                    <ArrowUpIcon class="size-3.5" aria-hidden="true" />
                  {:else if sortDirection(column.key) === "desc"}
                    <ArrowDownIcon class="size-3.5" aria-hidden="true" />
                  {:else}
                    <ArrowUpDownIcon class="size-3.5 opacity-40" aria-hidden="true" />
                  {/if}
                </button>
              {:else}
                {column.header}
              {/if}
            </TableHead>
          {/each}
        </TableRow>
      </TableHeader>

      <TableBody>
        {#if loading}
          {#each Array.from({ length: 5 }, (_, index) => index) as index (index)}
            <TableRow>
              {#if selectable}
                <TableCell><Skeleton class="size-4" /></TableCell>
              {/if}
              {#each columns as column (column.key)}
                <TableCell><Skeleton class="h-4 w-full" /></TableCell>
              {/each}
            </TableRow>
          {/each}
        {:else if rows.length === 0}
          <TableRow>
            <TableCell colspan={columns.length + (selectable ? 1 : 0)}>
              {#if empty}
                {@render empty()}
              {:else}
                <p class="py-8 text-center text-sm text-muted-foreground">No records.</p>
              {/if}
            </TableCell>
          </TableRow>
        {:else}
          {#each rows as row, index (getRowId(row) || index)}
            <TableRow
              class={cn(
                onRowClick && "cursor-pointer",
                isSelected(row) && "bg-primary-soft hover:bg-primary-soft"
              )}
              onclick={(event) => openRow(row, event)}
              onkeydown={(event) => {
                if (event.key === "Enter" && event.target === event.currentTarget) {
                  onRowClick?.(row);
                }
              }}
              role={onRowClick ? "button" : undefined}
              tabindex={onRowClick ? 0 : undefined}
            >
              {#if selectable}
                <TableCell data-row-action>
                  <Checkbox
                    checked={isSelected(row)}
                    onCheckedChange={(checked) => toggleRow(row, checked)}
                    aria-label={`Select row ${getRowId(row)}`}
                  />
                </TableCell>
              {/if}

              {#each columns as column (column.key)}
                <TableCell class={cn(alignClass(column), column.class)}>
                  {#if column.cell}
                    {@render column.cell(row)}
                  {/if}
                </TableCell>
              {/each}
            </TableRow>
          {/each}
        {/if}
      </TableBody>
    </Table>
  </div>

  <div class="grid gap-2 md:hidden">
    {#if loading}
      {#each Array.from({ length: 3 }, (_, index) => index) as index (index)}
        <Skeleton class="h-24 w-full rounded-xl" />
      {/each}
    {:else if rows.length === 0}
      {#if empty}
        {@render empty()}
      {:else}
        <p class="py-8 text-center text-sm text-muted-foreground">No records.</p>
      {/if}
    {:else}
      {#each rows as row, index (getRowId(row) || index)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class={cn(
            "rounded-xl border border-border bg-card p-3",
            isSelected(row) && "border-primary/40 bg-primary-soft"
          )}
          role={onRowClick ? "button" : undefined}
          tabindex={onRowClick ? 0 : undefined}
          onclick={(event) => openRow(row, event)}
          onkeydown={(event) => {
            if (event.key === "Enter" && event.target === event.currentTarget) {
              onRowClick?.(row);
            }
          }}
        >
          {#if mobileCard}
            {@render mobileCard(row)}
          {:else}
            <div class="grid gap-1.5">
              {#each columns as column, columnIndex (column.key)}
                {#if columnIndex === 0}
                  <div class="text-sm font-semibold text-foreground">
                    {#if column.cell}
                      {@render column.cell(row)}
                    {/if}
                  </div>
                {:else}
                  <div class="flex items-start justify-between gap-3">
                    <span class="text-[13px] text-muted-foreground">{column.header}</span>
                    <span class={cn("text-right text-sm text-foreground", column.class)}>
                      {#if column.cell}
                        {@render column.cell(row)}
                      {/if}
                    </span>
                  </div>
                {/if}
              {/each}
            </div>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
</div>
