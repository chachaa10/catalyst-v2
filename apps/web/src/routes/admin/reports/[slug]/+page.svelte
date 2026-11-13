<script lang="ts">
  import Button from "#lib/ui/button.svelte";
  import { inputClass, selectClass } from "#lib/ui/controls.ts";
  import EmptyState from "#lib/ui/empty-state.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
  import StatusDot from "#lib/ui/status-dot.svelte";
  import { applyFilters } from "#lib/filter-form.ts";
  import {
    formatCount,
    formatDate,
    formatStatus,
    statusTone,
  } from "#lib/admin/format.ts";

  const { data } = $props();

  const report = $derived(data.report);
  const rows = $derived(data.rows as Record<string, unknown>[]);
  const hasStatuses = $derived(report.statuses.length > 0);
  const dateKeys = new Set(["startsAt", "endsAt"]);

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
</script>

<div class="space-y-8">
  <PageHeader
    icon="bar-chart"
    accent="plum"
    title={report.title}
    description="Filter this record set and export the same view as CSV."
  >
    <Button href="/admin/reports" variant="secondary">Back to reports</Button>
    <Button href={exportHref} variant="primary">Export CSV</Button>
  </PageHeader>

  <Panel padding="sm">
    <form novalidate method="get" onsubmit={applyFilters} class="grid gap-4 {hasStatuses ? "md:grid-cols-[minmax(0,1fr)_220px_auto]" : "md:grid-cols-[minmax(0,1fr)_auto]"} md:items-end">
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Search</span>
        <input
          class={inputClass}
          type="search"
          name="search"
          value={data.search}
          placeholder="Search this report"
        />
      </label>
      {#if hasStatuses}
        <label class="block">
          <span class="mb-1.5 block text-sm font-semibold">Status</span>
          <select class={selectClass} name="status" value={data.status}>
            <option value="all">All statuses</option>
            {#each report.statuses as status (status)}
              <option value={status}>{formatStatus(status)}</option>
            {/each}
          </select>
        </label>
      {/if}
      <div class="flex items-end gap-3">
        <Button type="submit" variant="secondary" size="sm">Apply</Button>
        <Button href="/admin/reports/{report.slug}" variant="ghost" size="sm">Reset</Button>
      </div>
    </form>
  </Panel>

  {#if rows.length === 0}
    <Panel>
      <EmptyState
        title="No records match this view."
        description="Clear the filters or export the full record set."
      />
    </Panel>
  {:else}
    <Panel padding="none">
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full text-left border-collapse tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              {#each report.columns as column (column.key)}
                <th class="px-5 py-3">
                  {column.label}
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each rows as row, index (`${index}`)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                {#each report.columns as column (column.key)}
                  <td class="px-5 py-4 text-sm">
                    {#if column.key === "status"}
                      <StatusDot
                        label={formatStatus(String(row[column.key] ?? "closed"))}
                        tone={statusTone(String(row[column.key] ?? "closed"))}
                      />
                    {:else}
                      {valueFor(row, column.key)}
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <ul class="divide-y divide-lcc-line md:hidden">
        {#each rows as row, index (`${index}`)}
          <li class="space-y-2 p-4">
            {#each report.columns as column (column.key)}
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs text-lcc-stone">{column.label}</span>
                {#if column.key === "status"}
                  <StatusDot
                    label={formatStatus(String(row[column.key] ?? "closed"))}
                    tone={statusTone(String(row[column.key] ?? "closed"))}
                  />
                {:else}
                  <span class="text-right text-sm">{valueFor(row, column.key)}</span>
                {/if}
              </div>
            {/each}
          </li>
        {/each}
      </ul>
    </Panel>

    <p class="text-sm text-lcc-stone">
      {formatCount(rows.length, "record")}
    </p>
  {/if}
</div>
