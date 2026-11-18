<script lang="ts">
  import type { VerificationCaseRow } from "@catalyst-v2/core/verification";

  import {
    DataTable,
    EmptyState,
    FilterBar,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { formatCount, formatDate, formatStatus } from "#lib/admin/format.ts";

  import { caseTone } from "./status-tone.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const filtered = $derived(Boolean(data.search) || Boolean(data.status));

  const activeFilters = $derived(
    [data.search, data.status].filter(Boolean).length
  );

  const ageLabel = (caseRow: VerificationCaseRow) =>
    formatCount(caseRow.ageDays, "day");

  const columns = $derived<DataTableColumn<VerificationCaseRow>[]>([
    { cell: companyCell, header: "Company", key: "company" },
    { cell: programCell, header: "Program", key: "program" },
    { cell: termCell, header: "Term", key: "term" },
    { cell: statusCell, header: "State", key: "state" },
    { cell: auditorCell, header: "Auditor", key: "auditor" },
    { cell: ageCell, header: "Age", key: "age" },
    { align: "right", cell: actionCell, header: "Action", key: "action" },
  ]);
</script>

{#snippet companyCell(caseRow: VerificationCaseRow)}
  <span class="text-sm font-semibold text-foreground">{caseRow.companyName}</span>
{/snippet}

{#snippet programCell(caseRow: VerificationCaseRow)}
  <span class="text-sm uppercase text-muted-foreground">{caseRow.programCode}</span>
{/snippet}

{#snippet termCell(caseRow: VerificationCaseRow)}
  <span class="text-sm uppercase text-muted-foreground">{caseRow.termCode}</span>
{/snippet}

{#snippet statusCell(caseRow: VerificationCaseRow)}
  <StatusBadge
    label={formatStatus(caseRow.status)}
    tone={caseTone(caseRow.status)}
  />
{/snippet}

{#snippet auditorCell(caseRow: VerificationCaseRow)}
  {#if caseRow.auditorName}
    <span class="text-sm text-foreground">{caseRow.auditorName}</span>
  {:else}
    <span class="text-sm text-muted-foreground">Not assigned</span>
  {/if}
{/snippet}

{#snippet ageCell(caseRow: VerificationCaseRow)}
  <span class="text-sm tabular-nums text-muted-foreground">
    {ageLabel(caseRow)}
  </span>
{/snippet}

{#snippet actionCell(caseRow: VerificationCaseRow)}
  <Button href={`/admin/verification/${caseRow.id}`} size="sm" variant="outline">
    Open
  </Button>
{/snippet}

{#snippet mobileCard(caseRow: VerificationCaseRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold text-foreground">
          {caseRow.companyName}
        </p>
        <p class="truncate text-[13px] text-muted-foreground">
          {caseRow.programCode.toUpperCase()} / {caseRow.termCode.toUpperCase()}
        </p>
      </div>
      <StatusBadge
        label={formatStatus(caseRow.status)}
        tone={caseTone(caseRow.status)}
      />
    </div>
    <p class="text-[13px] text-muted-foreground">
      {caseRow.auditorName ?? "No auditor yet"} / {ageLabel(caseRow)}
    </p>
    <p class="text-[13px] text-muted-foreground">
      Decision: {formatDate(caseRow.decisionDate)}
    </p>
    <Button href={`/admin/verification/${caseRow.id}`} size="sm" variant="outline">
      Open
    </Button>
  </div>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    description={filtered
      ? "No case matches these filters. Clear the filters to see every case."
      : "Cases appear here when the employer submits a company for verification."}
    title={filtered ? "No case matches these filters." : "No case waits."}
  />
{/snippet}

<div class="space-y-6">
  <PageHeader
    description="Assign an auditor to each case and reopen a case the auditor rejected."
    title="Verification cases"
  />

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form class="flex flex-wrap items-end gap-3" method="get" novalidate>
        <div class="grid gap-1.5">
          <Label for="case-search">Search</Label>
          <Input
            class="w-64"
            id="case-search"
            name="search"
            placeholder="Company, program, or term"
            type="search"
            value={data.search}
          />
        </div>
        <div class="grid gap-1.5">
          <Label for="case-status">State</Label>
          <NativeSelect class="w-48" id="case-status" name="status" value={data.status}>
            <option value="">All states</option>
            <option value="draft">Draft</option>
            <option value="submitted">Submitted</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="closed_unapproved">Closed unapproved</option>
          </NativeSelect>
        </div>
        <Button size="sm" type="submit" variant="outline">Apply</Button>
      </form>
    {/snippet}
  </FilterBar>

  <DataTable
    columns={columns}
    empty={emptyState}
    getRowId={(caseRow) => caseRow.id}
    mobileCard={mobileCard}
    rows={data.cases}
  />

  <p class="text-[13px] text-muted-foreground">
    {formatCount(data.cases.length, "case")}
  </p>
</div>
