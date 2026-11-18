<script lang="ts">
  import { goto } from "$app/navigation"
  import {
    DataTable,
    EmptyState,
    FilterBar,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn, StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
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
    { cell: studentCell, header: "Student", key: "student" },
    { cell: companyCell, header: "Company", key: "company" },
    { cell: adviserCell, header: "Adviser", key: "adviser" },
    { cell: periodCell, header: "Period", key: "period" },
    { cell: statusCell, header: "State", key: "state" },
  ]

  const isFiltered = $derived(data.search !== "" || data.status !== "")
</script>

{#snippet studentCell(row: PlacementRow)}
  <a
    class="font-medium text-primary underline-offset-4 hover:underline"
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
      <NativeSelect aria-label="Filter by state" class="h-10 w-full sm:w-44" name="status" value={data.status}>
        <option value="">All states</option>
        <option value="active">Active</option>
        <option value="completed">Completed</option>
        <option value="ended">Ended</option>
      </NativeSelect>
      <Button size="sm" type="submit" variant="outline">Apply</Button>
      {#if isFiltered}
        <Button href="/admin/placements" size="sm" variant="ghost">Clear all</Button>
      {/if}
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
