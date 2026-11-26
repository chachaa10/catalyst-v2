<script lang="ts">
  import type { ArchiveItem, ArchiveRecord } from "@catalyst-v2/core/reporting"
  import { goto } from "$app/navigation"

  import {
    DataTable,
    DatePicker,
    EmptyState,
    FilterBar,
    FilterSelect,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { buildOptions } from "#lib/admin/filter-options.ts"
  import { formatDateTime, formatStatus } from "#lib/admin/format.ts"

  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const typeOptions = [
    "term",
    "section",
    "section_course",
    "placement",
    "audit",
  ] as const

  const typeFilterOptions = buildOptions("All types", typeOptions, "all")

  const filterCount = $derived(
    Number(data.filter.type !== "all") +
      Number(data.filter.from !== "") +
      Number(data.filter.to !== "")
  )

  const isFiltered = $derived(filterCount > 0)
  const countText = $derived(
    `${data.rowCount} ${data.rowCount === 1 ? "row" : "rows"} match.`
  )

  const chips = $derived([
    ...(data.filter.type === "all"
      ? []
      : [{ id: "type", label: `Type: ${formatStatus(data.filter.type)}` }]),
    ...(data.filter.from
      ? [{ id: "from", label: `From: ${data.filter.from}` }]
      : []),
    ...(data.filter.to ? [{ id: "to", label: `To: ${data.filter.to}` }] : []),
  ])

  /** The open link keeps the filter, so the record sits in the listed rows. */
  const listHref = (recordId?: string) => {
    const params = new URLSearchParams()
    if (data.filter.type !== "all") {
      params.set("type", data.filter.type)
    }
    if (data.filter.from) {
      params.set("from", data.filter.from)
    }
    if (data.filter.to) {
      params.set("to", data.filter.to)
    }
    if (recordId) {
      params.set("record", recordId)
    }
    const query = params.toString()
    return query ? `/admin/archive?${query}` : "/admin/archive"
  }

  const openHref = (row: ArchiveItem) => listHref(row.id)
  const closeHref = $derived(listHref())

  const columns = (): DataTableColumn<ArchiveItem>[] => [
    { cell: recordCell, header: "Record", key: "title", sortable: true },
    { cell: typeCell, header: "Type", key: "type", sortable: true },
    { cell: archivedCell, header: "Archived", key: "archivedAt", sortable: true },
    { align: "right", cell: openCell, header: "Action", key: "action" },
  ]
</script>

{#snippet recordCell(row: ArchiveItem)}
  <div class="grid gap-0.5">
    <a
      class="font-semibold text-link underline-offset-4 hover:underline"
      href={openHref(row)}
    >
      {row.title}
    </a>
    <span class="text-[13px] text-muted-foreground">{row.subtitle}</span>
  </div>
{/snippet}

{#snippet typeCell(row: ArchiveItem)}
  <StatusBadge label={formatStatus(row.type)} tone="neutral" />
{/snippet}

{#snippet archivedCell(row: ArchiveItem)}
  <span class="text-muted-foreground tabular-nums">
    {formatDateTime(row.archivedAt)}
  </span>
{/snippet}

{#snippet openCell(row: ArchiveItem)}
  <Button href={openHref(row)} size="sm" variant="outline">Open</Button>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={isFiltered
      ? "No closed record matches this filter. Clear the filter to read the archive."
      : "A record appears here after the retention job closes it."}
    title={isFiltered ? "No row matches this filter." : "The archive is empty."}
  />
{/snippet}

{#snippet recordPanel(entry: ArchiveRecord)}
  <section aria-label="Archived record" class="grid gap-4 rounded-xl border border-border bg-card p-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="grid gap-1">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-lg font-semibold text-foreground">{entry.title}</h2>
          <StatusBadge label={formatStatus(entry.type)} tone="neutral" />
        </div>
        <p class="text-[13px] text-muted-foreground">
          Archived {formatDateTime(entry.archivedAt)}. The record opens
          read-only and stays read-only.
        </p>
      </div>
      <Button href={closeHref} size="sm" variant="ghost">Close the record</Button>
    </div>

    <dl class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {#each entry.fields as field (field.label)}
        <div class="flex justify-between gap-4 border-b border-border pb-2">
          <dt class="text-muted-foreground">{field.label}</dt>
          <dd class="text-right font-medium text-foreground">{field.value}</dd>
        </div>
      {/each}
    </dl>

    {#if entry.children.length > 0}
      <div class="grid gap-2">
        <h3 class="text-sm font-semibold text-foreground">Held with the record</h3>
        <ul class="grid gap-1 text-sm text-muted-foreground">
          {#each entry.children as child (child.label)}
            <li class="flex justify-between gap-4">
              <span>{child.label}</span>
              <span class="font-medium text-foreground">{child.value}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </section>
{/snippet}

<div class="grid gap-6">
  <PageHeader
    description="Read the closed records by type and date. There is no restore control."
    title="Archive"
  />

  <p class="sr-only" role="status">{countText}</p>

  <FilterBar
    activeCount={filterCount}
    {chips}
    onClear={() => void goto("/admin/archive")}
  >
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <label class="grid gap-1 text-[13px] text-muted-foreground" for="archive-type">
          Type
          <FilterSelect
            class="w-48"
            id="archive-type"
            name="type"
            options={typeFilterOptions}
            value={data.filter.type}
          />
        </label>
        <label class="grid gap-1 text-[13px] text-muted-foreground" for="archive-from">
          From
          <DatePicker
            class="h-10"
            id="archive-from"
            name="from"
            placeholder="Any date"
            value={data.filter.from}
          />
        </label>
        <label class="grid gap-1 text-[13px] text-muted-foreground" for="archive-to">
          To
          <DatePicker
            class="h-10"
            id="archive-to"
            name="to"
            placeholder="Any date"
            value={data.filter.to}
          />
        </label>
        <div class="flex items-center gap-2">
          <Button type="submit" variant="outline">Apply</Button>
          {#if isFiltered}
            <Button href="/admin/archive" variant="ghost">Clear all</Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  {#if data.record}
    {@render recordPanel(data.record)}
  {/if}

  {#if data.rowCount === 0}
    {@render emptyState()}
  {:else}
    <div class="grid gap-3">
      <p class="text-[13px] text-muted-foreground">{countText}</p>
      <DataTable
        caption={countText}
        columns={columns()}
        empty={emptyState}
        getRowId={(row) => `${row.type}-${row.id}`}
        rows={data.rows}
      />
    </div>
  {/if}
</div>
