<script lang="ts">
  import type { SectionRow } from "@catalyst-v2/core/academics";

  import {
    DataTable,
    EmptyState,
    FilterBar,
    FilterSelect,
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

  const filtered = $derived(
    Boolean(data.search) || Boolean(data.programCode) || Boolean(data.termCode)
  );

  const activeFilters = $derived(
    [data.search, data.programCode, data.termCode].filter(Boolean).length +
      (data.archive === "active" ? 0 : 1)
  );

  const count = $derived(formatCount(data.sections.length, "section"));

  const termOptions = $derived([
    { label: "All terms", value: "" },
    ...data.terms.map((term) => ({
      label: `${term.code.toUpperCase()} · ${term.name}`,
      value: term.code,
    })),
  ]);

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
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]);
</script>

{#snippet codeCell(section: SectionRow)}
  <div class="grid gap-1.5">
    <span class="text-sm font-semibold uppercase text-foreground">
      {section.code}
    </span>
    {#if section.archivedAt}
      <StatusBadge label="Archived" tone="neutral" />
    {/if}
  </div>
{/snippet}

{#snippet programCell(section: SectionRow)}
  <div class="min-w-0">
    <p class="text-sm text-foreground">{section.programCode.toUpperCase()}</p>
    <p class="truncate text-[13px] text-muted-foreground">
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

{#snippet actionCell(section: SectionRow)}
  <Button href={`/admin/sections/${section.id}`} size="sm" variant="outline">
    View
  </Button>
{/snippet}

{#snippet mobileCard(section: SectionRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="font-semibold uppercase text-foreground">{section.code}</p>
        <p class="text-sm text-muted-foreground">
          {section.programCode.toUpperCase()} · {section.termCode}
        </p>
      </div>
      <Button href={`/admin/sections/${section.id}`} size="sm" variant="outline">
        View
      </Button>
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
      <Button href="/admin/sections/new">Create section</Button>
    {/snippet}
  </EmptyState>
{/snippet}

<div class="space-y-6">
  <PageHeader
    description="Open a section for a program and a term."
    title="Sections"
  >
    {#snippet actions()}
      <Button href="/admin/sections/new">Create section</Button>
    {/snippet}
  </PageHeader>

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="section-search">Search</Label>
          <Input
            class="w-56"
            id="section-search"
            name="search"
            placeholder="Code, program, or term"
            type="search"
            value={data.search}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="section-program">Program code</Label>
          <Input
            class="w-40"
            id="section-program"
            name="program"
            placeholder="bsit"
            value={data.programCode}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="section-term">Term</Label>
          <FilterSelect
            class="w-56"
            id="section-term"
            name="term"
            options={termOptions}
            value={data.termCode}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="section-archive">Archive</Label>
          <FilterSelect
            class="w-44"
            id="section-archive"
            name="archive"
            options={archiveOptions}
            value={data.archive}
          />
        </div>

        <div class="flex items-center gap-2">
          <Button type="submit" variant="outline">Apply</Button>
          <Button href="/admin/sections" variant="ghost">Reset</Button>
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <DataTable
    columns={columns}
    empty={emptyState}
    getRowId={(section) => section.id}
    mobileCard={mobileCard}
    rows={data.sections}
  />

  <p class="text-sm text-muted-foreground">{count}</p>
</div>
