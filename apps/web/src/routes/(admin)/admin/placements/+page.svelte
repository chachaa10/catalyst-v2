<script lang="ts">
  import { afterNavigate, beforeNavigate, goto } from "$app/navigation"
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod";
  import { untrack } from "svelte";

  import {
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    FilterSubmit,
    LiveRegion,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { DataTableColumn, StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js";
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import { formatDate, formatStatus } from "#lib/admin/format.ts";
  import type { PlacementRow } from "@catalyst-v2/core/placements";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  let page = $state(1);
  let pageSize = $state(20);

  const statusTones = {
    active: "active",
    completed: "success",
    ended: "neutral",
  } satisfies Record<string, StatusTone>;

  const placementStatusSchema = z.enum(["active", "completed", "ended"]);

  const toneFor = (status: string) => {
    const parsed = placementStatusSchema.safeParse(status);

    return parsed.success ? statusTones[parsed.data] : "neutral";
  };

  const columns = () => [
    {
      cell: studentCell,
      header: "Student",
      key: "studentCode",
      sortable: true
    },

    {
      cell: companyCell,
      header: "Company",
      key: "companyName",
      sortable: true,
      filterable: true
    },

    {
      cell: adviserCell,
      header: "Adviser",
      key: "adviserName",
      sortable: true,
      filterable: true
    },

    {
      cell: periodCell,
      header: "Period",
      key: "endsAt",
      sortable: true
    },

    {
      cell: statusCell,
      header: "Status",
      key: "status",
      sortable: true
    }
  ] satisfies DataTableColumn<PlacementRow>[];

  const filtered = $derived(data.search !== "" || data.status !== "");
  const countText = $derived(`${data.placements.length} ${data.placements.length === 1 ? "placement" : "placements"}${filtered ? " found" : ""}`);
  let announcement = $state("");

  
  beforeNavigate((navigation) => {
    if (navigation.shallow && navigation.type === "goto") {
      return;
    }

    if (navigation.type === "form") {
      announcement = ""
    }
  })

  
  afterNavigate((navigation) => {
    if (navigation.shallow && navigation.type === "goto") {
      return;
    }

    if (navigation.type !== "form") {
      return
    }

    announcement = `${countText}.`;
  });

  const statusOptions = buildOptions("All states", ["active", "completed", "ended"]);

  const filterForm = createForm(() => ({
    defaultValues: { search: data.search, status: data.status },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();

      if (value.search.trim()) {params.set("search", value.search.trim());}

      if (value.status) {params.set("status", value.status);}

      const query = params.toString();
      await goto(query ? `/admin/placements?${query}` : "/admin/placements");
    },
  }));

  $effect(() => {
    const { search, status } = data;
    untrack(() => {
      filterForm.setFieldValue("search", search);
      filterForm.setFieldValue("status", status);
    });
  });
</script>

{#snippet studentCell(row: PlacementRow)}
  <a
    class="font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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

<svelte:head>
  <title>Placements | Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader title="Placements" description="Review placement records. Open an active placement to change its adviser or end it." />

  <FilterBar activeCount={Number(data.search !== "") + Number(data.status !== "")}>
    {#snippet children()}
      <form
        action="/admin/placements"
        aria-label="Filter placements"
        class="grid w-full min-w-0 gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
        method="get"
        onsubmit={(event) => {
          event.preventDefault();
          void filterForm.handleSubmit();
        }}
      >
        <filterForm.Field name="search">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-2 sm:col-span-2 xl:col-span-1">
          <Label for="placements-search">Search</Label>
          <Input class="h-12 bg-card" id="placements-search" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} placeholder="Student ID or company" type="search" value={field.state.value} />
        </div>
          {/snippet}
        </filterForm.Field>
        <filterForm.Field name="status">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-2">
          <Label for="placements-status">Status</Label>
          <NativeSelect class="w-full bg-card [&_select]:h-12" id="placements-status" name={field.name} onblur={field.handleBlur} onchange={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value}>
            {#each statusOptions as option (option.value)}
              <NativeSelectOption value={option.value}>{option.label}</NativeSelectOption>
            {/each}
          </NativeSelect>
        </div>
          {/snippet}
        </filterForm.Field>
        <div class="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1">
          <FilterSubmit class="h-12" />
          {#if filtered}
            <Button class="h-12" href="/admin/placements" variant="ghost">Clear filters</Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <section aria-labelledby="placements-results" class="grid min-w-0 gap-3">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 class="text-lg font-semibold tracking-tight" id="placements-results">Placement register</h2>
      <p class="text-sm tabular-nums text-muted-foreground">
        {countText}
      </p>
    </div>

    {#if data.placements.length === 0}
      <EmptyState
        description={filtered ? "Change the search or clear the filters to see more records." : "Placements appear here once a student has a placement on record."}
        title={filtered ? "No matching placements" : "No placements yet"}
      />
    {:else}
      <DataTable
        caption="Placement register"
        captionHidden
        columns={columns()}
        getRowId={(row) => row.id}
        rows={data.placements}
        page={page}
        pageSize={pageSize}
      />

      {#if data.placements.length > pageSize}
        <DataTablePagination
          bind:page
          bind:pageSize
          total={data.placements.length}
          pageSizes={[10, 20, 50]}
        />
      {/if}
    {/if}
  </section>

  <LiveRegion message={announcement} />
</div>
