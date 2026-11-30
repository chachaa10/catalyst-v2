<script lang="ts">
  import DownloadIcon from "@lucide/svelte/icons/download"
  import { page } from "$app/state"

  import {
    Banner,
    EmptyState,
    FilterBar,
    FilterSubmit,
    PageHeader,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import { Label } from "#lib/components/ui/label/index.js"
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js"
  import { settle } from "#lib/settle.ts"
  import { formatCount, formatDuration, formatHoursTarget } from "#lib/ojt/format.js"

  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const csvHref = $derived(
    `/admin/reports/export?program=${encodeURIComponent(data.program)}&term=${encodeURIComponent(data.term)}&status=${encodeURIComponent(data.status)}`
  )
  const filtered = $derived(Boolean(data.program || data.term || data.status))
  const activeFilters = $derived(
    Number(Boolean(data.program)) +
      Number(Boolean(data.term)) +
      Number(Boolean(data.status))
  )
  const retryHref = $derived(`${page.url.pathname}${page.url.search}`)

  // The CSV holds the rows of the report. An empty report has no file to save.
  const canExport = $derived(
    Boolean(data.aggregate && data.aggregate.totals.placements > 0)
  )

  const csvFailureText = "The CSV did not download. Try again."

  /** The name that the export sets for itself, so the saved file keeps it. */
  const csvFileName = (response: Response) => {
    const disposition = response.headers.get("content-disposition") ?? ""
    return /filename="(?<name>[^"]+)"/u.exec(disposition)?.groups?.name ?? "ojt-report.csv"
  }

  /** The message of a failed read, or the named fallback when none arrives. */
  const csvFailureMessage = async (response: Response) => {
    const body = await settle(
      async () => (await response.json()) as { message?: unknown }
    )
    return body.ok &&
      typeof body.value.message === "string" &&
      body.value.message.length > 0
      ? body.value.message
      : csvFailureText
  }

  let csvFailure = $state<{ href: string; message: string } | null>(null)
  let csvBusy = $state(false)

  // A new filter saves a new file, so the last failure no longer applies.
  const csvNotice = $derived(
    csvFailure && csvFailure.href === csvHref ? csvFailure.message : null
  )

  /** A modified click opens the link itself, so the browser keeps the choice. */
  const opensElsewhere = (event: MouseEvent) =>
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey

  /**
   * The download is a read, so a failure stays on the page. A link without
   * JavaScript still saves the file through the browser.
   */
  const downloadCsv = async (event: MouseEvent) => {
    if (opensElsewhere(event)) {
      return
    }
    if (csvBusy) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    const href = csvHref
    csvBusy = true
    csvFailure = null
    const response = await settle(() =>
      fetch(href, { headers: { accept: "application/json" } })
    )
    if (!response.ok) {
      csvBusy = false
      csvFailure = { href, message: csvFailureText }
      return
    }
    if (!response.value.ok) {
      const message = await csvFailureMessage(response.value)
      csvBusy = false
      csvFailure = { href, message }
      return
    }
    const file = await settle(() => response.value.blob())
    csvBusy = false
    if (!file.ok) {
      csvFailure = { href, message: csvFailureText }
      return
    }
    const url = URL.createObjectURL(file.value)
    const link = document.createElement("a")
    link.href = url
    link.download = csvFileName(response.value)
    link.click()
    URL.revokeObjectURL(url)
  }
</script>

<svelte:head>
  <title>OJT report · Catalyst</title>
</svelte:head>

{#snippet metric(label: string, value: string | number)}
  <div class="min-w-0">
    <dt class="text-sm text-muted-foreground">{label}</dt>
    <dd class="font-medium text-foreground tabular-nums">{value}</dd>
  </div>
{/snippet}

{#snippet filterField(id: string, name: string, label: string, all: string, value: string, options: { value: string; label: string }[])}
  <div class="grid min-w-0 gap-2">
    <Label for={id}>{label}</Label>
    <NativeSelect class="h-12 w-full [&_select]:h-12" {id} {name} {value}>
      <NativeSelectOption value="">{all}</NativeSelectOption>
      {#each options as option (option.value)}
        <NativeSelectOption value={option.value}>{option.label}</NativeSelectOption>
      {/each}
      {#if value && !options.some((option) => option.value === value)}
        <NativeSelectOption value={value}>{label} filter applied</NativeSelectOption>
      {/if}
    </NativeSelect>
  </div>
{/snippet}

<div class="grid gap-8">
  <PageHeader
    description="Review OJT totals by program and term. The report excludes individual student records and files."
    title="OJT report"
  >
    {#snippet actions()}
      {#if canExport}
        <Button
          aria-busy={csvBusy}
          class="min-h-11"
          disabled={csvBusy}
          href={csvHref}
          onclick={downloadCsv}
          size="lg"
        >
          <DownloadIcon class="size-4" aria-hidden="true" />
          {csvBusy ? "Preparing CSV" : "Download CSV"}
        </Button>
      {:else if data.aggregate}
        <p
          class="max-w-60 text-sm text-muted-foreground"
          title="The CSV holds the same rows as the report. It is available when the report holds at least one placement."
        >
          No placements to export.
        </p>
      {/if}
    {/snippet}
  </PageHeader>

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <div class="grid w-full gap-4">
        <div class="grid gap-1">
          <h2 id="report-filters" class="font-semibold text-foreground">Report filters</h2>
          <p class="text-sm text-muted-foreground">
            The report and CSV use the same filters.
          </p>
        </div>
        <form
          aria-labelledby="report-filters"
          class="grid w-full gap-3 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
          method="get"
        >
          {@render filterField("report-program", "program", "Program", "All programs", data.program, data.programOptions)}
          {@render filterField("report-term", "term", "Term", "All terms", data.term, data.termOptions)}
          {@render filterField("report-status", "status", "OJT status", "All statuses", data.status, data.statusOptions)}
          <div class="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1">
            <FilterSubmit class="min-h-12" />
            {#if filtered}
              <Button class="min-h-12" href="/admin/reports" variant="ghost">Clear all</Button>
            {/if}
          </div>
        </form>
      </div>
    {/snippet}
  </FilterBar>

  {#if csvNotice}
    <Banner title="The CSV did not download" description={csvNotice} tone="error">
      {#snippet action()}
        <Button disabled={csvBusy} onclick={downloadCsv} size="lg" variant="outline">
          Download again
        </Button>
      {/snippet}
    </Banner>
  {/if}

  {#if data.failure}
    <Banner title="The report did not load" description={data.failure.message} tone="error">
      {#snippet action()}
        <Button href={retryHref} size="lg" variant="outline">Retry report</Button>
      {/snippet}
    </Banner>
  {:else if data.aggregate && data.filterSummary}
    {@const { totals, byProgram, byTerm } = data.aggregate}

    <section aria-labelledby="report-totals" class="grid gap-4">
      <div>
        <h2 id="report-totals" class="text-xl font-semibold text-foreground">OJT totals</h2>
        <p class="mt-1 text-sm text-muted-foreground">
          {data.filterSummary.term} · {data.filterSummary.program} · {data.filterSummary.status}
        </p>
      </div>
      <dl class="grid grid-cols-2 gap-x-4 gap-y-5 rounded-xl border border-border bg-card px-4 py-5 sm:grid-cols-4 sm:px-5 [&_dd]:text-xl">
        {@render metric("Placements", totals.placements)}
        {@render metric("Active", totals.active)}
        {@render metric("Completed", totals.completed)}
        {@render metric("Recorded hours", formatDuration(totals.recordedMinutes))}
      </dl>
    </section>

    {#if totals.placements === 0}
      <EmptyState
        title={filtered ? "No matching placements" : "No placements yet"}
        description={filtered ? "Clear the filters to see all placements." : "Placements appear here when students start OJT."}
      />
    {:else}
      <section aria-labelledby="report-programs" class="grid gap-4">
        <div>
          <h2 id="report-programs" class="text-xl font-semibold text-foreground">By program</h2>
          <p class="mt-1 text-sm text-muted-foreground">
            {formatCount(byProgram.length, "program")} in this report. The target comes from each program record.
          </p>
        </div>
        <ul class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {#each byProgram as row (row.programId)}
            <li class="grid gap-3 px-4 py-4 sm:px-5 xl:grid-cols-[minmax(9rem,1fr)_3fr] xl:items-center">
              <div class="min-w-0">
                <h3 class="font-semibold uppercase wrap-break-word text-foreground">{row.programCode}</h3>
                <p class="text-sm text-muted-foreground">Target: {formatHoursTarget(row.targetMinutes)}</p>
              </div>
              <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {@render metric("Placements", row.placements)}
                {@render metric("Active", row.active)}
                {@render metric("Completed", row.completed)}
                {@render metric("Recorded hours", formatDuration(row.recordedMinutes))}
              </dl>
            </li>
          {/each}
        </ul>
      </section>

      <section aria-labelledby="report-terms" class="grid gap-4">
        <div>
          <h2 id="report-terms" class="text-xl font-semibold text-foreground">By term</h2>
          <p class="mt-1 text-sm text-muted-foreground">{formatCount(byTerm.length, "term")} in this report.</p>
        </div>
        <ul class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {#each byTerm as row (row.termId)}
            <li class="grid gap-3 px-4 py-4 sm:px-5 xl:grid-cols-[minmax(9rem,1fr)_3fr] xl:items-center">
              <h3 class="min-w-0 font-semibold wrap-break-word text-foreground">{row.termCode}</h3>
              <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {@render metric("Placements", row.placements)}
                {@render metric("Active", row.active)}
                {@render metric("Completed", row.completed)}
                {@render metric("Ended", row.ended)}
              </dl>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</div>
