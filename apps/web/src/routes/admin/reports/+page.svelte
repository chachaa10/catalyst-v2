<script lang="ts">
  import DownloadIcon from "@lucide/svelte/icons/download";
  import { page } from "$app/state";

  import {
    Banner,
    EmptyState,
    PageHeader,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { formatCount, formatDuration, formatHoursTarget } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const totals = $derived(data.aggregate?.totals ?? null);
  const csvHref = $derived(
    `/admin/reports/export?program=${encodeURIComponent(data.program)}&term=${encodeURIComponent(data.term)}&status=${encodeURIComponent(data.status)}`
  );
  const filtered = $derived(
    Boolean(data.program) || Boolean(data.term) || Boolean(data.status)
  );

  /** The read holds the current filter, so a retry asks for the same rows. */
  const retryHref = $derived(`${page.url.pathname}${page.url.search}`);

  const emptyTitle = $derived(
    filtered ? "No row for this filter." : "No placement yet."
  );
  const emptyDescription = $derived(
    filtered
      ? "The totals read answered. No placement matches this filter. Clear a filter to read every placement."
      : "A placement appears here after a student starts OJT."
  );

  const sumsText = $derived(
    `${formatCount(data.aggregate?.byProgram.length ?? 0, "program")} and ${formatCount(data.aggregate?.byTerm.length ?? 0, "term")} in this filter.`
  );
</script>

<svelte:head>
  <title>OJT report · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Totals by program and term. This report holds no student row, no progress detail, and no file."
    title="OJT report"
  >
    {#snippet actions()}
      {#if data.aggregate}
        <Button href={csvHref} size="lg">
          <DownloadIcon class="size-4" aria-hidden="true" />
          Download the CSV
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <Banner
    description="Use the roster for account and enrollment work. The Admin does not review OJT work and does not repeat a company approval."
    tone="info"
  />

  {#if data.failure}
    <!-- A failed read names its own state, so no zero shows as a real total. -->
    <Banner
      description={`The report did not load. ${data.failure.message} No count shows until the read answers.`}
      tone="error"
    >
      {#snippet action()}
        <Button href={retryHref} size="lg" variant="outline">Retry</Button>
      {/snippet}
    </Banner>
  {:else if data.aggregate && data.filterSummary}
    <section
      aria-label="Report filter in force"
      class="rounded-lg border border-border bg-card p-4"
    >
      <p class="text-sm font-medium text-foreground">
        Term: {data.filterSummary.term}. Program: {data.filterSummary.program}.
        OJT state: {data.filterSummary.status}.
      </p>
      <p class="mt-1 text-[13px] text-muted-foreground">
        The totals and the CSV read this filter. The report holds no student row
        and no file.
      </p>
    </section>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Filter</CardTitle>
        <CardDescription>
          The screen and the CSV read the same totals for the same filter.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form class="flex flex-wrap items-end gap-3" method="get">
          <div class="grid gap-1.5">
            <Label for="report-program">Program</Label>
            <NativeSelect class="w-64" id="report-program" name="program" value={data.program}>
              <NativeSelectOption value="">All programs</NativeSelectOption>
              {#each data.programOptions as option (option.value)}
                <NativeSelectOption value={option.value}>
                  {option.label}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <div class="grid gap-1.5">
            <Label for="report-term">Term</Label>
            <NativeSelect class="w-64" id="report-term" name="term" value={data.term}>
              <NativeSelectOption value="">All terms</NativeSelectOption>
              {#each data.termOptions as option (option.value)}
                <NativeSelectOption value={option.value}>
                  {option.label}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <div class="grid gap-1.5">
            <Label for="report-status">OJT status</Label>
            <NativeSelect class="w-44" id="report-status" name="status" value={data.status}>
              <NativeSelectOption value="">All states</NativeSelectOption>
              {#each data.statusOptions as option (option.value)}
                <NativeSelectOption value={option.value}>
                  {option.label}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <Button type="submit" variant="outline">Apply</Button>
          {#if filtered}
            <Button href="/admin/reports" variant="ghost">Clear</Button>
          {/if}
        </form>
      </CardContent>
    </Card>

    <section aria-label="OJT totals" class="space-y-6">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          hint="Placements in this filter."
          label="Placements"
          value={String(totals?.placements ?? 0)}
        />
        <SummaryCard
          hint="Started and still live."
          label="Active"
          value={String(totals?.active ?? 0)}
        />
        <SummaryCard
          hint="The adviser accepted the report."
          label="Completed"
          value={String(totals?.completed ?? 0)}
        />
        <SummaryCard
          hint="Recorded from the signed reports."
          label="Recorded hours"
          value={formatDuration(totals?.recordedMinutes ?? 0)}
        />
      </div>

      {#if (totals?.placements ?? 0) === 0}
        <EmptyState description={emptyDescription} title={emptyTitle}>
          {#snippet action()}
            {#if filtered}
              <Button href="/admin/reports" variant="outline">Clear the filter</Button>
            {/if}
          {/snippet}
        </EmptyState>
      {:else if data.aggregate}
        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">By program</CardTitle>
            <CardDescription>
              One row for each program. The target comes from the program record.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div class="grid gap-2">
              {#each data.aggregate.byProgram as row (row.programId)}
                <div class="rounded-lg border border-border p-3">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <p class="text-sm font-semibold uppercase text-foreground">
                      {row.programCode}
                    </p>
                    <p class="text-[13px] text-muted-foreground">
                      Target {formatHoursTarget(row.targetMinutes)}
                    </p>
                  </div>
                  <dl class="mt-2 grid gap-1 text-[13px] text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
                    <div class="flex gap-1">
                      <dt>Placements</dt>
                      <dd class="tabular-nums text-foreground">{row.placements}</dd>
                    </div>
                    <div class="flex gap-1">
                      <dt>Active</dt>
                      <dd class="tabular-nums text-foreground">{row.active}</dd>
                    </div>
                    <div class="flex gap-1">
                      <dt>Completed</dt>
                      <dd class="tabular-nums text-foreground">{row.completed}</dd>
                    </div>
                    <div class="flex gap-1">
                      <dt>Recorded</dt>
                      <dd class="tabular-nums text-foreground">
                        {formatDuration(row.recordedMinutes)}
                      </dd>
                    </div>
                  </dl>
                </div>
              {/each}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">By term</CardTitle>
            <CardDescription>One row for each term.</CardDescription>
          </CardHeader>
          <CardContent>
            <div class="grid gap-2">
              {#each data.aggregate.byTerm as row (row.termId)}
                <div class="rounded-lg border border-border p-3">
                  <p class="text-sm font-semibold uppercase text-foreground">{row.termCode}</p>
                  <dl class="mt-2 grid gap-1 text-[13px] text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
                    <div class="flex gap-1">
                      <dt>Placements</dt>
                      <dd class="tabular-nums text-foreground">{row.placements}</dd>
                    </div>
                    <div class="flex gap-1">
                      <dt>Active</dt>
                      <dd class="tabular-nums text-foreground">{row.active}</dd>
                    </div>
                    <div class="flex gap-1">
                      <dt>Completed</dt>
                      <dd class="tabular-nums text-foreground">{row.completed}</dd>
                    </div>
                    <div class="flex gap-1">
                      <dt>Ended</dt>
                      <dd class="tabular-nums text-foreground">{row.ended}</dd>
                    </div>
                  </dl>
                </div>
              {/each}
            </div>
          </CardContent>
        </Card>

        <p class="text-[13px] text-muted-foreground">{sumsText}</p>
      {/if}
    </section>
  {/if}
</div>
