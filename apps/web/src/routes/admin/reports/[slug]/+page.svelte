<script lang="ts">
  import {
    DataTable,
    EmptyState,
    FilterBar,
    FilterSelect,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type {
    DataTableColumn,
    StatusTone,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import {
    formatCount,
    formatDate,
    formatStatus,
  } from "#lib/admin/format.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const report = $derived(data.report);
  const hasStatuses = $derived(report.statuses.length > 0);
  const statusOptions = $derived(
    buildOptions("All statuses", report.statuses, "all")
  );
  const dateKeys = new Set(["startsAt", "endsAt"]);

  const statusTones: Record<string, StatusTone> = {
    active: "success",
    approved: "success",
    completed: "active",
    draft: "attention",
    ended: "neutral",
    expired: "danger",
    submitted: "attention",
    pending: "warning",
    rejected: "danger",
    suspended: "danger",
  };

  const toneFor = (status: string): StatusTone =>
    statusTones[status] ?? "neutral";

  type ReportCell =
    | { kind: "status"; label: string; tone: StatusTone }
    | { kind: "text"; text: string };

  interface ReportRow {
    cells: ReportCell[];
    id: string;
    /** The raw row values. The table sorts them by the column key. */
    [key: string]: unknown;
  }

  const exportHref = $derived.by(() => {
    const params = new URLSearchParams();
    if (data.search) {
      params.set("search", data.search);
    }
    if (data.status !== "all") {
      params.set("status", data.status);
    }
    const query = params.toString();
    return `/admin/reports/${report.slug}/export${query ? `?${query}` : ""}`;
  });

  const valueFor = (row: Record<string, unknown>, key: string) => {
    const value = row[key];
    if (dateKeys.has(key)) {
      return formatDate(value as string | Date | null);
    }
    if (value === null || value === undefined || value === "") {
      return "Not set";
    }
    if (key === "programCode") {
      return String(value).toUpperCase();
    }
    return String(value);
  };

  const toCell = (row: Record<string, unknown>, key: string): ReportCell => {
    if (key === "status") {
      const status = String(row[key] ?? "closed");
      return { kind: "status", label: formatStatus(status), tone: toneFor(status) };
    }
    return { kind: "text", text: valueFor(row, key) };
  };

  const rows = $derived<ReportRow[]>(
    (data.rows as Record<string, unknown>[]).map((row, index) => ({
      ...row,
      cells: report.columns.map((column) => toCell(row, column.key)),
      id: String(index),
    }))
  );

  const columnCells = [cell0, cell1, cell2, cell3, cell4];

  /** The report fields that hold a small set of values. */
  const filterableKeys = new Set([
    "code",
    "companyName",
    "industry",
    "programCode",
    "programName",
    "termCode",
  ]);
  const upperKeys = new Set(["code", "programCode", "termCode"]);

  const columns = $derived<DataTableColumn<ReportRow>[]>(
    report.columns.map((column, index) => ({
      cell: columnCells[index],
      header: column.label,
      key: column.key,
      sortable: true,
      filterable: filterableKeys.has(column.key),
      filterLabel: upperKeys.has(column.key)
        ? (value: string) => value.toUpperCase()
        : undefined,
    }))
  );

  const activeFilters = $derived(
    (data.search ? 1 : 0) + (data.status === "all" ? 0 : 1)
  );

  const announcement = $derived(`${formatCount(rows.length, "row")} match.`);
</script>

{#snippet cellValue(cell: ReportCell | undefined)}
  {#if cell?.kind === "status"}
    <StatusBadge label={cell.label} tone={cell.tone} />
  {:else if cell?.kind === "text"}
    <span class="text-sm text-muted-foreground">{cell.text}</span>
  {/if}
{/snippet}

{#snippet cell0(row: ReportRow)}
  {@render cellValue(row.cells[0])}
{/snippet}

{#snippet cell1(row: ReportRow)}
  {@render cellValue(row.cells[1])}
{/snippet}

{#snippet cell2(row: ReportRow)}
  {@render cellValue(row.cells[2])}
{/snippet}

{#snippet cell3(row: ReportRow)}
  {@render cellValue(row.cells[3])}
{/snippet}

{#snippet cell4(row: ReportRow)}
  {@render cellValue(row.cells[4])}
{/snippet}

{#snippet mobileCard(row: ReportRow)}
  <div class="grid gap-2">
    {#each report.columns as column, index (column.key)}
      <div class="flex items-start justify-between gap-3">
        <span class="text-xs text-muted-foreground">{column.label}</span>
        <span class="text-right">{@render cellValue(row.cells[index])}</span>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description="Clear the filters or export the full record set."
    title="No records match this view."
  />
{/snippet}

<div class="space-y-6">
  <PageHeader
    description="Filter this record set and export the same view as CSV."
    title={report.title}
  >
    {#snippet actions()}
      <Button href="/admin/reports" variant="outline">Back to reports</Button>
      <Button href={exportHref}>Export CSV</Button>
    {/snippet}
  </PageHeader>

  <p class="sr-only" role="status">{announcement}</p>

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="report-search">Search</Label>
          <Input
            class="w-64"
            id="report-search"
            name="search"
            placeholder="Search this report"
            type="search"
            value={data.search}
          />
        </div>

        {#if hasStatuses}
          <div class="grid gap-1.5">
            <Label for="report-status">Status</Label>
            <FilterSelect
              class="w-44"
              id="report-status"
              name="status"
              options={statusOptions}
              value={data.status}
            />
          </div>
        {/if}

        <div class="flex items-center gap-2">
          <Button type="submit" variant="outline">Apply</Button>
          <Button href={`/admin/reports/${report.slug}`} variant="ghost">
            Reset
          </Button>
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <DataTable
    columns={columns}
    empty={emptyState}
    getRowId={(row) => row.id}
    mobileCard={mobileCard}
    {rows}
  />

  {#if rows.length > 0}
    <p class="text-sm text-muted-foreground">
      {formatCount(rows.length, "record")}
    </p>
  {/if}
</div>
