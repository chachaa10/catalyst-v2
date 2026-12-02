<script lang="ts">
  import type { SectionRow } from "@catalyst-v2/core/academics";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { goto } from "$app/navigation";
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
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { archiveOptions } from "#lib/admin/filter-options.ts";
  import { formatCount } from "#lib/admin/format.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const sections = $derived(data.sections.ok ? data.sections.value : []);

  const filtered = $derived(
    Boolean(data.search) || Boolean(data.programCode) || Boolean(data.termCode)
  );

  const activeFilters = $derived(
    [data.search, data.programCode, data.termCode].filter(Boolean).length +
      (data.archive === "active" ? 0 : 1)
  );

  const count = $derived(formatCount(data.total, "section"));

  const retryHref = $derived(`${page.url.pathname}${page.url.search}`);

  // The filter at one page. A changed filter submits no page, so it starts at 1.
  const viewHref = (nextPage: number, size: number) => {
    const params = new URLSearchParams();
    if (data.search) {
      params.set("search", data.search);
    }
    if (data.programCode) {
      params.set("program", data.programCode);
    }
    if (data.termCode) {
      params.set("term", data.termCode);
    }
    if (data.archive !== "active") {
      params.set("archive", data.archive);
    }
    if (size !== 20) {
      params.set("size", String(size));
    }
    if (nextPage > 1) {
      params.set("page", String(nextPage));
    }
    const query = params.toString();
    return query ? `/admin/sections?${query}` : "/admin/sections";
  };

  // A size change calls the size callback, then the page callback with page 1.
  let pendingSize = 0;

  const changePage = (next: number) => {
    const size = pendingSize || data.pageSize;
    pendingSize = 0;
    void goto(viewHref(next, size), { reset: false });
  };

  const changeSize = (size: number) => {
    pendingSize = size;
  };

  const termOptions = $derived([
    { label: "All terms", value: "" },
    ...data.terms.map((term) => ({
      label: `${term.code.toUpperCase()} · ${term.name}`,
      value: term.code,
    })),
  ]);

  const filterForm = createForm(() => ({
    defaultValues: {
      archive: data.archive,
      program: data.programCode,
      search: data.search,
      size: String(data.pageSize),
      term: data.termCode,
    },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();
      if (value.search.trim()) {params.set("search", value.search.trim());}
      if (value.program.trim()) {params.set("program", value.program.trim());}
      if (value.term) {params.set("term", value.term);}
      if (value.archive !== "active") {params.set("archive", value.archive);}
      if (Number(value.size) !== 20) {params.set("size", value.size);}
      const query = params.toString();
      await goto(query ? `/admin/sections?${query}` : "/admin/sections");
    },
  }));

  $effect(() => {
    const { archive, pageSize, programCode, search, termCode } = data;
    untrack(() => {
      filterForm.setFieldValue("archive", archive);
      filterForm.setFieldValue("program", programCode);
      filterForm.setFieldValue("search", search);
      filterForm.setFieldValue("size", String(pageSize));
      filterForm.setFieldValue("term", termCode);
    });
  });

  const columns = $derived<DataTableColumn<SectionRow>[]>([
    { cell: codeCell, header: "Code", key: "code", sortable: true },
    { cell: programCell, header: "Program", key: "programCode", sortable: true },
    { cell: termCell, header: "Term", key: "termCode", sortable: true },
    {
      align: "right",
      cell: courseCell,
      header: "Courses",
      key: "courseCount",
      sortable: true,
    },
    {
      align: "right",
      cell: studentCell,
      header: "Students",
      key: "studentCount",
      sortable: true,
    },
  ]);
</script>

<svelte:head>
  <title>Sections · Catalyst</title>
</svelte:head>

{#snippet codeCell(section: SectionRow)}
  <div class="grid gap-1.5">
    <a
      class="text-sm font-semibold text-foreground uppercase underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      href={`/admin/sections/${section.id}`}
    >
      {section.code}
    </a>
    {#if section.archivedAt}
      <StatusBadge label="Archived" tone="neutral" />
    {/if}
  </div>
{/snippet}

{#snippet programCell(section: SectionRow)}
  <div class="min-w-0">
    <p class="text-sm text-foreground">{section.programCode.toUpperCase()}</p>
    <p class="wrap-break-word text-[13px] text-muted-foreground">
      {section.programName}
    </p>
  </div>
{/snippet}

{#snippet termCell(section: SectionRow)}
  <span class="text-sm uppercase text-muted-foreground">{section.termCode}</span>
{/snippet}

{#snippet courseCell(section: SectionRow)}
  <span class="text-sm text-muted-foreground tabular-nums">
    {section.courseCount}
  </span>
{/snippet}

{#snippet studentCell(section: SectionRow)}
  <span class="text-sm text-muted-foreground tabular-nums">
    {section.studentCount}
  </span>
{/snippet}

{#snippet mobileCard(section: SectionRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <a
          class="font-semibold text-foreground uppercase underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          href={`/admin/sections/${section.id}`}
        >
          {section.code}
        </a>
        <p class="text-sm text-muted-foreground">
          {section.programCode.toUpperCase()} · {section.termCode}
        </p>
      </div>
    </div>
    {#if section.archivedAt}
      <StatusBadge label="Archived" tone="neutral" />
    {/if}
    <p class="text-xs text-muted-foreground">
      {formatCount(section.courseCount, "course")} · {formatCount(
        section.studentCount,
        "student"
      )}
    </p>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={filtered
      ? "No section matches these filters. Reset the filters or include archived records."
      : "Create the first section for a program and a term."}
    title="No sections found"
  >
    {#snippet action()}
      <Button href="/admin/sections/new">
        <PlusIcon class="size-4" aria-hidden="true" />
        Create section
      </Button>
    {/snippet}
  </EmptyState>
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Open a section for a program and a term."
    title="Sections"
  >
    {#snippet actions()}
      <Button href="/admin/sections/new">
        <PlusIcon class="size-4" aria-hidden="true" />
        Create section
      </Button>
    {/snippet}
  </PageHeader>

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form
        action="/admin/sections"
        aria-label="Filter sections"
        class="grid w-full min-w-0 gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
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

        <filterForm.Field name="search">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5 sm:col-span-2 xl:col-span-1">
          <Label for="section-search">Search</Label>
          <Input
            class="h-12 w-full text-base"
            id="section-search"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Code, program, or term"
            type="search"
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>

        <filterForm.Field name="program">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="section-program">Program code</Label>
          <Input
            aria-describedby="section-program-hint"
            class="h-12 w-full text-base"
            id="section-program"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="For example BSIT"
            value={field.state.value}
          />
          <p class="text-[13px] text-muted-foreground" id="section-program-hint">
            Enter the exact program code, for example BSIT.
          </p>
        </div>
          {/snippet}
        </filterForm.Field>

        <filterForm.Field name="term">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="section-term">Term</Label>
          <FilterSelect
            class="h-12 w-full text-base"
            id="section-term"
            name={field.name}
            onValueChange={(value) => {
              field.handleBlur();
              field.handleChange(value);
            }}
            options={termOptions}
            value={field.state.value}
          />
        </div>
          {/snippet}
        </filterForm.Field>

        <filterForm.Field name="archive">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-1.5">
          <Label for="section-archive">Archive</Label>
          <FilterSelect
            class="h-12 w-full text-base"
            id="section-archive"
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
            <Button class="h-12" href="/admin/sections" variant="ghost">Reset</Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  {#if !data.sections.ok}
    <Banner
      description={data.sections.failure.message}
      title="The sections did not load"
      tone="error"
    >
      {#snippet action()}
        <Button href={retryHref} size="lg" variant="outline">Try again</Button>
      {/snippet}
    </Banner>
  {:else}
    <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
      <h2 class="text-lg font-semibold tracking-tight">All sections</h2>
      <p class="text-sm text-muted-foreground tabular-nums">{count}</p>
    </div>

    <DataTable
      caption="Sections"
      captionHidden
      columns={columns}
      empty={emptyState}
      getRowId={(section) => section.id}
      mobileCard={mobileCard}
      page={data.page}
      pageSize={data.pageSize}
      rows={sections}
    />

    {#if data.total > data.pageSize}
      <DataTablePagination
        onPageChange={changePage}
        onPageSizeChange={changeSize}
        page={data.page}
        pageSize={data.pageSize}
        pageSizes={[10, 20, 50]}
        total={data.total}
      />
    {/if}
  {/if}
</div>
