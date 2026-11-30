<script lang="ts">
  import { afterNavigate, beforeNavigate, goto } from "$app/navigation"
  import { page } from "$app/state"
  import type { AuditRow } from "@catalyst-v2/core/audit"

  import {
    Banner,
    DataTable,
    DataTablePagination,
    DatePicker,
    EmptyState,
    FilterBar,
    FilterSelect,
    FilterSubmit,
    LiveRegion,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn, StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import { buildOptions } from "#lib/admin/filter-options.ts"
  import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts"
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

  const rows = $derived(data.rows.ok ? data.rows.value : [])

  const filterCount = $derived(
    Object.values(data.filter).filter((entry) => entry !== "").length
  )
  const countText = $derived(
    matchCount(data.total, "row")
  )
  const retryHref = $derived(`${page.url.pathname}${page.url.search}`)

  let announcement = $state("")

  // A filter submit clears the last count, so the new count is spoken.
  beforeNavigate((navigation) => {
    if (navigation.shallow && navigation.type === "goto") {
      return;
    }

    if (navigation.type === "form") {
      announcement = ""
    }
  })

  // The result is spoken after a filter applies, never on first paint.
  afterNavigate((navigation) => {
    if (navigation.shallow && navigation.type === "goto") {
      return;
    }

    if (navigation.type !== "form") {
      return
    }
    announcement = data.rows.ok ? countText : ""
  })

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
    {
      cell: actorCell,
      class: "whitespace-normal",
      header: "Actor",
      key: "actor",
    },
    {
      cell: actionCell,
      class: "whitespace-normal",
      header: "Action",
      key: "action",
    },
    {
      cell: targetCell,
      class: "whitespace-normal",
      header: "Target",
      key: "target",
    },
    {
      cell: reasonCell,
      class: "whitespace-normal",
      header: "Reason",
      key: "reason",
    },
    { cell: outcomeCell, header: "Outcome", key: "outcome" },
  ]

  const viewHref = (nextPage: number, size: number) => {
    const params = new URLSearchParams()
    for (const [key, entry] of Object.entries(data.filter)) {
      if (entry !== "") {
        params.set(key, entry)
      }
    }
    if (nextPage > 1) {
      params.set("page", String(nextPage))
    }
    if (size !== 20) {
      params.set("size", String(size))
    }
    const query = params.toString()
    return query ? `/admin/audit?${query}` : "/admin/audit"
  }

  // A size change calls the size callback, then the page callback with page 1.
  let pendingSize = 0

  const changePage = (next: number) => {
    const size = pendingSize || data.pageSize
    pendingSize = 0
    void goto(viewHref(next, size), { reset: false })
  }

  const changeSize = (size: number) => {
    pendingSize = size
  }

  // A chip drops its own parameter and starts the shorter list at page 1.
  const removeChip = (id: string) => {
    const params = new URLSearchParams()
    for (const [key, entry] of Object.entries(data.filter)) {
      if (key !== id && entry !== "") {
        params.set(key, entry)
      }
    }
    if (data.pageSize !== 20) {
      params.set("size", String(data.pageSize))
    }
    const query = params.toString()
    void goto(query ? `/admin/audit?${query}` : "/admin/audit", { reset: false })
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
    {#if data.pageSize !== 20}
      <input name="size" type="hidden" value={data.pageSize} />
    {/if}
    <FilterBar
      activeCount={filterCount}
      chips={filterChips}
      onRemoveChip={removeChip}
    >
      {#if data.filter.actorId}
        <input name="actorId" type="hidden" value={data.filter.actorId} />
      {/if}
      {#if data.filter.targetId}
        <input name="targetId" type="hidden" value={data.filter.targetId} />
      {/if}

      <div class="grid w-full gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div class="grid gap-1.5 xl:col-span-2">
          <Label for="audit-action">Action</Label>
          <Input
            class="h-12 w-full"
            id="audit-action"
            name="action"
            placeholder="For example placement.end"
            value={data.filter.action}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="audit-target">Target type</Label>
          <FilterSelect
            class="h-12 w-full"
            id="audit-target"
            name="targetType"
            options={targetTypeOptions}
            value={data.filter.targetType}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="audit-outcome">Outcome</Label>
          <FilterSelect
            class="h-12 w-full"
            id="audit-outcome"
            name="outcome"
            options={outcomeOptions}
            value={data.filter.outcome}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="audit-from">From</Label>
          <DatePicker
            class="h-12 w-full"
            id="audit-from"
            name="from"
            placeholder="Any date"
            value={data.filter.from}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="audit-to">To</Label>
          <DatePicker
            class="h-12 w-full"
            id="audit-to"
            name="to"
            placeholder="Any date"
            value={data.filter.to}
          />
        </div>

        <div class="flex items-center gap-2 sm:col-span-2 xl:col-span-6">
          <FilterSubmit class="h-12" />
          {#if filterCount > 0}
            <Button href="/admin/audit" variant="ghost">Clear all</Button>
          {/if}
        </div>
      </div>
    </FilterBar>
  </form>

  {#if !data.rows.ok}
    <Banner
      description={data.rows.failure.message}
      title="The audit trail did not load"
      tone="error"
    >
      {#snippet action()}
        <Button href={retryHref} size="lg" variant="outline">Try again</Button>
      {/snippet}
    </Banner>
  {:else}
    <p class="text-[13px] text-muted-foreground">{countText}</p>
    {#if data.total === 0}
    <EmptyState
      description={filterCount > 0
        ? "No row matches this filter. Clear the filter to read the trail."
        : "A change appears here after an admin changes a record."}
      title="No audit rows found"
    />
    {:else}
    <div class="grid gap-3">
      <DataTable
        columns={columns()}
        getRowId={(row) => row.id}
        rows={rows}
      />
      <DataTablePagination
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        pageSizes={[20, 50, 100]}
        onPageChange={changePage}
        onPageSizeChange={changeSize}
      />
    </div>
    {/if}
  {/if}

  <LiveRegion message={announcement} />
</div>
