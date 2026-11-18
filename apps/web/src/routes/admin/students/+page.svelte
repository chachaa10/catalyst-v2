<script lang="ts">
  import type { StudentRow } from "@catalyst-v2/core/students"
  import { enhance } from "$app/forms"

  import {
    Banner,
    ConfirmDialog,
    DataTable,
    DataTablePagination,
    EmptyState,
    FilterBar,
    PageHeader,
    SearchInput,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type {
    DataTableColumn,
    StatusTone,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import { feedback, fill } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  let query = $state("")
  let program = $state("all")
  let account = $state("all")
  let selectedIds = $state<string[]>([])
  let page = $state(1)
  let pageSize = $state(20)
  let createOpen = $state(false)
  let createForm = $state<HTMLFormElement>()

  const accounts = ["active", "deactivated", "none"] as const

  const programOptions = $derived([
    ...new Set(data.rows.map((row) => row.programCode)),
  ])

  const rows = $derived.by(() => {
    const term = query.trim().toLowerCase()
    return data.rows.filter((row) => {
      const matchesQuery =
        term === "" ||
        [row.name, row.studentId, row.email, row.programCode, row.sectionCode]
          .join(" ")
          .toLowerCase()
          .includes(term)
      return (
        matchesQuery &&
        (program === "all" || row.programCode === program) &&
        (account === "all" || row.accountState === account)
      )
    })
  })

  const lastPage = $derived(Math.max(1, Math.ceil(rows.length / pageSize)))

  const visible = $derived.by(() => {
    const current = Math.min(page, lastPage)
    return rows.slice((current - 1) * pageSize, current * pageSize)
  })

  const activeFilters = $derived(
    (query.trim() === "" ? 0 : 1) +
      (program === "all" ? 0 : 1) +
      (account === "all" ? 0 : 1)
  )

  const canCreateAccount = $derived(
    data.canCreateAccount && selectedIds.length > 0
  )

  const batch = $derived(form && "batch" in form ? form.batch : null)
  const failure = $derived(form && "message" in form ? form.message : null)

  const batchMessage = $derived.by(() => {
    if (!batch) {
      return null
    }
    const parts = [`${batch.created} of ${batch.total} accounts created.`]
    if (batch.withoutEmail > 0) {
      parts.push(`${batch.withoutEmail} rows hold no email.`)
    }
    const holds = batch.skipped - batch.withoutEmail
    if (holds > 0) {
      parts.push(`${holds} rows hold an account already.`)
    }
    if (batch.skipped > 0) {
      parts.push("[View the rows]")
    }
    return parts.join(" ")
  })

  const announcement = $derived.by(() => {
    if (data.flash) {
      return feedback.saveStudent.announce
    }
    if (batch) {
      return feedback.createAccounts.announce
    }
    if (failure) {
      return fill(feedback.createAccounts.failure, { reason: failure })
    }
    if (selectedIds.length > 0) {
      return `${selectedIds.length} selected.`
    }
    return `${rows.length} students match.`
  })

  const reset = () => {
    query = ""
    program = "all"
    account = "all"
    page = 1
  }

  const statusOf = (state: string) =>
    state.charAt(0).toUpperCase() + state.slice(1)

  const accountTone = (state: string): StatusTone => {
    if (state === "active") {
      return "success"
    }
    if (state === "deactivated") {
      return "danger"
    }
    return "attention"
  }

  const placementTone = (state: string): StatusTone => {
    if (state === "active") {
      return "active"
    }
    if (state === "completed") {
      return "success"
    }
    if (state === "ended") {
      return "neutral"
    }
    return "warning"
  }

  const confirmCreate = () => {
    createForm?.requestSubmit()
    selectedIds = []
  }
</script>

{#snippet idCell(row: StudentRow)}
  <span class="tabular-nums">{row.studentId}</span>
{/snippet}

{#snippet programCell(row: StudentRow)}
  {row.programCode}
{/snippet}

{#snippet nameCell(row: StudentRow)}
  <div class="min-w-0">
    <a
      href={`/admin/students/${row.id}`}
      class="font-medium text-foreground underline-offset-[3px] hover:underline"
    >
      {row.name}
    </a>
    <p class="text-[13px] text-muted-foreground">{row.email || "No email"}</p>
  </div>
{/snippet}

{#snippet sectionCell(row: StudentRow)}
  <div class="min-w-0">
    <p>{row.sectionCode}</p>
    <p class="text-[13px] text-muted-foreground">
      {row.sectionCourse || "No section course"}
    </p>
  </div>
{/snippet}

{#snippet placementCell(row: StudentRow)}
  <StatusBadge
    label={statusOf(row.placementState)}
    tone={placementTone(row.placementState)}
  />
{/snippet}

{#snippet accountCell(row: StudentRow)}
  <StatusBadge
    label={statusOf(row.accountState)}
    tone={accountTone(row.accountState)}
  />
{/snippet}

{#snippet actionCell(row: StudentRow)}
  <Button href={`/admin/students/${row.id}`} variant="ghost" size="sm">
    View
  </Button>
{/snippet}

{#snippet bulkActions(ids: string[])}
  <form
    bind:this={createForm}
    method="post"
    action="?/createAccounts"
    use:enhance
    class="contents"
  >
    {#each ids as id (id)}
      <input type="hidden" name="profileIds" value={id} />
    {/each}
    <Button
      type="button"
      size="sm"
      disabled={!canCreateAccount}
      onclick={() => (createOpen = true)}
    >
      Create accounts
    </Button>
  </form>
{/snippet}

{#snippet emptyState()}
  <EmptyState
    title={data.rows.length === 0
      ? "No student yet. Import a class."
      : "No student matches these filters."}
    description={data.rows.length === 0
      ? "The import writes the class from the CSV file."
      : "Change the search or the filters to see other records."}
  >
    {#snippet action()}
      {#if data.rows.length === 0}
        <Button href="/admin/students/import">Import students</Button>
      {:else}
        <Button variant="secondary" onclick={reset}>Clear the filters</Button>
      {/if}
    {/snippet}
  </EmptyState>
{/snippet}

{#snippet mobileCard(row: StudentRow)}
  <div class="grid gap-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <a
          href={`/admin/students/${row.id}`}
          class="font-semibold text-foreground underline-offset-[3px] hover:underline"
        >
          {row.name}
        </a>
        <p class="text-[13px] text-muted-foreground">{row.studentId}</p>
      </div>
      <StatusBadge
        label={statusOf(row.accountState)}
        tone={accountTone(row.accountState)}
      />
    </div>
    <p class="text-[13px] text-muted-foreground">
      {row.programCode} · {row.sectionCode}
    </p>
  </div>
{/snippet}

<div class="space-y-6">
  <PageHeader
    title="Students"
    description="One list holds every student record and its account state."
  >
    {#snippet actions()}
      {#if data.canImport}
        <Button href="/admin/students/import" variant="secondary">
          Import students
        </Button>
      {/if}
      <Button href="/admin/students/new">Create student</Button>
    {/snippet}
  </PageHeader>

  {#if data.flash}
    <Banner tone="success" description={feedback.saveStudent.success} />
  {/if}
  {#if batchMessage}
    <Banner tone="success" description={batchMessage} />
  {/if}
  {#if failure}
    <Banner
      tone="error"
      description={fill(feedback.createAccounts.failure, { reason: failure })}
    />
  {/if}

  <p role="status" class="sr-only">{announcement}</p>

  {#if data.rows.length === 0}
    {@render emptyState()}
  {:else}
    <FilterBar
      activeCount={activeFilters}
      onClear={() => {
        reset()
      }}
    >
      <SearchInput
        bind:value={query}
        label="Search the students"
        placeholder="Name, student ID, program, or section"
        class="w-full sm:max-w-xs"
      />
      <NativeSelect
        aria-label="Filter by program"
        bind:value={program}
        class="w-full sm:w-44"
      >
        <option value="all">All programs</option>
        {#each programOptions as option (option)}
          <option value={option}>{option}</option>
        {/each}
      </NativeSelect>
      <NativeSelect
        aria-label="Filter by account"
        bind:value={account}
        class="w-full sm:w-40"
      >
        <option value="all">All accounts</option>
        {#each accounts as option (option)}
          <option value={option}>{statusOf(option)}</option>
        {/each}
      </NativeSelect>
    </FilterBar>

    <DataTable
      rows={visible}
      columns={[
        { key: "studentId", header: "Student ID", cell: idCell },
        { key: "name", header: "Name", cell: nameCell },
        { key: "program", header: "Program", cell: programCell },
        { key: "section", header: "Section", cell: sectionCell },
        { key: "placement", header: "Placement", cell: placementCell },
        { key: "account", header: "Account", cell: accountCell },
        { key: "actions", header: "Action", cell: actionCell },
      ] satisfies DataTableColumn<StudentRow>[]}
      getRowId={(row) => row.id}
      selectable={data.canCreateAccount}
      bind:selectedIds
      {bulkActions}
      mobileCard={mobileCard}
      empty={emptyState}
    />

    <DataTablePagination
      bind:page
      bind:pageSize
      total={rows.length}
      onPageChange={() => (selectedIds = [])}
    />
  {/if}

  <ConfirmDialog
    bind:open={createOpen}
    title={`Create ${selectedIds.length} accounts?`}
    description="Each selected student gets one account. The mail holds the sign-in link, the student ID, and the temporary password. The first sign-in changes the password."
    confirmLabel="Create accounts"
    reason="none"
    onConfirm={confirmCreate}
  />
</div>
