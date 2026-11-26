<script lang="ts">
  import type { CompanyRow } from "@catalyst-v2/core/organizations";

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
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import { formatDate, formatStatus } from "#lib/admin/format.ts";

  import { companyTone } from "./status-tone.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const filtered = $derived(Boolean(data.search) || Boolean(data.status));

  const activeFilters = $derived(
    [data.search, data.status].filter(Boolean).length
  );

  const statusOptions = buildOptions("All statuses", [
    "pending",
    "approved",
    "rejected",
    "suspended",
  ]);

  const columns = $derived<DataTableColumn<CompanyRow>[]>([
    { cell: nameCell, header: "Company", key: "name", sortable: true },
    { cell: statusCell, header: "Status", key: "status", sortable: true },
    {
      cell: accreditationCell,
      header: "Accreditation",
      key: "accreditation",
      sortable: true,
      filterable: true,
      filterLabel: formatStatus,
    },
    { cell: moaCell, header: "MOA end", key: "moaEndsAt", sortable: true },
    {
      align: "right",
      cell: membersCell,
      header: "Members",
      key: "members",
      sortable: true,
    },
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]);
</script>

{#snippet nameCell(company: CompanyRow)}
  <div class="min-w-0">
    <p class="truncate text-sm font-semibold text-foreground">
      {company.name}
    </p>
    <p class="truncate text-[13px] text-muted-foreground">{company.industry}</p>
  </div>
{/snippet}

{#snippet statusCell(company: CompanyRow)}
  <StatusBadge
    label={formatStatus(company.status)}
    tone={companyTone(company.status)}
  />
{/snippet}

{#snippet accreditationCell(company: CompanyRow)}
  <span class="text-sm text-muted-foreground">
    {company.accreditation ?? "Not set"}
  </span>
{/snippet}

{#snippet moaCell(company: CompanyRow)}
  <div class="text-sm text-muted-foreground">
    <p>{company.moaEndsAt ? formatDate(company.moaEndsAt) : "No MOA"}</p>
    {#if company.moaStatus}
      <p class="text-[13px]">{formatStatus(company.moaStatus)}</p>
    {/if}
  </div>
{/snippet}

{#snippet membersCell(company: CompanyRow)}
  <span class="text-sm tabular-nums">{company.members}</span>
{/snippet}

{#snippet actionCell(company: CompanyRow)}
  <Button href={`/admin/companies/${company.id}`} size="sm" variant="outline">
    Open
  </Button>
{/snippet}

{#snippet mobileCard(company: CompanyRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold text-foreground">
          {company.name}
        </p>
        <p class="truncate text-[13px] text-muted-foreground">
          {company.industry}
        </p>
      </div>
      <StatusBadge
        label={formatStatus(company.status)}
        tone={companyTone(company.status)}
      />
    </div>
    <p class="text-[13px] text-muted-foreground">
      MOA: {company.moaEndsAt ? formatDate(company.moaEndsAt) : "No MOA"}
    </p>
    <Button href={`/admin/companies/${company.id}`} size="sm" variant="outline">
      Open
    </Button>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={filtered
      ? "No company matches these filters. Clear the filters to see every company."
      : "Companies appear here after an employer submits an account."}
    title={filtered ? "No company matches these filters." : "No company yet."}
  />
{/snippet}

<div class="space-y-6">
  <PageHeader
    description="Review the partner companies and their account state."
    title="Companies"
  />

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="company-search">Search</Label>
          <Input
            class="w-64"
            id="company-search"
            name="search"
            placeholder="Company or industry"
            type="search"
            value={data.search}
          />
        </div>
        <div class="grid gap-1.5">
          <Label for="company-status">Status</Label>
          <FilterSelect
            class="w-44"
            id="company-status"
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
    getRowId={(company) => company.id}
    mobileCard={mobileCard}
    rows={data.companies}
  />

  <p class="text-[13px] text-muted-foreground">
    {data.companies.length}
    {data.companies.length === 1 ? " company" : " companies"}
  </p>
</div>
