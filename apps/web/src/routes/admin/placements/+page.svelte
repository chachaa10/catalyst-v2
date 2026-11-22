<script lang="ts">
  import { goto } from "$app/navigation"
  import {
    DataTable,
    EmptyState,
    FilterBar,
    FilterSelect,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn, StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { buildOptions } from "#lib/admin/filter-options.ts"
  import { formatDate, formatStatus } from "#lib/admin/format.ts"

  import type { PlacementRow } from "@catalyst-v2/core/placements"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const statusTones: Record<string, StatusTone> = {
    active: "success",
    completed: "active",
    ended: "neutral",
  }
  const toneFor = (status: string) => statusTones[status] ?? "neutral"

  const count = $derived(
    `${data.placements.length} ${data.placements.length === 1 ? "placement" : "placements"} match.`
  )

  const columns = (): DataTableColumn<PlacementRow>[] => [
    { cell: studentCell, header: "Student", key: "studentCode", sortable: true },
    { cell: companyCell, header: "Company", key: "companyName", sortable: true, filterable: true },
    { cell: adviserCell, header: "Adviser", key: "adviserName", sortable: true, filterable: true },
    { cell: periodCell, header: "Period", key: "endsAt", sortable: true },
    { cell: statusCell, header: "State", key: "status", sortable: true },
  ]

  const isFiltered = $derived(data.search !== "" || data.status !== "")

  const statusOptions = buildOptions("All states", [
    "active",
    "completed",
    "ended",
  ])
</script>

{#snippet studentCell(row: PlacementRow)}
  <a
    class="font-medium text-link underline-offset-4 hover:underline"
    href={`/admin/placements/${row.id}`}
  >
    {row.studentCode}
  </a>
{/snippet}

{#snippet companyCell(row: PlacementRow)}
  <span class="text-foreground">{row.companyName}</span>
{/snippet}

{#snippet adviserCell(row: PlacementRow)}
  <span class="text-muted-foreground">{row.adviserName}</span>
{/snippet}

{#snippet periodCell(row: PlacementRow)}
  <span class="text-muted-foreground tabular-nums">
    {formatDate(row.startsAt)} to {formatDate(row.endsAt)}
  </span>
{/snippet}

{#snippet statusCell(row: PlacementRow)}
  <StatusBadge label={formatStatus(row.status)} tone={toneFor(row.status)} />
{/snippet}

<div class="grid gap-6">
  <PageHeader
    title="Placements"
    description="Read one placement and end it or move it to a new adviser. A change needs a reason."
  />

  <form method="get" class="grid gap-3">
    <FilterBar
      activeCount={Number(data.search !== "") + Number(data.status !== "")}
      chips={[
        ...(data.search
          ? [{ id: "search", label: `Search: ${data.search}` }]
          : []),
        ...(data.status
          ? [{ id: "status", label: `State: ${formatStatus(data.status)}` }]
          : []),
      ]}
    >
      <Input
        aria-label="Search by student ID or company"
        class="h-10 w-full sm:w-64"
        name="search"
        placeholder="Student ID or company"
        value={data.search}
      />
      <FilterSelect
        class="w-full sm:w-44"
        label="Filter by state"
        name="status"
        options={statusOptions}
        value={data.status}
      />
      <div class="flex items-center gap-2">
        <Button type="submit" variant="outline">Apply</Button>
        {#if isFiltered}
          <Button href="/admin/placements" variant="ghost">Clear all</Button>
        {/if}
      </div>
    </FilterBar>
  </form>

  <p class="sr-only" role="status">{count}</p>

  {#if data.placements.length === 0}
    <EmptyState
      description={isFiltered
        ? "No placement matches this filter. Clear the filter to read every placement."
        : "A placement appears here after a company accepts a student."}
      title="No placements found"
    />
  {:else}
    <DataTable
      caption={count}
      columns={columns()}
      getRowId={(row) => row.id}
      onRowClick={(row) => void goto(`/admin/placements/${row.id}`)}
      rows={data.placements}
    />
  {/if}
</div>
