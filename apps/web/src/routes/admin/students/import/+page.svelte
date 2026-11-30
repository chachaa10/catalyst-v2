<script lang="ts">
  import { csvColumns, importCsvSchema } from "@catalyst-v2/core/students/contract"
  import type { ImportRowResult } from "@catalyst-v2/core/students/contract"
  import { tick, untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    DataTable,
    EmptyState,
    FileUpload,
    FormActions,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type {
    DataTableColumn,
    StatusTone,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { rosterChecks } from "#lib/admin/roster-checks.ts"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import { fillCounts } from "#lib/feedback/counts.ts"
  import { feedback } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, {
      validationMethod: "onblur",
      validators: zod4Client(importCsvSchema),
    })
  )
  const { form: fields, enhance, submitting } = superform

  let file = $state<File | null>(null)
  // The chosen file text. The screen keeps it apart from the superforms store,
  // so a later step still holds the same file after a server response.
  let csvText = $state("")
  let saveForm = $state<HTMLFormElement | null>(null)

  const preview = $derived(form && "preview" in form ? form.preview : null)
  const saved = $derived(form && "result" in form ? form.result : null)
  const notice = $derived(form && "notice" in form ? form.notice : null)

  const step = $derived.by(() => {
    if (saved) {
      return 3
    }
    if (preview) {
      return 2
    }
    return 1
  })

  const steps = [
    { label: "Choose a file", number: 1 },
    { label: "Preview the rows", number: 2 },
    { label: "Result", number: 3 },
  ] as const

  const rowsInFile = $derived(
    csvText.trim() === ""
      ? 0
      : Math.max(0, csvText.trim().split(/\r?\n/u).length - 1)
  )

  const loadedMessage = $derived(
    rowsInFile === 0
      ? null
      : fillCounts(feedback.uploadCsv.success, [rowsInFile])
  )

  const announcement = $derived.by(() => {
    if (form?.announce) {
      return form.announce
    }
    if (rowsInFile === 0) {
      return feedback.importStudents.announce
    }
    return fillCounts(feedback.uploadCsv.announce, [rowsInFile])
  })

  const rows = $derived<ImportRowResult[]>(
    saved ? saved.rows : (preview?.rows ?? [])
  )

  // The same checks serve the preview and the commit, so a failed row keeps
  // its reason after the commit writes the valid rows.
  const checks = $derived(rosterChecks(rows))
  const committed = $derived(saved !== null)

  /** The page shows the committed rows, so the save answers next to them. */
  let savedNote = $state(false)

  /** The note clears after three seconds. A new file clears it sooner. */
  $effect(() => {
    if (!committed) {
      savedNote = false
      return
    }
    savedNote = true
    const timer = setTimeout(() => {
      savedNote = false
    }, 3000)
    return () => {
      clearTimeout(timer)
    }
  })

  const statusTone = (status: string): StatusTone => {
    if (status === "created" || status === "updated") {
      return "success"
    }
    if (status === "skipped") {
      return "attention"
    }
    return "danger"
  }

  const loadFile = async (next: File | null) => {
    savedNote = false
    if (!next) {
      csvText = ""
      $fields.csv = ""
      return
    }
    csvText = await next.text()
    $fields.csv = csvText
  }

  /**
   * Save the valid rows. The store holds the chosen file again, so the client
   * check passes and the commit reads the same file as the preview.
   */
  const saveRows = async () => {
    $fields.csv = csvText
    await tick()
    saveForm?.requestSubmit()
  }

  const downloadTemplate = () => {
    const blob = new Blob([`${csvColumns.join(",")}\n`], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "student-import-template.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  const columns = (): DataTableColumn<ImportRowResult>[] => [
    {
      key: "line",
      header: "Row",
      class: "tabular-nums",
      cell: lineCell,
      sortable: true,
    },
    {
      key: "studentId",
      header: "Student ID",
      class: "tabular-nums",
      cell: studentIdCell,
      sortable: true,
    },
    {
      key: "status",
      header: "State",
      cell: stateCell,
      sortable: true,
      filterable: true,
      filterLabel: (value) => value.charAt(0).toUpperCase() + value.slice(1),
    },
    { key: "error", header: "Error", cell: errorCell, class: "whitespace-normal" },
  ]
</script>

{#snippet lineCell(row: ImportRowResult)}
  {row.line}
{/snippet}

{#snippet studentIdCell(row: ImportRowResult)}
  {row.studentId}
{/snippet}

{#snippet stateCell(row: ImportRowResult)}
  <StatusBadge
    label={row.status.charAt(0).toUpperCase() + row.status.slice(1)}
    tone={statusTone(row.status)}
  />
{/snippet}

{#snippet errorCell(row: ImportRowResult)}
  <span class="text-[13px] text-muted-foreground">
    {row.errors.join(" ") || "No error."}
  </span>
{/snippet}

<div class="grid gap-6">
  <PageHeader
    title="Import students"
    description={`The file holds ${csvColumns.length} columns. The import writes records and enrollments, not sign-in accounts.`}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/students" variant="ghost" class="min-h-11 w-fit -ml-3">
        Back to students
      </Button>
    {/snippet}
    {#snippet actions()}
      <Button variant="secondary" onclick={downloadTemplate}>
        Download the template
      </Button>
    {/snippet}
  </PageHeader>

  <ol aria-label="Import steps" class="flex flex-wrap items-center gap-2">
    {#each steps as item (item.number)}
      {@const done = step > item.number}
      {@const current = step === item.number}
      <li
        aria-current={current ? "step" : undefined}
        class={[
          "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
          current
            ? "border-primary bg-primary-soft text-primary-ink"
            : "border-border text-muted-foreground",
        ].join(" ")}
      >
        <span
          class={[
            "grid size-5 place-items-center rounded-full text-[12px] font-semibold tabular-nums",
            current || done
              ? "bg-primary text-primary-foreground"
              : "bg-muted",
          ].join(" ")}
        >
          {done ? "✓" : item.number}
        </span>
        {item.label}
      </li>
      {#if item.number < steps.length}
        <li aria-hidden="true" class="hidden text-muted-foreground sm:block">/</li>
      {/if}
    {/each}
  </ol>

  <ActionFeedback notice={notice?.tone === "error" ? notice : null} />

  {#if loadedMessage}
    <p class="text-sm text-muted-foreground">{loadedMessage}</p>
  {/if}

  <form method="post" action="?/preview" use:enhance class="grid gap-6">
    <input type="hidden" name="csv" value={csvText} />

    <section
      class="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"
      aria-labelledby="step-one"
    >
      <div class="grid gap-1">
        <h2 id="step-one" class="text-lg font-semibold text-foreground">
          Step 1: Choose a file
        </h2>
        <p class="text-sm text-muted-foreground">
          CSV only, up to 5 MB. The first row holds the column names.
        </p>
      </div>

      <FileUpload
        accept=".csv,text/csv"
        description="The file holds the nine columns in the template."
        id="student-csv"
        label="CSV file"
        maxSizeMb={5}
        name=""
        onSelect={(next) => void loadFile(next)}
        bind:value={file}
      />
    </section>

    <FormActions>
      <Button href="/admin/students" variant="secondary">Cancel</Button>
      <div class="grid gap-1.5">
        <Button type="submit" disabled={$submitting || csvText.trim() === ""}>
          Preview the rows
        </Button>
        {#if csvText.trim() === ""}
          <p class="text-[13px] text-muted-foreground sm:text-right">
            Choose a CSV file to preview the rows.
          </p>
        {/if}
      </div>
    </FormActions>
  </form>

  {#if rows.length > 0}
    <section
      class="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
      aria-labelledby="step-two"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div class="grid gap-1">
          <h2 id="step-two" class="text-lg font-semibold text-foreground">
            Step {committed ? 3 : 2}: {committed ? "Result" : "Preview"}
          </h2>
          <p class="text-sm text-muted-foreground">
            {committed
              ? "The valid rows are written. The failed rows stay below with their reason."
              : "No row is written until you save."}
          </p>
        </div>
        <div class="grid gap-1">
          <p class="text-sm text-muted-foreground tabular-nums">
            {checks.valid} valid · {checks.failed} errors · {checks.duplicate} duplicate
          </p>
          {#if savedNote}
            <p class="text-sm font-medium text-success-ink" role="status">
              Saved.
            </p>
          {/if}
        </div>
      </div>

      <DataTable
        caption="Import rows"
        captionHidden
        columns={columns()}
        frame={false}
        getRowId={(row) => String(row.line)}
        rows={rows}
      />

      <section
        aria-labelledby="roster-checks-title"
        class="grid gap-2 rounded-lg border border-border bg-surface-subtle p-3"
        id="roster-checks"
      >
        <h3 id="roster-checks-title" class="text-sm font-semibold text-foreground">
          {committed ? "Counts after the commit" : "Checks before the import"}
        </h3>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt class="text-muted-foreground">Rows read</dt>
            <dd class="font-semibold tabular-nums">{checks.rows}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Ready</dt>
            <dd class="font-semibold tabular-nums">{checks.valid}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Failed</dt>
            <dd class="font-semibold tabular-nums">{checks.failed}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Duplicate IDs</dt>
            <dd class="font-semibold tabular-nums">{checks.duplicate}</dd>
          </div>
        </dl>
        <p class="text-[13px] text-muted-foreground">{checks.summary}</p>

        {#if checks.failedRows.length > 0}
          <ul aria-label="Failed checks" class="grid gap-1">
            {#each checks.failedRows as failure (failure.line)}
              <li class="text-sm text-foreground">
                Row {failure.line} · {failure.studentId} · {failure.reason}
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      {#if preview}
        <form bind:this={saveForm} method="post" action="?/save" use:enhance>
          <input type="hidden" name="csv" value={csvText} />
          <FormActions>
            <Button href="/admin/students" variant="secondary">
              Choose another file
            </Button>
            <div class="grid gap-1.5">
              <Button
                type="button"
                disabled={$submitting || preview.valid === 0}
                onclick={saveRows}
              >
                Save valid rows
              </Button>
              {#if preview.valid === 0}
                <p class="text-[13px] text-muted-foreground sm:text-right">
                  There are no valid rows to save.
                </p>
              {/if}
            </div>
          </FormActions>
        </form>
      {:else}
        <FormActions>
          <Button href="/admin/students">Back to students</Button>
        </FormActions>
      {/if}
    </section>
  {:else if step > 1}
    <EmptyState
      title="No row to preview."
      description="Choose a CSV file that holds the nine columns."
    />
  {/if}
</div>
