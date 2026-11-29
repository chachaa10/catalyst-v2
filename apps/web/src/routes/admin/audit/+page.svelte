<script lang="ts">
  import { goto } from "$app/navigation"
  import type { AuditRow } from "@catalyst-v2/core/audit"

  import {
    DataTable,
    DataTablePagination,
    DatePicker,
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
  import { formatDateTime, formatStatus } from "#lib/admin/format.ts"
  import { isOpaqueId } from "#lib/admin/identifiers.ts"

  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const targetTypeOptions = $derived(
    buildOptions("All target types", data.targetTypes)
  )
  const outcomeOptions = $derived(buildOptions("All outcomes", data.outcomes))

  const outcomeTones: Record<string, StatusTone> = {
    denied: "danger",
    done: "success",
    failed: "warning",
  }
  const toneFor = (outcome: string) => outcomeTones[outcome] ?? "neutral"

  const filterCount = $derived(
    Object.values(data.filter).filter((entry) => entry !== "").length
  )
  const countText = $derived(
    `${data.total} ${data.total === 1 ? "row" : "rows"} match.`
  )

  // A row link fills the target filter with a row id. Name the filter in a chip
  // and keep the id in a hidden field, so the id stays out of the interface.
  const filterChips = $derived([
    ...(data.filter.actorId
      ? [{ id: "actorId", label: "Actor: one account" }]
      : []),
    ...(data.filter.targetId
      ? [
          {
            id: "targetId",
            label: `Target: ${formatStatus(data.filter.targetType || "one record")}`,
          },
        ]
      : []),
  ])

  const detailFor = (row: AuditRow) =>
    row.metadata
      ? Object.entries(row.metadata)
          .filter(
            ([key, entry]) =>
              key !== "read" && !isOpaqueId(String(entry).trim())
          )
          .map(([key, entry]) => `${key}: ${String(entry)}`)
      : []

  const readFor = (row: AuditRow) =>
    typeof row.metadata?.["read"] === "string" ? row.metadata["read"] : ""

  const targetHref = (row: AuditRow) =>
    row.targetType === "placement" && row.targetId
      ? `/admin/placements/${row.targetId}`
      : ""

  const openLabel = (row: AuditRow) =>
    `Open the ${row.targetType.replaceAll("_", " ")}`

  const columns = (): DataTableColumn<AuditRow>[] => [
    { cell: timeCell, header: "Time", key: "time" },
    { cell: actorCell, header: "Actor", key: "actor" },
    { cell: actionCell, header: "Action", key: "action" },
    { cell: targetCell, header: "Target", key: "target" },
    { cell: reasonCell, header: "Reason", key: "reason" },
    { cell: outcomeCell, header: "Outcome", key: "outcome" },
  ]

  const changePage = (next: number) => {
    const params = new URLSearchParams()
    for (const [key, entry] of Object.entries(data.filter)) {
      if (entry !== "") {
        params.set(key, entry)
      }
    }
    params.set("page", String(next))
    void goto(`/admin/audit?${params.toString()}`, { reset: false })
  }
</script>

{#snippet timeCell(row: AuditRow)}
  <span class="text-muted-foreground tabular-nums">
    {formatDateTime(row.createdAt)}
  </span>
{/snippet}

{#snippet actorCell(row: AuditRow)}
  <div class="grid gap-0.5">
    <span class="font-medium text-foreground">{row.actorName ?? "No actor"}</span>
    <span class="text-[13px] text-muted-foreground">
      {row.actorRole ?? "No role"}
    </span>
  </div>
{/snippet}

{#snippet actionCell(row: AuditRow)}
  <div class="grid gap-0.5">
    <span class="font-medium text-foreground">{formatStatus(row.action)}</span>
    {#if readFor(row)}
      <span class="text-[13px] text-muted-foreground">
        Sensitive read: {formatStatus(readFor(row))}
      </span>
    {/if}
  </div>
{/snippet}

{#snippet targetCell(row: AuditRow)}
  <div class="grid gap-0.5">
    <span class="text-[13px] text-muted-foreground">
      {formatStatus(row.targetType)}
    </span>
    {#if targetHref(row)}
      <a
        class="text-[13px] text-link underline-offset-4 hover:underline"
        href={targetHref(row)}
      >
        {openLabel(row)}
      </a>
    {:else if !row.targetId}
      <span class="text-[13px] text-muted-foreground">No record</span>
    {/if}
    {#if detailFor(row).length > 0}
      <span class="text-[13px] text-muted-foreground">
        {detailFor(row).join(", ")}
      </span>
    {/if}
  </div>
{/snippet}

{#snippet reasonCell(row: AuditRow)}
  <span class="text-foreground">{row.reason ?? "None"}</span>
{/snippet}

{#snippet outcomeCell(row: AuditRow)}
  <StatusBadge label={formatStatus(row.outcome)} tone={toneFor(row.outcome)} />
{/snippet}

<div class="grid gap-6">
  <PageHeader
    description="Read who changed a record, when, and why. The page is read-only."
    title="Audit trail"
  />

  <form method="get" class="grid gap-3">
    <FilterBar activeCount={filterCount} chips={filterChips}>
      {#if data.filter.actorId}
        <input name="actorId" type="hidden" value={data.filter.actorId} />
      {:else}
        <Input
          aria-label="Filter by actor ID"
          class="h-10 w-full sm:w-52"
          name="actorId"
          placeholder="Actor ID"
        />
      {/if}
      <Input
        aria-label="Filter by action"
        class="h-10 w-full sm:w-44"
        name="action"
        placeholder="Action, for example placement.end"
        value={data.filter.action}
      />
      <FilterSelect
        class="w-full sm:w-48"
        label="Filter by target type"
        name="targetType"
        options={targetTypeOptions}
        value={data.filter.targetType}
      />
      {#if data.filter.targetId}
        <input name="targetId" type="hidden" value={data.filter.targetId} />
      {:else}
        <Input
          aria-label="Filter by target ID"
          class="h-10 w-full sm:w-56"
          name="targetId"
          placeholder="Target ID"
        />
      {/if}
      <FilterSelect
        class="w-full sm:w-40"
        label="Filter by outcome"
        name="outcome"
        options={outcomeOptions}
        value={data.filter.outcome}
      />
      <label class="grid gap-1 text-[13px] text-muted-foreground" for="audit-from">
        From
        <DatePicker
          class="h-10"
          id="audit-from"
          name="from"
          placeholder="Any date"
          value={data.filter.from}
        />
      </label>
      <label class="grid gap-1 text-[13px] text-muted-foreground" for="audit-to">
        To
        <DatePicker
          class="h-10"
          id="audit-to"
          name="to"
          placeholder="Any date"
          value={data.filter.to}
        />
      </label>
      <div class="flex items-center gap-2">
        <Button type="submit" variant="outline">Apply</Button>
        {#if filterCount > 0}
          <Button href="/admin/audit" variant="ghost">Clear all</Button>
        {/if}
      </div>
    </FilterBar>
  </form>

  <p class="sr-only" role="status">{countText}</p>

  {#if data.total === 0}
    <EmptyState
      description={filterCount > 0
        ? "No row matches this filter. Clear the filter to read the trail."
        : "A change appears here after an admin changes a record."}
      title="No audit rows found"
    />
  {:else}
    <div class="grid gap-3">
      <p class="text-[13px] text-muted-foreground">{countText}</p>
      <DataTable
        columns={columns()}
        getRowId={(row) => row.id}
        rows={data.rows}
      />
      <DataTablePagination
        onPageChange={changePage}
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
      />
    </div>
  {/if}
</div>
