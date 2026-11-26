<script lang="ts">
  import type { MembershipRow } from "@catalyst-v2/core/organizations";

  import {
    Banner,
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
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import { formatCount, formatDate, formatStatus } from "#lib/admin/format.ts";

  import { membershipTone } from "./status-tone.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const filtered = $derived(Boolean(data.search) || Boolean(data.status));

  const statusOptions = buildOptions("All statuses", [
    "pending",
    "active",
    "revoked",
  ]);

  const activeFilters = $derived(
    [data.search, data.status].filter(Boolean).length
  );

  const columns = $derived<DataTableColumn<MembershipRow>[]>([
    { cell: employerCell, header: "Employer", key: "userName", sortable: true },
    {
      cell: companyCell,
      header: "Company",
      key: "companyName",
      sortable: true,
      filterable: true,
    },
    { cell: statusCell, header: "Status", key: "status", sortable: true },
    {
      cell: requestedCell,
      header: "Requested",
      key: "requestedAt",
      sortable: true,
    },
  ]);
</script>

{#snippet employerCell(membership: MembershipRow)}
  <div class="min-w-0">
    <p class="truncate text-sm font-semibold text-foreground">
      {membership.userName}
    </p>
    <p class="truncate font-mono text-[12px] text-muted-foreground">
      {membership.userId}
    </p>
  </div>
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
    <p>Asked {formatDate(membership.requestedAt)}</p>
    {#if membership.decidedAt}
      <p>Decided {formatDate(membership.decidedAt)}</p>
    {/if}
  </div>
{/snippet}

{#snippet mobileCard(membership: MembershipRow)}
  <div class="grid gap-3">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold text-foreground">
          {membership.userName}
        </p>
        <p class="truncate text-[13px] text-muted-foreground">
          {membership.companyName}
        </p>
      </div>
      <StatusBadge
        label={formatStatus(membership.status)}
        tone={membershipTone(membership.status)}
      />
    </div>
    <p class="text-[13px] text-muted-foreground">
      Asked {formatDate(membership.requestedAt)}
    </p>
    {#if membership.reason}
      <p class="text-[13px] leading-5 text-muted-foreground">
        {membership.reason}
      </p>
    {/if}
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={filtered
      ? "No membership matches these filters. Clear the filters to see every membership."
      : "Memberships appear here after an employer asks for company access."}
    title={filtered ? "No membership matches these filters." : "No request waits."}
  />
{/snippet}

<div class="space-y-6">
  <PageHeader
    description="Read the company access of each employer. The Company Auditor decides the access of a person to a company."
    title="Memberships"
  />

  <Banner
    description="The Company Auditor checks each person who acts for a company. The Admin reads this list and does not repeat the decision."
    tone="info"
  />

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="membership-search">Search</Label>
          <Input
            class="w-64"
            id="membership-search"
            name="search"
            placeholder="Employer or company"
            type="search"
            value={data.search}
          />
        </div>
        <div class="grid gap-1.5">
          <Label for="membership-status">Status</Label>
          <FilterSelect
            class="w-44"
            id="membership-status"
            name="status"
            options={statusOptions}
            value={data.status}
          />
        </div>
        <Button type="submit" variant="outline">Apply</Button>
      </form>
    {/snippet}
  </FilterBar>

  <DataTable
    columns={columns}
    empty={emptyState}
    getRowId={(membership) => membership.id}
    mobileCard={mobileCard}
    rows={data.memberships}
  />

  <p class="text-[13px] text-muted-foreground">
    {formatCount(data.memberships.length, "membership")}
  </p>
</div>
