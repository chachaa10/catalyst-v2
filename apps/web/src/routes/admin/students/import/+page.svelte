<script lang="ts">
  import { csvColumns, importCsvSchema } from "@catalyst-v2/core/students/contract"
  import type { ImportRowResult } from "@catalyst-v2/core/students/contract"
  import { tick, untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    Banner,
    DataTable,
    EmptyState,
    FormActions,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type {
    DataTableColumn,
    StatusTone,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { rosterChecks } from "#lib/admin/roster-checks.ts"
  import { fillCounts } from "#lib/feedback/counts.ts"
  import { feedback } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, { validators: zod4Client(importCsvSchema) })
  )
  const { form: fields, enhance, submitting } = superform

  let fileName = $state("")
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

  const statusTone = (status: string): StatusTone => {
    if (status === "created" || status === "updated") {
      return "success"
    }
    if (status === "skipped") {
      return "attention"
    }
    return "danger"
  }

  const readFile = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    if (!file) {
      return
    }
    fileName = file.name
    csvText = await file.text()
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
    { key: "error", header: "Error", cell: errorCell },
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

<div class="space-y-6">
  <PageHeader
    title="Import students"
    description={`Step ${step} of 3. The file holds ${csvColumns.length} columns. The import writes no account.`}
  >
    {#snippet actions()}
      <Button variant="secondary" onclick={downloadTemplate}>
        Download the template
      </Button>
    {/snippet}
  </PageHeader>

  {#if notice}
    <Banner tone={notice.tone} description={notice.text} />
  {:else if loadedMessage}
    <Banner tone="info" description={loadedMessage} />
  {/if}

  <p role="status" class="sr-only">{announcement}</p>

  <form method="post" action="?/preview" use:enhance class="space-y-6">
    <input type="hidden" name="csv" value={csvText} />

    <section
      class="grid gap-3 rounded-xl border border-border bg-card p-4"
      aria-labelledby="step-one"
    >
      <h2 id="step-one" class="text-base font-semibold text-foreground">
        Step 1: Choose a file
      </h2>
      <p class="text-[13px] leading-5 text-muted-foreground">
        CSV only, up to 5 MB. The first row holds the column names.
      </p>
      <Input
        accept=".csv,text/csv"
        aria-label="Choose a CSV file"
        type="file"
        onchange={readFile}
      />
      {#if fileName}
        <p class="text-[13px] text-muted-foreground">Loaded {fileName}.</p>
      {/if}
    </section>

    <FormActions>
      <Button href="/admin/students" variant="secondary">Cancel</Button>
      <Button type="submit" disabled={$submitting || csvText.trim() === ""}>
        Preview the rows
      </Button>
    </FormActions>
  </form>

  {#if rows.length > 0}
    <section
      class="space-y-3 rounded-xl border border-border bg-card p-4"
      aria-labelledby="step-two"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="step-two" class="text-base font-semibold text-foreground">
          Step 2: Preview
        </h2>
        <p class="text-[13px] text-muted-foreground">
          {preview?.valid ?? saved?.created ?? 0} valid ·
          {preview?.failed ?? saved?.failed ?? 0} errors
        </p>
      </div>

      <DataTable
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
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="roster-checks-title" class="text-sm font-semibold text-foreground">
            {committed ? "Counts after commit" : "Checks before import"}
          </h3>
          <p class="text-[13px] text-muted-foreground">
            {committed
              ? "The valid rows are written. The failed checks stay here."
              : "No row is written until you save."}
          </p>
        </div>
        <ul class="grid gap-1 sm:grid-cols-2" aria-label="Roster check counts">
          <li class="text-sm text-foreground">
            Rows read: <span class="font-semibold tabular-nums">{checks.rows}</span>
          </li>
          <li class="text-sm text-foreground">
            Ready: <span class="font-semibold tabular-nums">{checks.valid}</span>
          </li>
          <li class="text-sm text-foreground">
            Failed: <span class="font-semibold tabular-nums">{checks.failed}</span>
          </li>
          <li class="text-sm text-foreground">
            Duplicate student IDs:
            <span class="font-semibold tabular-nums">{checks.duplicate}</span>
          </li>
        </ul>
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
            <Button
              type="button"
              disabled={$submitting || preview.valid === 0}
              onclick={saveRows}
            >
              Save valid rows
            </Button>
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
