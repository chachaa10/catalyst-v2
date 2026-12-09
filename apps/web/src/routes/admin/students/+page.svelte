<script lang="ts">
  import type { StudentRow } from "@catalyst-v2/core/students";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import UploadIcon from "@lucide/svelte/icons/upload";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import {
    ConfirmDialog,
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterSelect,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn, StatusTone } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import { formatCount } from "#lib/admin/format.ts";
  import { fillCounts } from "#lib/feedback/counts.ts";
  import { feedback } from "#lib/feedback/register.ts";

  import { createAccounts, rosterOptions } from "./roster-query.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const client = useQueryClient();
  const options = $derived(rosterOptions(data.scope, data.rows));
  const query = createQuery(() => options);

  let queryText = $state("");
  let program = $state("all");
  let account = $state("all");
  let section = $state("");
  let placement = $state("");
  let selectedIds = $state<string[]>([]);
  let page = $state(1);
  let pageSize = $state(20);
  let createOpen = $state(false);
  let status = $state("");
  let createFormElement = $state<HTMLFormElement | null>(null);
  let formElement: HTMLFormElement | undefined;

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;
    createFormElement = element;

    return () => {
      formElement = undefined;
      createFormElement = null;
    };
  };

  const accounts = ["active", "deactivated", "none"] as const;

  const programOptions = $derived([...new Set(data.rows.map((row) => row.programCode))]);

  const programChoices = $derived([
    { label: "All programs", value: "all" },
    ...programOptions.map((option) => ({ label: option, value: option })),
  ]);

  const sectionChoices = $derived([
    { label: "All sections", value: "" },
    ...[
      ...new Set(
        data.rows
          .filter((row) => program === "all" || row.programCode === program)
          .map((row) => row.sectionCode)
      ),
    ]
      .toSorted()
      .map((value) => ({ label: value, value })),
  ]);

  const changeProgram = (next: string) => {
    program = next;
    section = "";
  };

  const placementChoices = $derived([
    { label: "All placements", value: "" },
    ...[...new Set(data.rows.map((row) => row.placementState))]
      .toSorted()
      .map((value) => ({ label: statusOf(value), value })),
  ]);

  const accountChoices = $derived([
    { label: "All accounts", value: "all" },
    ...accounts.map((option) => ({ label: statusOf(option), value: option })),
  ]);

  const allRows = $derived(query.data ?? data.rows);

  const rows = $derived.by(() => {
    const term = queryText.trim().toLowerCase();

    return allRows.filter((row) => {
      const matchesQuery =
        term === "" ||
        [row.name, row.studentId, row.email, row.programCode, row.sectionCode]
          .join(" ")
          .toLowerCase()
          .includes(term);

      return (
        matchesQuery &&
        (program === "all" || row.programCode === program) &&
        (!section || row.sectionCode === section) &&
        (!placement || row.placementState === placement) &&
        (account === "all" || row.accountState === account)
      );
    });
  });

  const lastPage = $derived(Math.max(1, Math.ceil(rows.length / pageSize)));

  const activeFilters = $derived(
    (queryText.trim() === "" ? 0 : 1) +
      (program === "all" ? 0 : 1) +
      (account === "all" ? 0 : 1) +
      Number(Boolean(section)) +
      Number(Boolean(placement))
  );

  const batch = $derived(form && "batch" in form ? form.batch : null);
  const notice = $derived(form && "notice" in form ? form.notice : null);
  const failure = $derived(form && "message" in form ? form.message : null);

  const announcement = $derived.by(() => {
    if (selectedIds.length > 0) {
      return fillCounts(feedback.selectRows.announce, [selectedIds.length]);
    }

    if (activeFilters === 0) {
      return "";
    }

    return rows.length === 1
      ? "1 student matches."
      : fillCounts(feedback.filterStudents.announce, [rows.length]);
  });

  const resetPage = () => {
    page = 1;
    selectedIds = [];
  };

  const reset = () => {
    queryText = "";
    program = "all";
    account = "all";
    section = "";
    placement = "";
    resetPage();
  };

  const statusOf = (state: string) =>
    state === "none"
      ? "No account"
      : state.replaceAll("_", " ").replace(/^./u, (initial) => initial.toUpperCase());

  const accountTone = (state: string) => {
    if (state === "active") {
      return "active" satisfies StatusTone;
    }

    if (state === "deactivated") {
      return "danger" satisfies StatusTone;
    }

    return "attention" satisfies StatusTone;
  };

  const placementTone = (state: string) => {
    if (state === "active") {
      return "active" satisfies StatusTone;
    }

    if (state === "completed") {
      return "success" satisfies StatusTone;
    }

    if (state === "ended") {
      return "neutral" satisfies StatusTone;
    }

    return "warning" satisfies StatusTone;
  };

  const profileIds: string[] = [];
  const accountDefaults = { profileIds } satisfies { profileIds: string[] };

  const accountsForm = createForm(() => ({
    defaultValues: accountDefaults,
    onSubmit: async () => {
      if (selectedIds.length === 0) {
        return;
      }

      status = "Creating accounts…";
      const result = await createAccounts(client, options, selectedIds);

      if (!result.ok) {
        status = "";

        return;
      }

      status =
        "data" in result && result.data?.["unchanged"] === true
          ? "No accounts created."
          : "";
      selectedIds = [];
    },
  }));

  const isCreating = accountsForm.useSelector((state) => state.isSubmitting);

  const confirmCreate = async () => {
    if (!createFormElement || isCreating.current || selectedIds.length === 0) {
      return;
    }

    await accountsForm.handleSubmit();
  };

  const toggleMobileRow = (id: string, checked: boolean | "indeterminate") => {
    selectedIds =
      checked === true
        ? [...new Set([...selectedIds, id])]
        : selectedIds.filter((value) => value !== id);
  };
</script>

{#snippet idCell(row: StudentRow)}
  <span class="tabular-nums">{row.studentId}</span>
{/snippet}

{#snippet programCell(row: StudentRow)}
  {row.programCode}
{/snippet}

{#snippet nameCell(row: StudentRow)}
  <div class="min-w-0">
    <a href={`/admin/students/${row.id}`} class="inline-flex min-h-11 items-center rounded-sm font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      {row.name}
    </a>
    <p class="text-sm break-all text-muted-foreground">{row.email || "No email"}</p>
  </div>
{/snippet}

{#snippet sectionCell(row: StudentRow)}
  <div class="min-w-0">
    <p>{row.sectionCode}</p>
    <p class="text-[13px] text-muted-foreground">{row.sectionCourse || "No section course"}</p>
  </div>
{/snippet}

{#snippet placementCell(row: StudentRow)}
  <StatusBadge label={statusOf(row.placementState)} tone={placementTone(row.placementState)} />
{/snippet}

{#snippet accountCell(row: StudentRow)}
  <StatusBadge label={statusOf(row.accountState)} tone={accountTone(row.accountState)} />
{/snippet}

{#snippet bulkActions(ids: string[])}
  <form
    bind:this={createFormElement}
    method="post"
    action="?/createAccounts"
    novalidate
    class="contents"
    {@attach rememberForm}
    onsubmit={(event) => {
      event.preventDefault();
      if (!isCreating.current) {
        void accountsForm.handleSubmit();
      }
    }}
  >
    <accountsForm.Field name="profileIds">
      {#snippet children(field)}
        {#each ids as id (id)}
          <input name={field.name} type="hidden" value={id} />
        {/each}
      {/snippet}
    </accountsForm.Field>
    <Button
      type="button"
      size="sm"
      class="min-h-11"
      disabled={isCreating.current || !data.canCreateAccount}
      onclick={() => (createOpen = true)}
    >
      {isCreating.current ? "Creating accounts…" : "Create accounts"}
    </Button>
  </form>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    title={data.rows.length === 0 ? "No student records" : "No students match these filters"}
    description={data.rows.length === 0
      ? (data.canImport ? "Create a student record or import a class from a CSV file." : "Create a student record to start the roster.")
      : "Try a different search or clear the filters."}
    class="border-0 bg-transparent"
  >
    {#snippet action()}
      {#if activeFilters > 0}
        <Button variant="outline" class="min-h-11" onclick={reset}>Clear filters</Button>
      {/if}
    {/snippet}
  </EmptyState>
{/snippet}

{#snippet mobileCard(row: StudentRow)}
  <div class="grid gap-3">
    {@render nameCell(row)}
    <dl class="grid grid-cols-2 gap-3 text-sm">
      <div><dt class="text-muted-foreground">Student ID</dt><dd>{@render idCell(row)}</dd></div>
      <div>
        <dt class="text-muted-foreground">Program / section</dt>
        <dd class="wrap-break-word">{row.programCode} · {row.sectionCode}</dd>
        {#if row.sectionCourse}<dd class="wrap-break-word">{row.sectionCourse}</dd>{/if}
      </div>
      <div><dt class="mb-1 text-muted-foreground">Placement</dt><dd>{@render placementCell(row)}</dd></div>
      <div><dt class="mb-1 text-muted-foreground">Account</dt><dd>{@render accountCell(row)}</dd></div>
    </dl>
    {#if data.canCreateAccount}
      <Label class="flex min-h-11 items-center gap-3 border-t border-border pt-2">
        <Checkbox checked={selectedIds.includes(row.id)} onCheckedChange={(checked) => toggleMobileRow(row.id, checked)} />
        Select {row.name}
      </Label>
    {/if}
  </div>
{/snippet}

{#snippet filter(id: string, label: string, value: string, options: { label: string; value: string }[], change: (next: string) => void)}
  <div class="grid min-w-0 gap-1.5">
    <Label for={id}>{label}</Label>
    <FilterSelect {id} {options} {value} class="h-12" onValueChange={(next) => {
      change(next);
      resetPage();
    }} />
  </div>
{/snippet}

<div class="space-y-6">
  <PageHeader
    title="Students"
    description="Find student records, check enrollment and placement, and create sign-in accounts."
  >
    {#snippet actions()}
      {#if data.canImport}
        <Button href="/admin/students/import" variant="outline" class="min-h-11">
          <UploadIcon class="size-4" aria-hidden="true" /> Import students
        </Button>
      {/if}
      <Button href="/admin/students/new" class="min-h-11">
        <PlusIcon class="size-4" aria-hidden="true" /> Create student
      </Button>
    {/snippet}
  </PageHeader>

  <ActionFeedback message={failure} notice={notice ?? data.flash} />
  <p role="status" class="sr-only">{announcement}</p>
  <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>

  {#if batch && batch.mailed < batch.created}
    <ActionFeedback
      notice={{
        text: `${batch.mailed} of ${batch.created} new accounts received an email. The accounts were still created.`,
        tone: "warning",
      }}
      title="Some sign-in emails were not sent"
    />
  {/if}

  {#if query.isRefetchError}
    <p class="text-sm text-destructive" role="alert">The roster could not refresh. Reopen Students.</p>
  {/if}

  <section aria-labelledby="student-roster-title" class="min-w-0 rounded-xl border border-border bg-card text-card-foreground">
    <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
      <h2 id="student-roster-title" class="font-semibold">Student roster</h2>
      <p class="text-sm tabular-nums text-muted-foreground">
        {rows.length}{activeFilters > 0 ? ` of ${allRows.length}` : ""} {allRows.length === 1 ? "student" : "students"}
      </p>
    </div>
    {#if allRows.length === 0}
      {@render emptyState()}
    {:else}
      <div class="grid grid-cols-2 gap-3 border-b border-border bg-muted/50 p-4 sm:px-5 xl:grid-cols-6">
        <div class="col-span-2 grid min-w-0 gap-1.5">
          <Label for="roster-search">Search students</Label>
          <Input id="roster-search" type="search" placeholder="Name, ID, email, program, or section" class="h-12" bind:value={() => queryText, (value) => {
            queryText = value;
            resetPage();
          }} />
        </div>
        {@render filter("roster-program", "Program", program, programChoices, changeProgram)}
        {@render filter("roster-section", "Section", section, sectionChoices, (value) => (section = value))}
        {@render filter("roster-placement", "Placement", placement, placementChoices, (value) => (placement = value))}
        {@render filter("roster-account", "Account", account, accountChoices, (value) => (account = value))}
        {#if activeFilters > 0 && rows.length > 0}
          <div class="col-span-full"><Button variant="ghost" class="min-h-11" onclick={reset}>Clear filters</Button></div>
        {/if}
      </div>

      <DataTable
        rows={rows}
        frame={false}
        class="gap-0 p-2 [&_[data-slot=table-head]]:h-11 [&_[data-slot=table-head]]:bg-muted/60 [&_[data-slot=table-cell]]:py-1.5 [&_[data-slot=table-body]_tr:focus-within]:bg-muted/50 [&_[data-slot=table]_button[role=checkbox]]:size-6"
        page={Math.min(page, lastPage)}
        {pageSize}
        columns={[
          { key: "name", header: "Student", cell: nameCell, sortable: true, class: "min-w-36 whitespace-normal" },
          { key: "studentId", header: "Student ID", cell: idCell, sortable: true },
          { key: "programCode", header: "Program", cell: programCell, sortable: true },
          { key: "sectionCode", header: "Section", cell: sectionCell, sortable: true, class: "whitespace-normal" },
          { key: "placementState", header: "Placement", cell: placementCell, sortable: true },
          { key: "accountState", header: "Account", cell: accountCell, sortable: true },
        ] satisfies DataTableColumn<StudentRow>[]}
        getRowId={(row) => row.id}
        selectable={data.canCreateAccount}
        bind:selectedIds
        {bulkActions}
        mobileCard={mobileCard}
        empty={emptyState}
      />

      {#if rows.length > 0}
        <DataTablePagination
          class="rounded-none rounded-b-xl border-0 border-t px-4 [&_button]:min-h-11 [&_button]:min-w-11 [&_select]:min-h-11"
          bind:page
          bind:pageSize
          total={rows.length}
          onPageChange={() => (selectedIds = [])}
        />
      {/if}
    {/if}
  </section>

  <ConfirmDialog
    bind:open={createOpen}
    title={`Create ${formatCount(selectedIds.length, "account")}?`}
    description="Each selected student gets one account. The mail holds the sign-in link, the student ID, and the temporary password. The first sign-in changes the password."
    confirmLabel="Create accounts"
    reason="none"
    onConfirm={confirmCreate}
  />
</div>
