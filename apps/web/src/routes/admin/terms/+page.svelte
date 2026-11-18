<script lang="ts">
  import type { TermRow } from "@catalyst-v2/core/academics";
  import PlusIcon from "@lucide/svelte/icons/plus";

  import {
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { formatDate } from "#lib/admin/format.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let page = $state(1);
  let pageSize = $state(20);

  const pageRows = $derived(
    data.terms.slice((page - 1) * pageSize, page * pageSize)
  );
  const activeFilters = $derived(
    (data.search ? 1 : 0) +
      (data.state === "all" ? 0 : 1) +
      (data.archive === "active" ? 0 : 1)
  );

  const tone = (state: string): StatusTone => {
    if (state === "active") {
      return "active";
    }
    return state === "closed" ? "neutral" : "warning";
  };

</script>

{#snippet codeCell(term: TermRow)}
  <span class="font-medium uppercase tabular-nums">{term.code}</span>
{/snippet}

{#snippet nameCell(term: TermRow)}
  <a
    href={`/admin/terms/${term.id}`}
    class="font-semibold text-foreground underline-offset-4 hover:underline"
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

<div class="grid gap-4">
  <PageHeader
    title="Terms"
    description="Plan the academic terms. One term is active at a time."
    {actions}
  />

  <FilterBar activeCount={activeFilters}>
    <form method="GET" class="flex flex-wrap items-end gap-2">
      <div class="grid gap-1.5">
        <Label for="term-search" class="text-[13px]">Search</Label>
        <Input
          id="term-search"
          name="search"
          value={data.search}
          placeholder="Code or name"
          class="w-52"
        />
      </div>

      <div class="grid gap-1.5">
        <Label for="term-state" class="text-[13px]">State</Label>
        <NativeSelect id="term-state" name="state" value={data.state}>
          <option value="all">All states</option>
          <option value="planned">Planned</option>
          <option value="active">Active</option>
          <option value="closed">Closed</option>
        </NativeSelect>
      </div>

      <div class="grid gap-1.5">
        <Label for="term-archive" class="text-[13px]">Archive</Label>
        <NativeSelect id="term-archive" name="archive" value={data.archive}>
          <option value="active">Active records</option>
          <option value="archived">Archived</option>
          <option value="all">All records</option>
        </NativeSelect>
      </div>

      <Button type="submit" variant="secondary" size="sm">Apply</Button>
      <Button href="/admin/terms" variant="ghost" size="sm">Reset</Button>
    </form>
  </FilterBar>

  <DataTable
    rows={pageRows}
    columns={[
      { cell: codeCell, header: "Code", key: "code" },
      { cell: nameCell, header: "Name", key: "name" },
      { cell: startCell, header: "Start", key: "start" },
      { cell: endCell, header: "End", key: "end" },
      { cell: stateCell, header: "State", key: "state" },
    ]}
    getRowId={(term) => term.id}
    empty={emptyState}
    caption="Terms"
  />

  {#if data.terms.length > 0}
    <DataTablePagination
      bind:page
      bind:pageSize
      total={data.terms.length}
      pageSizes={[10, 20, 50]}
    />
  {/if}

  <p role="status" class="sr-only">
    {data.terms.length} terms match.
  </p>
</div>
