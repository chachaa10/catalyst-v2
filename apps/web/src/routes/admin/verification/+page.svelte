<script lang="ts">
  import type { VerificationCaseRow } from "@catalyst-v2/core/verification";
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
    FilterSubmit,
    LiveRegion,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js";
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import { formatCount, formatDate, formatStatus, matchCount } from "#lib/admin/format.ts";

  import { caseTone } from "./status-tone.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const cases = $derived(data.cases.ok ? data.cases.value : []);

  const filtered = $derived(Boolean(data.search) || Boolean(data.status));

  const countText = $derived(
    `${data.total} ${data.total === 1 ? "case" : "cases"}${filtered ? " found" : ""}`
  );
  const announcementText = $derived(
    matchCount(data.total, "case")
  );

  const retryHref = $derived(`${page.url.pathname}${page.url.search}`);

  let announcement = $state("");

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
    announcement = data.cases.ok ? announcementText : "";
  });

  // The filter at one page. A changed filter submits no page, so it starts at 1.
  const viewHref = (nextPage: number, size: number) => {
    const params = new URLSearchParams();
    if (data.search) {
      params.set("search", data.search);
    }
    if (data.status) {
      params.set("status", data.status);
    }
    if (size !== 20) {
      params.set("size", String(size));
    }
    if (nextPage > 1) {
      params.set("page", String(nextPage));
    }
    const query = params.toString();
    return query ? `/admin/verification?${query}` : "/admin/verification";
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

  const statusOptions = buildOptions("All states", [
    "draft",
    "submitted",
    "approved",
    "rejected",
    "closed_unapproved",
  ]);

  const filterForm = createForm(() => ({
    defaultValues: {
      search: data.search,
      size: String(data.pageSize),
      status: data.status,
    },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();
      if (value.search.trim()) {params.set("search", value.search.trim());}
      if (value.status) {params.set("status", value.status);}
      if (Number(value.size) !== 20) {params.set("size", value.size);}
      const query = params.toString();
      await goto(query ? `/admin/verification?${query}` : "/admin/verification");
    },
  }));

  $effect(() => {
    const { pageSize, search, status } = data;
    untrack(() => {
      filterForm.setFieldValue("search", search);
      filterForm.setFieldValue("size", String(pageSize));
      filterForm.setFieldValue("status", status);
    });
  });

  const ageLabel = (caseRow: VerificationCaseRow) =>
    formatCount(caseRow.ageDays, "day");

  const columns = $derived<DataTableColumn<VerificationCaseRow>[]>([
    {
      cell: companyCell,
      header: "Company",
      key: "companyName",
      sortable: true,
      filterable: true,
    },
    {
      cell: programCell,
      header: "Program",
      key: "programCode",
      sortable: true,
      filterable: true,
      filterLabel: (value) => value.toUpperCase(),
    },
    {
      cell: termCell,
      header: "Term",
      key: "termCode",
      sortable: true,
      filterable: true,
      filterLabel: (value) => value.toUpperCase(),
    },

    {
      cell: statusCell,
      header: "State",
      key: "status",
      sortable: true
    },

    {
      cell: auditorCell,
      header: "Auditor",
      key: "auditorName",
      sortable: true,
      filterable: true,
    },
    { cell: ageCell, header: "Age", key: "ageDays", sortable: true },
  ]);
</script>

{#snippet companyCell(caseRow: VerificationCaseRow)}
  <a
    class="text-sm font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    href={`/admin/verification/${caseRow.id}`}
  >
    {caseRow.companyName}
  </a>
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

{#snippet mobileCard(caseRow: VerificationCaseRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <a
          class="wrap-anywhere text-sm font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          href={`/admin/verification/${caseRow.id}`}
        >{caseRow.companyName}</a>

        <p
          class="wrap-anywhere text-[13px] text-muted-foreground"
        >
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
  </div>
{/snippet}

<svelte:head>
  <title>Verification cases | Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader title="Verification cases" description="Assign auditors to submitted cases and reopen rejected cases when needed." />

  <FilterBar activeCount={Number(data.search !== "") + Number(data.status !== "")}>
    {#snippet children()}
      <form
        action="/admin/verification"
        aria-label="Filter cases"
        class="grid w-full min-w-0 gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
        method="get"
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
        <div class="grid min-w-0 gap-2 sm:col-span-2 xl:col-span-1">
          <Label for="verification-search">Search</Label>
          <Input class="h-12 bg-card" id="verification-search" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} placeholder="Company, program, or term" type="search" value={field.state.value} />
        </div>
          {/snippet}
        </filterForm.Field>
        <filterForm.Field name="status">
          {#snippet children(field)}
        <div class="grid min-w-0 gap-2">
          <Label for="verification-status">Status</Label>
          <NativeSelect class="w-full bg-card [&_select]:h-12" id="verification-status" name={field.name} onblur={field.handleBlur} onchange={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value}>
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
            <Button class="h-12" href="/admin/verification" variant="ghost">Clear filters</Button>
          {/if}
        </div>
      </form>
    {/snippet}
  </FilterBar>

  <section aria-labelledby="verification-results" class="grid min-w-0 gap-3">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 class="text-lg font-semibold tracking-tight" id="verification-results">Case register</h2>
      {#if data.cases.ok}
        <p class="text-sm tabular-nums text-muted-foreground">
          {countText}
        </p>
      {/if}
    </div>

    {#if !data.cases.ok}
      <Banner
        description={data.cases.failure.message}
        title="The case register did not load"
        tone="error"
      >
        {#snippet action()}
          <Button href={retryHref} size="lg" variant="outline">Try again</Button>
        {/snippet}
      </Banner>
    {:else if data.total === 0}
      <EmptyState
        description={filtered ? "Change the search or clear the filters to see more records." : "Cases appear here after an employer submits a company for verification."}
        title={filtered ? "No matching cases" : "No verification cases yet"}
      />
    {:else}
      <DataTable
        caption="Case register"
        captionHidden
        columns={columns}
        getRowId={(row) => row.id}
        mobileCard={mobileCard}
        page={data.page}
        pageSize={data.pageSize}
        rows={cases}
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
  </section>

  <LiveRegion message={announcement} />
</div>
