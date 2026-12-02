<script lang="ts">
  import type { TermRow } from "@catalyst-v2/core/academics";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { afterNavigate, beforeNavigate, goto } from "$app/navigation";
  import { page } from "$app/state";
  import { createForm } from "@tanstack/svelte-form";
  import { untrack } from "svelte";

  import {
    Banner,
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    FilterSelect,
    FilterSubmit,
    LiveRegion,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { archiveOptions, buildOptions } from "#lib/admin/filter-options.ts";
  import { formatCount, formatDate, matchCount } from "#lib/admin/format.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let pageNumber = $state(1);
  let pageSize = $state(20);
  let announcement = $state("");

  const terms = $derived(data.terms.ok ? data.terms.value : []);
  const activeFilters = $derived(
    (data.filter.search ? 1 : 0) +
      (data.filter.state === "all" ? 0 : 1) +
      (data.filter.archive === "active" ? 0 : 1)
  );

  // The count and the drawn page agree after a filter drops the row count.
  const pageCount = $derived(Math.max(1, Math.ceil(terms.length / pageSize)));
  const currentPage = $derived(Math.min(pageNumber, pageCount));

  const retryHref = $derived(`${page.url.pathname}${page.url.search}`);

  // A filter submit clears the last count, so the new count is spoken.
  beforeNavigate((navigation) => {
    if (navigation.shallow && navigation.type === "goto") {
      return;
    }

    if (navigation.type === "form") {
      announcement = "";
    }
  });

  // The result is spoken after a filter applies, never on first paint.
  afterNavigate((navigation) => {
    if (navigation.shallow && navigation.type === "goto") {
      return;
    }

    if (navigation.type !== "form") {
      return;
    }
    pageNumber = 1;
    announcement = data.terms.ok
      ? matchCount(data.terms.value.length, "term")
      : "";
  });

  const changePage = (next: number) => {
    pageNumber = next;
  };

  const changeSize = (size: number) => {
    pageSize = size;
  };

  const tone = (state: string): StatusTone => {
    if (state === "active") {
      return "active";
    }
    return state === "closed" ? "neutral" : "warning";
  };

  const stateOptions = buildOptions(
    "All states",
    ["planned", "active", "closed"],
    "all"
  );

  const filterForm = createForm(() => ({
    defaultValues: {
      archive: data.filter.archive,
      search: data.filter.search,
      state: data.filter.state,
    },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();
      if (value.search.trim()) {params.set("search", value.search.trim());}
      if (value.state !== "all") {params.set("state", value.state);}
      if (value.archive !== "active") {params.set("archive", value.archive);}
      const query = params.toString();
      await goto(query ? `/admin/terms?${query}` : "/admin/terms");
    },
  }));

  $effect(() => {
    const { archive, search, state } = data.filter;
    untrack(() => {
      filterForm.setFieldValue("archive", archive);
      filterForm.setFieldValue("search", search);
      filterForm.setFieldValue("state", state);
    });
  });
</script>

<svelte:head>
  <title>Terms · Catalyst</title>
</svelte:head>

{#snippet codeCell(term: TermRow)}
  <span class="font-medium uppercase tabular-nums">{term.code}</span>
{/snippet}

{#snippet nameCell(term: TermRow)}
  <a
    href={`/admin/terms/${term.id}`}
    class="font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
  >
    {term.name}
  </a>
{/snippet}

{#snippet startCell(term: TermRow)}
  <span class="text-muted-foreground">{formatDate(term.startsAt)}</span>
{/snippet}

{#snippet endCell(term: TermRow)}
  <span class="text-muted-foreground">{formatDate(term.endsAt)}</span>
{/snippet}

{#snippet stateCell(term: TermRow)}
  {#if term.archivedAt}
    <StatusBadge label="Archived" tone="neutral" />
  {:else}
    <StatusBadge label={term.state} tone={tone(term.state)} />
  {/if}
{/snippet}

{#snippet emptyState()}
  <EmptyState
    title="No terms found."
    description="Create a term or change the filters. Archived terms are hidden by default."
  >
    {#snippet action()}
      {#if data.canCreate}
        <Button href="/admin/terms/new">
          <PlusIcon class="size-4" aria-hidden="true" />
          Create a term
        </Button>
      {/if}
    {/snippet}
  </EmptyState>
{/snippet}

{#snippet actions()}
  {#if data.canCreate}
    <Button href="/admin/terms/new">
      <PlusIcon class="size-4" aria-hidden="true" />
      Create a term
    </Button>
  {/if}
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    title="Terms"
    description="Plan the academic terms. One term is active at a time."
    actions={actions}
  />

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form
        action="/admin/terms"
        aria-label="Filter terms"
        class="grid w-full min-w-0 gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
        method="get"
        onsubmit={(event) => {
          event.preventDefault();
          void filterForm.handleSubmit();
        }}
      >
        <filterForm.Field name="search">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5 sm:col-span-2 xl:col-span-1">
          <Label for="term-search">Search</Label>
          <Input
            class="h-12 w-full text-base"
            id="term-search"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Code or name"
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>

        <filterForm.Field name="state">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="term-state">State</Label>
          <FilterSelect
            class="h-12 w-full text-base"
            id="term-state"
            name={field.name}
            onValueChange={(value) => {
              field.handleBlur();
              field.handleChange(value);
            }}
            options={stateOptions}
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>

        <filterForm.Field name="archive">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="term-archive">Archive</Label>
          <FilterSelect
            class="h-12 w-full text-base"
            id="term-archive"
            name={field.name}
            onValueChange={(value) => {
              field.handleBlur();
              field.handleChange(value);
            }}
            options={archiveOptions}
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>

        <div class="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1">
          <FilterSubmit class="h-12" />
          {#if activeFilters > 0}
            <Button class="h-12" href="/admin/terms" variant="ghost">Reset</Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  {#if !data.terms.ok}
    <Banner
      description={data.terms.failure.message}
      title="The terms did not load"
      tone="error"
    >
      {#snippet action()}
        <Button href={retryHref} size="lg" variant="outline">Try again</Button>
      {/snippet}
    </Banner>
  {:else}
    <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
      <h2 class="text-lg font-semibold tracking-tight">All terms</h2>
      <p class="text-sm text-muted-foreground tabular-nums">
        {formatCount(terms.length, "term")}
      </p>
    </div>

    <div class="overflow-hidden rounded-xl border border-border bg-card">
      <DataTable
        class="gap-0 [&_[data-slot=table-cell]]:py-2"
        frame={false}
        rows={terms}
        page={currentPage}
        pageSize={pageSize}
        columns={[
          { cell: codeCell, header: "Code", key: "code", sortable: true },
          { cell: nameCell, header: "Name", key: "name", sortable: true },
          { cell: startCell, header: "Start", key: "startsAt", sortable: true },
          { cell: endCell, header: "End", key: "endsAt", sortable: true },
          { cell: stateCell, header: "State", key: "state", sortable: true },
        ]}
        getRowId={(term) => term.id}
        empty={emptyState}
        caption="Terms"
        captionHidden
      />

      {#if terms.length > 0}
        <DataTablePagination
          class="rounded-none border-0 border-t"
          page={currentPage}
          pageSize={pageSize}
          total={terms.length}
          pageSizes={[10, 20, 50]}
          onPageChange={changePage}
          onPageSizeChange={changeSize}
        />
      {/if}
    </div>
  {/if}

  <LiveRegion message={announcement} />
</div>
