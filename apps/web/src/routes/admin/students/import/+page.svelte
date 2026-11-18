<script lang="ts">
  import { csvColumns, importCsvSchema } from "@catalyst-v2/core/students"
  import type { ImportRowResult } from "@catalyst-v2/core/students"
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    Banner,
    EmptyState,
    FormActions,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from "#lib/components/ui/table/index.js"
  import { feedback, fill } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, { validators: zod4Client(importCsvSchema) })
  )
  const { form: fields, enhance, submitting } = superform

  let fileName = $state("")

  const preview = $derived(form && "preview" in form ? form.preview : null)
  const saved = $derived(form && "result" in form ? form.result : null)
  const failed = $derived(
    form && "failed" in form && typeof form.failed === "string"
      ? form.failed
      : null
  )

  const step = $derived.by(() => {
    if (saved) {
      return 3
    }
    if (preview) {
      return 2
    }
    return 1
  })

  const loadedMessage = $derived(
    $fields.csv.trim() === ""
      ? null
      : `File loaded. ${fileName || "The file holds rows."} [Preview]`
  )

  const previewMessage = $derived(
    preview
      ? `${preview.valid} valid. ${preview.failed} errors. [Save valid rows]`
      : null
  )

  const resultMessage = $derived(
    saved
      ? `${saved.created} students created. ${saved.failed} failed. [Download the error file]`
      : null
  )

  const announcement = $derived.by(() => {
    if (saved) {
      return `${saved.created} students created. ${saved.failed} failed.`
    }
    if (preview) {
      return `${preview.valid} valid. ${preview.failed} errors.`
    }
    if (failed) {
      return fill(feedback.uploadCsv.failure, { error: failed })
    }
    return loadedMessage ?? feedback.importStudents.announce
  })

  const rows = $derived<ImportRowResult[]>(
    saved ? saved.rows : (preview?.rows ?? [])
  )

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
    $fields.csv = await file.text()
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
</script>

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

  {#if failed}
    <Banner
      tone="error"
      description={fill(feedback.uploadCsv.failure, { error: failed })}
    />
  {:else if resultMessage}
    <Banner tone="success" description={resultMessage} />
  {:else if previewMessage}
    <Banner tone="info" description={previewMessage} />
  {:else if loadedMessage}
    <Banner tone="info" description={loadedMessage} />
  {/if}

  <p role="status" class="sr-only">{announcement}</p>

  <form method="post" action="?/preview" use:enhance class="space-y-6">
    <input type="hidden" name="csv" value={$fields.csv} />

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
      <Button
        type="submit"
        disabled={$submitting || $fields.csv.trim() === ""}
      >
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

      <div class="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Row</TableHead>
              <TableHead>Student ID</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Error</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {#each rows as row (row.line)}
              <TableRow>
                <TableCell class="tabular-nums">{row.line}</TableCell>
                <TableCell class="tabular-nums">{row.studentId}</TableCell>
                <TableCell>
                  <StatusBadge
                    label={row.status.charAt(0).toUpperCase() + row.status.slice(1)}
                    tone={statusTone(row.status)}
                  />
                </TableCell>
                <TableCell class="text-[13px] text-muted-foreground">
                  {row.errors.join(" ") || "No error."}
                </TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      </div>

      {#if preview}
        <form method="post" action="?/save" use:enhance>
          <input type="hidden" name="csv" value={$fields.csv} />
          <FormActions>
            <Button href="/admin/students" variant="secondary">
              Choose another file
            </Button>
            <Button type="submit" disabled={$submitting || preview.valid === 0}>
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
