<script lang="ts" generics="T extends RowData">
  import {
    createTable,
    FlexRender,
    renderComponent,
    renderSnippet,
  } from "@tanstack/svelte-table"
  import type {
    CellContext,
    ColumnDef,
    FilterFn,
    HeaderContext,
    RowData,
    RowSelectionState,
    SortingState,
  } from "@tanstack/svelte-table"
  import type { Snippet } from "svelte"
  import { untrack } from "svelte"

  import { Button } from "#lib/components/ui/button/index.js"
  import { Checkbox } from "#lib/components/ui/checkbox/index.js"
  import { Skeleton } from "#lib/components/ui/skeleton/index.js"
  import {
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "#lib/components/ui/table/index.js"
  import { cn } from "#lib/utils.js"

  import { dataTableFeatures } from "./data-table-features.js"
  import type { DataTableFeatures } from "./data-table-features.js"
  import DataTableFilter from "./data-table-filter.svelte"
  import DataTableSortHeader from "./data-table-sort-header.svelte"
  import { compareValues, sortValue } from "./sort.js"
  import type { DataTableColumn, DataTableSort } from "./types.js"

  let {
    rows,
    columns,
    getRowId,
    selectedIds = $bindable<string[]>([]),
    selectable = false,
    loading = false,
    sort,
    caption,
    captionHidden = false,
    empty,
    mobileCard,
    bulkActions,
    onSort,
    onRowClick,
    frame = true,
    page,
    pageSize,
    class: className,
  }: {
    rows: T[]
    columns: DataTableColumn<T>[]
    getRowId?: (row: T) => string
    selectedIds?: string[]
    selectable?: boolean
    loading?: boolean
    sort?: DataTableSort
    caption?: string
    /** Keep the table name for screen readers without a visible line. */
    captionHidden?: boolean
    empty?: Snippet
    mobileCard?: Snippet<[T]>
    bulkActions?: Snippet<[string[]]>
    onSort?: (key: string) => void
    onRowClick?: (row: T) => void
    /** Draw the bordered card around the desktop table. Off inside a Card. */
    frame?: boolean
    /** Slice the filtered rows. A page that draws its own pagination needs this. */
    page?: number
    pageSize?: number
    class?: string
  } = $props()

  const rowId = (row: T, index: number) => getRowId?.(row) ?? String(index)

  /** Keep a row when its field equals the chosen value. */
  const equalsFilter: FilterFn<DataTableFeatures, T> = (
    row,
    columnId,
    filterValue
  ) => String(row.getValue(columnId)) === String(filterValue)

  const columnByKey = $derived(
    new Map(columns.map((column) => [column.key, column]))
  )

  const sortingFromProp = $derived<SortingState>(
    sort ? [{ desc: sort.direction === "desc", id: sort.key }] : []
  )

  const rowSelectionState = $derived.by(() => {
    const state: RowSelectionState = {}
    for (const id of selectedIds) {
      state[id] = true
    }
    return state
  })

  const columnDefs = $derived.by<ColumnDef<DataTableFeatures, T, unknown>[]>(() =>
    columns.map((column) => {
      const { cell } = column
      return {
        id: column.key,
        header: column.sortable
          ? ({ column: sortColumn }: HeaderContext<DataTableFeatures, T, unknown>) =>
              renderComponent(DataTableSortHeader, {
                direction: sortColumn.getIsSorted(),
                label: column.header,
                onToggle: () => {
                  if (onSort) {
                    onSort(column.key)
                    return
                  }
                  sortColumn.toggleSorting()
                },
              })
          : column.header,
        accessorFn: (row: T) => sortValue(row, column.key),
        enableSorting: column.sortable === true,
        enableColumnFilter: column.filterable === true,
        filterFn: equalsFilter,
        cell: cell
          ? ({ row }: CellContext<DataTableFeatures, T, unknown>) =>
              renderSnippet(cell, row.original)
          : undefined,
      }
    })
  )

  const table = createTable({
    features: dataTableFeatures,
    enableSortingRemoval: false,
    getRowId: (row: T, index: number) => rowId(row, index),
    initialState: { sorting: untrack(() => sortingFromProp) },
    manualSorting: untrack(() => onSort !== undefined),
    get data() {
      return rows
    },
    get columns() {
      return columnDefs
    },
    get state() {
      return onSort
        ? { rowSelection: rowSelectionState, sorting: sortingFromProp }
        : { rowSelection: rowSelectionState }
    },
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(rowSelectionState) : updater
      selectedIds = Object.keys(next).filter((id) => next[id])
    },
  })

  const tableRows = $derived(table.getRowModel().rows)
  const windowRows = $derived(
    page && pageSize
      ? tableRows.slice((page - 1) * pageSize, page * pageSize)
      : tableRows
  )

  const filterColumns = $derived(columns.filter((column) => column.filterable))

  /** The distinct values of each filterable field, with the row count. */
  const filterOptions = $derived.by(() => {
    const result = new Map<string, { count: number; value: string }[]>()
    for (const column of filterColumns) {
      const counts = new Map<string, number>()
      for (const row of rows) {
        const value = String(sortValue(row, column.key))
        if (value === "") {
          continue
        }
        counts.set(value, (counts.get(value) ?? 0) + 1)
      }
      result.set(
        column.key,
        [...counts.entries()]
          .toSorted(([left], [right]) => compareValues(left, right))
          .map(([value, count]) => ({ count, value }))
      )
    }
    return result
  })

  const activeFilterCount = $derived(
    (table.atoms.columnFilters?.get() ?? []).length
  )

  const allSelected = $derived(
    windowRows.length > 0 && windowRows.every((row) => row.getIsSelected())
  )
  const someSelected = $derived(
    !allSelected && windowRows.some((row) => row.getIsSelected())
  )

  const toggleAll = (checked: boolean | "indeterminate") => {
    const ids = windowRows.map((row) => row.id)
    selectedIds =
      checked === true
        ? [...new Set([...selectedIds, ...ids])]
        : selectedIds.filter((id) => !ids.includes(id))
  }

  const toggleRow = (rowIdValue: string, checked: boolean | "indeterminate") => {
    selectedIds =
      checked === true
        ? [...selectedIds.filter((value) => value !== rowIdValue), rowIdValue]
        : selectedIds.filter((value) => value !== rowIdValue)
  }

  const openRow = (row: T, event: MouseEvent | KeyboardEvent) => {
    if (!onRowClick) {
      return
    }
    const target = event.target as HTMLElement | null
    if (target?.closest("button, a, input, select, textarea, [data-row-action]")) {
      return
    }
    onRowClick(row)
  }

  const alignClass = (key: string) =>
    columnByKey.get(key)?.align === "right" ? "text-right" : undefined

  const ariaSortBy = { asc: "ascending", desc: "descending" } as const
  const ariaSort = (direction: false | "asc" | "desc") =>
    direction ? ariaSortBy[direction] : undefined
</script>

<div class={cn("grid gap-3", className)}>
  {#if filterColumns.length > 0 && rows.length > 0}
    <div class="flex flex-wrap items-center gap-2">
      {#each filterColumns as column (column.key)}
        <DataTableFilter
          label={column.header}
          format={column.filterLabel}
          options={filterOptions.get(column.key) ?? []}
          value={(table.getColumn(column.key)?.getFilterValue() as string) ?? ""}
          onSelect={(value) =>
            table.getColumn(column.key)?.setFilterValue(value === "" ? undefined : value)}
        />
      {/each}
      {#if activeFilterCount > 0}
        <Button
          variant="ghost"
          size="sm"
          onclick={() => table.resetColumnFilters()}
        >
          Clear filters
        </Button>
      {/if}
    </div>
  {/if}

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
        tableRows.length > 0 &&
        "overflow-hidden rounded-xl border border-border bg-card"
    )}
  >
    <Table>
      {#if caption}
        <TableCaption class={captionHidden ? "sr-only" : undefined}>{caption}</TableCaption>
      {/if}
      <TableHeader>
        {#each table.getHeaderGroups() as headerGroup (headerGroup.id)}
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

            {#each headerGroup.headers as header (header.id)}
              <TableHead
                colspan={header.colSpan}
                class={cn(
                  alignClass(header.column.id),
                  columnByKey.get(header.column.id)?.headerClass
                )}
                aria-sort={ariaSort(header.column.getIsSorted())}
              >
                {#if !header.isPlaceholder}
                  <FlexRender {header} />
                {/if}
              </TableHead>
            {/each}
          </TableRow>
        {/each}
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
        {:else if tableRows.length === 0}
          <TableRow>
            <TableCell colspan={columns.length + (selectable ? 1 : 0)}>
              {#if rows.length > 0}
                <p class="py-8 text-center text-sm text-muted-foreground">
                  No row matches these filters.
                </p>
              {:else if empty}
                {@render empty()}
              {:else}
                <p class="py-8 text-center text-sm text-muted-foreground">No records.</p>
              {/if}
            </TableCell>
          </TableRow>
        {:else}
          {#each windowRows as row (row.id)}
            <TableRow
              class={cn(
                onRowClick && "cursor-pointer",
                row.getIsSelected() && "bg-primary-soft hover:bg-primary-soft"
              )}
              data-state={row.getIsSelected() ? "selected" : undefined}
              onclick={(event) => openRow(row.original, event)}
              onkeydown={(event) => {
                if (event.key === "Enter" && event.target === event.currentTarget) {
                  onRowClick?.(row.original)
                }
              }}
              role={onRowClick ? "button" : undefined}
              tabindex={onRowClick ? 0 : undefined}
            >
              {#if selectable}
                <TableCell data-row-action>
                  <Checkbox
                    checked={row.getIsSelected()}
                    onCheckedChange={(checked) => toggleRow(row.id, checked)}
                    aria-label={`Select row ${row.id}`}
                  />
                </TableCell>
              {/if}

              {#each row.getAllCells() as cell (cell.id)}
                <TableCell
                  class={cn(
                    alignClass(cell.column.id),
                    columnByKey.get(cell.column.id)?.class
                  )}
                >
                  <FlexRender {cell} />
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
    {:else if tableRows.length === 0}
      {#if rows.length > 0}
        <p class="py-8 text-center text-sm text-muted-foreground">
          No row matches these filters.
        </p>
      {:else if empty}
        {@render empty()}
      {:else}
        <p class="py-8 text-center text-sm text-muted-foreground">No records.</p>
      {/if}
    {:else}
      {#each windowRows as row (row.id)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          class={cn(
            "rounded-xl border border-border bg-card p-3",
            row.getIsSelected() && "border-primary/40 bg-primary-soft"
          )}
          role={onRowClick ? "button" : undefined}
          tabindex={onRowClick ? 0 : undefined}
          onclick={(event) => openRow(row.original, event)}
          onkeydown={(event) => {
            if (event.key === "Enter" && event.target === event.currentTarget) {
              onRowClick?.(row.original)
            }
          }}
        >
          {#if mobileCard}
            {@render mobileCard(row.original)}
          {:else}
            <div class="grid gap-1.5">
              {#each columns as column, columnIndex (column.key)}
                {#if columnIndex === 0}
                  <div class="text-sm font-semibold text-foreground">
                    {#if column.cell}
                      {@render column.cell(row.original)}
                    {/if}
                  </div>
                {:else}
                  <div class="flex items-start justify-between gap-3">
                    <span class="text-[13px] text-muted-foreground">{column.header}</span>
                    <span class={cn("text-right text-sm text-foreground", column.class)}>
                      {#if column.cell}
                        {@render column.cell(row.original)}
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
