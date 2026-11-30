<script lang="ts">
  import type { MembershipRow } from "@catalyst-v2/core/organizations";

  import {
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    FilterSubmit,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js";
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import { formatDate, formatStatus } from "#lib/admin/format.ts";

  import { membershipTone } from "./status-tone.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let page = $state(1);
  let pageSize = $state(20);

  const filtered = $derived(Boolean(data.search) || Boolean(data.status));

  const statusOptions = buildOptions("All statuses", [
    "pending",
    "active",
    "revoked",
  ]);

  const columns = $derived<DataTableColumn<MembershipRow>[]>([
    { cell: employerCell, header: "Employer", key: "userName", sortable: true },
    {
      cell: companyCell,
      header: "Company",
      key: "companyName",
      sortable: true,
    },
    { cell: statusCell, header: "Status", key: "status", sortable: true },
    {
      cell: requestedCell,
      header: "Dates",
      key: "requestedAt",
      sortable: true,
    },
    { cell: reasonCell, header: "Decision note", key: "reason" },
  ]);
</script>

{#snippet employerCell(membership: MembershipRow)}
  <span class="text-sm font-semibold text-foreground">
    {membership.userName}
  </span>
{/snippet}

{#snippet companyCell(membership: MembershipRow)}
  <span class="text-sm text-foreground">{membership.companyName}</span>
{/snippet}

{#snippet statusCell(membership: MembershipRow)}
  <StatusBadge
    label={formatStatus(membership.status)}
    tone={membershipTone(membership.status)}
  />
{/snippet}

{#snippet requestedCell(membership: MembershipRow)}
  <div class="text-sm text-muted-foreground">
    <p>Requested {formatDate(membership.requestedAt)}</p>
    {#if membership.decidedAt}
      <p>Decided {formatDate(membership.decidedAt)}</p>
    {/if}
  </div>
{/snippet}

{#snippet reasonCell(membership: MembershipRow)}
  <span class="block max-w-72 wrap-anywhere whitespace-normal text-sm text-muted-foreground">
    {membership.reason ?? "No note recorded"}
  </span>
{/snippet}

{#snippet mobileCard(membership: MembershipRow)}
  <div class="grid gap-3">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="wrap-anywhere text-sm font-semibold text-foreground">
          {membership.userName}
        </p>
        <p class="wrap-anywhere text-[13px] text-muted-foreground">
          {membership.companyName}
        </p>
      </div>
      <StatusBadge
        label={formatStatus(membership.status)}
        tone={membershipTone(membership.status)}
      />
    </div>
    <p class="text-[13px] text-muted-foreground">
      Requested {formatDate(membership.requestedAt)}
      {#if membership.decidedAt}
        · Decided {formatDate(membership.decidedAt)}
      {/if}
    </p>
    {#if membership.reason}
      <p class="text-[13px] leading-5 text-muted-foreground">
        {membership.reason}
      </p>
    {/if}
  </div>
{/snippet}

<svelte:head>
  <title>Memberships | Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader title="Memberships" description="View employer access to companies. Company Auditors decide these requests." />

  <FilterBar activeCount={Number(data.search !== "") + Number(data.status !== "")}>
    {#snippet children()}
      <form aria-label="Filter memberships" class="grid w-full min-w-0 gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]" method="get">
        <div class="grid min-w-0 gap-2 sm:col-span-2 xl:col-span-1">
          <Label for="memberships-search">Search</Label>
          <Input class="h-12 bg-card" id="memberships-search" name="search" placeholder="Employer or company" type="search" value={data.search} />
        </div>
        <div class="grid min-w-0 gap-2">
          <Label for="memberships-status">Status</Label>
          <NativeSelect class="w-full bg-card [&_select]:h-12" id="memberships-status" name="status" value={data.status}>
            {#each statusOptions as option (option.value)}
              <NativeSelectOption value={option.value}>{option.label}</NativeSelectOption>
            {/each}
          </NativeSelect>
        </div>
        <div class="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1">
          <FilterSubmit class="h-12" />
          {#if filtered}
            <Button class="h-12" href="/admin/memberships" variant="ghost">Clear filters</Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <section aria-labelledby="memberships-results" class="grid min-w-0 gap-3">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 class="text-lg font-semibold tracking-tight" id="memberships-results">Employer access register</h2>
      <p class="text-sm tabular-nums text-muted-foreground" role="status">
        {data.memberships.length} {data.memberships.length === 1 ? "membership" : "memberships"}{filtered ? " found" : ""}
      </p>
    </div>

    {#if data.memberships.length === 0}
      <EmptyState
        description={filtered ? "Change the search or clear the filters to see more records." : "Memberships appear here when an employer requests access to a company."}
        title={filtered ? "No matching memberships" : "No memberships yet"}
      >
        {#snippet action()}
          {#if filtered}
            <Button class="min-h-11" href="/admin/memberships" variant="outline">Clear filters</Button>
          {/if}
        {/snippet}
      </EmptyState>
    {:else}
      <DataTable
        caption="Employer access register"
        captionHidden
        columns={columns}
        getRowId={(row) => row.id}
        {mobileCard}
        rows={data.memberships}
        {page}
        {pageSize}
      />

      {#if data.memberships.length > pageSize}
        <DataTablePagination
          bind:page
          bind:pageSize
          total={data.memberships.length}
          pageSizes={[10, 20, 50]}
        />
      {/if}
    {/if}
  </section>
</div>
