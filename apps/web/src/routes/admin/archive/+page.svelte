<script lang="ts">
  import type { ArchiveItem, ArchiveRecord } from "@catalyst-v2/core/reporting"
  import { afterNavigate, beforeNavigate, goto } from "$app/navigation"
  import { page } from "$app/state"
  import { createForm } from "@tanstack/svelte-form";
  import { untrack } from "svelte";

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
    StatusBadge
  } from "#lib/components/app/index.js";

  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const typeOptions = ["term", "section", "section_course", "placement", "audit"] as const;
  const typeFilterOptions = buildOptions("All types", typeOptions, "all");
  const rows = $derived(data.rows.ok ? data.rows.value : []);
  const filterCount = $derived(Number(data.filter.type !== "all") + Number(data.filter.from !== "") + Number(data.filter.to !== ""));
  const isFiltered = $derived(filterCount > 0);
  const countText = $derived(matchCount(data.rowCount, "row"));
  const retryHref = $derived(`${page.url.pathname}${page.url.search}`);
  let announcement = $state("");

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
    // The inline date error and the failure banner are alerts of their own.
    announcement = data.dateError || !data.rows.ok ? "" : countText
  })

  const chips = $derived([
    ...data.filter.type === "all"
      ? []
      : [
        { id: "type", label: `Type: ${formatStatus(data.filter.type)}` }
      ],

    ...data.filter.from
      ? [{ id: "from", label: `From: ${data.filter.from}` }]
      : [],
    ...data.filter.to ? [{ id: "to", label: `To: ${data.filter.to}` }] : []
  ]);

  const filterForm = createForm(() => ({
    defaultValues: {
      from: data.filter.from,
      size: String(data.pageSize),
      to: data.filter.to,
      type: data.filter.type,
    },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();
      if (value.type !== "all") {params.set("type", value.type);}
      if (value.from) {params.set("from", value.from);}
      if (value.to) {params.set("to", value.to);}
      if (Number(value.size) !== 20) {params.set("size", value.size);}
      const query = params.toString();
      await goto(query ? `/admin/archive?${query}` : "/admin/archive");
    },
  }));

  $effect(() => {
    const { from, to, type } = data.filter;
    const size = String(data.pageSize);
    untrack(() => {
      filterForm.setFieldValue("from", from);
      filterForm.setFieldValue("size", size);
      filterForm.setFieldValue("to", to);
      filterForm.setFieldValue("type", type);
    });
  });

  /** The filter at one page. A changed filter starts at page 1. */
  const viewHref = (input: {
    page?: number
    size?: number
    record?: string
    skip?: string
  }) => {
    const params = new URLSearchParams()
    if (input.skip !== "type" && data.filter.type !== "all") {
      params.set("type", data.filter.type)
    }
    if (input.skip !== "from" && data.filter.from) {
      params.set("from", data.filter.from)
    }
    if (input.skip !== "to" && data.filter.to) {
      params.set("to", data.filter.to)
    }
    const size = input.size ?? data.pageSize
    if (size !== 20) {
      params.set("size", String(size))
    }
    const nextPage = input.page ?? 1
    if (nextPage > 1) {
      params.set("page", String(nextPage))
    }
    if (input.record) {
      params.set("record", input.record)
    }
    const query = params.toString()
    return query ? `/admin/archive?${query}` : "/admin/archive"
  }

  /** The open link keeps the filter and the page, so the record stays near. */
  const listHref = (recordId?: string) =>
    viewHref({ page: data.page, record: recordId })

  const openHref = (row: ArchiveItem) => listHref(row.id)
  const closeHref = $derived(listHref())

  // A size change calls the size callback, then the page callback with page 1.
  let pendingSize = 0

  const changePage = (next: number) => {
    const size = pendingSize || data.pageSize;

    pendingSize = 0;
    void goto(viewHref({ page: next, size }), { reset: false });
  };

  const changeSize = (size: number) => {
    pendingSize = size
  }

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

  <FilterBar
    activeCount={filterCount}
    chips={chips}
    onRemoveChip={(id) => void goto(viewHref({ skip: id }), { reset: false })}
    onClear={() => void goto("/admin/archive")}
  >
    {#snippet children()}
      <form
        action="/admin/archive"
        class="grid w-full min-w-0 gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
        method="get"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          void filterForm.handleSubmit();
        }}
      >
        {#if data.pageSize !== 20}
          <filterForm.Field name="size">
            {#snippet children(field)}
              <input name={field.name} type="hidden" value={field.state.value} />
            {/snippet}
          </filterForm.Field>
        {/if}
        <filterForm.Field name="type">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="archive-type">Type</Label>
          <FilterSelect
            class="w-full"
            id="archive-type"
            name={field.name}
            onValueChange={(value) => {
              field.handleBlur();
              field.handleChange(value);
            }}
            options={typeFilterOptions}
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>
        <filterForm.Field name="from">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="archive-from">From</Label>
          <DatePicker
            class="h-12 w-full"
            id="archive-from"
            name={field.name}
            onValueChange={(value) => {
              field.handleBlur();
              field.handleChange(value);
            }}
            placeholder="Any date"
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>
        <filterForm.Field name="to">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="archive-to">To</Label>
          <DatePicker
            class="h-12 w-full"
            id="archive-to"
            name={field.name}
            onValueChange={(value) => {
              field.handleBlur();
              field.handleChange(value);
            }}
            placeholder="Any date"
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>
        {#if data.dateError}
          <p
            class="text-sm font-medium text-danger-ink sm:col-span-2 xl:col-span-4"
            role="alert"
          >
            {data.dateError}
          </p>
        {/if}
        <div class="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1">
          <FilterSubmit class="h-12" label="Apply" />
        </div>
      </form>
    {/snippet}
  </FilterBar>

  {#if data.recordFailure}
    <Banner
      description={data.recordFailure.message}
      title="The archived record did not load"
      tone="error"
    >
      {#snippet action()}
        <Button href={retryHref} size="lg" variant="outline">Try again</Button>
      {/snippet}
    </Banner>
  {/if}

  {#if data.record}
    {@render recordPanel(data.record)}
  {/if}

  {#if !data.dateError}
    {#if !data.rows.ok}
      <Banner
        description={data.rows.failure.message}
        title="The archive did not load"
        tone="error"
      >
        {#snippet action()}
          <Button href={retryHref} size="lg" variant="outline">Try again</Button>
        {/snippet}
      </Banner>
    {:else}
      <p class="text-[13px] text-muted-foreground">{countText}</p>
      {#if data.rowCount === 0}
        {@render emptyState()}
      {:else}
        <div class="grid gap-3">
          <DataTable
            caption={countText}
            captionHidden
            columns={columns()}
            empty={emptyState}
            getRowId={(row) => `${row.type}-${row.id}`}
            rows={rows}
            page={data.page}
            pageSize={data.pageSize}
          />

          {#if data.rowCount > data.pageSize}
            <DataTablePagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.rowCount}
              pageSizes={[10, 20, 50]}
              onPageChange={changePage}
              onPageSizeChange={changeSize}
            />
          {/if}
        </div>
      {/if}
    {/if}
  {/if}

  <LiveRegion message={announcement} />
</div>
