<script lang="ts">
  import DownloadIcon from "@lucide/svelte/icons/download";

  import { Banner, PageHeader } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";
  import { formatDate, formatDateRange, formatDuration } from "#lib/ojt/format.js";
  import { formatRange } from "#lib/ojt/war-ranges.js";
  import { weekDays } from "#lib/ojt/week.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const detail = $derived(data.detail);
  const rows = $derived(weekDays(detail.weekStart));

  const dayRanges = (index: number) => detail.days[index]?.timeRanges ?? [];

  const printSheet = () => {
    window.print();
  };
</script>

<svelte:head>
  <title>Print week {detail.weekNumber} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Check the total and the layout. Print the page or save it as a PDF, then get the supervisor signature on paper."
    title="Review for print"
  >
    {#snippet actions()}
      <Button class="print:hidden" href={`/student/war/${detail.id}`} variant="outline">
        Back to the week
      </Button>
      <Button class="print:hidden" onclick={printSheet}>
        <DownloadIcon class="size-4" aria-hidden="true" />
        Print or save PDF
      </Button>
    {/snippet}
  </PageHeader>

  <Banner
    class="print:hidden"
    description="The printed report has no signature. Get the supervisor signature on the printed copy, then upload the signed PDF. Hours count after the adviser records the signed report."
    title="Before you upload"
    tone="info"
  />

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold text-wallet-deep">
        Weekly Accomplishment Report
      </CardTitle>
    </CardHeader>
    <CardContent class="space-y-6">
      <dl class="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt class="text-sm font-normal text-muted-foreground">Trainee</dt>
          <dd class="font-semibold text-foreground">{detail.studentName}</dd>
        </div>
        <div>
          <dt class="text-sm font-normal text-muted-foreground">Host company</dt>
          <dd class="font-semibold text-foreground">{detail.hostName}</dd>
        </div>
        <div>
          <dt class="text-sm font-normal text-muted-foreground">Department</dt>
          <dd class="font-semibold text-foreground">
            {detail.department ?? "Not stated"}
          </dd>
        </div>
        <div>
          <dt class="text-sm font-normal text-muted-foreground">Reporting week</dt>
          <dd class="font-semibold tabular-nums text-foreground">
            Week {detail.weekNumber} · {formatDateRange(detail.weekStart, detail.weekEnd)}
          </dd>
        </div>
        <div>
          <dt class="text-sm font-normal text-muted-foreground">Supervisor</dt>
          <dd class="font-semibold text-foreground">
            {detail.supervisorName ?? "Not stated"}
          </dd>
        </div>
        <div>
          <dt class="text-sm font-normal text-muted-foreground">Supervisor contact</dt>
          <dd class="font-semibold text-foreground">
            {detail.supervisorContact ?? "Not stated"}
          </dd>
        </div>
      </dl>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead class="text-wallet-deep">Day</TableHead>
            <TableHead class="text-wallet-deep">Time worked</TableHead>
            <TableHead class="text-wallet-deep">Accomplishments</TableHead>
            <TableHead class="text-right text-wallet-deep">Hours</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each rows as row, index (row.date)}
            {@const day = detail.days[index]}
            <TableRow>
              <TableCell class="whitespace-nowrap">
                <span class="font-semibold text-foreground">{row.label}</span>
                <span class="block text-sm font-normal tabular-nums text-muted-foreground">
                  {formatDate(row.date)}
                </span>
              </TableCell>
              <TableCell class="text-muted-foreground">
                {#if dayRanges(index).length === 0}
                  —
                {:else}
                  <ul class="grid gap-0.5">
                    {#each dayRanges(index) as range, rangeIndex (`${index}-${rangeIndex}`)}
                      <li class="text-sm font-normal whitespace-nowrap tabular-nums">
                        Range {rangeIndex + 1}: {formatRange(range)}
                      </li>
                    {/each}
                  </ul>
                {/if}
              </TableCell>
              <TableCell class="text-sm font-normal leading-6 text-foreground">
                {day?.accomplishments || "—"}
              </TableCell>
              <TableCell class="whitespace-nowrap text-right tabular-nums text-foreground">
                {formatDuration(day?.netMinutes ?? 0)}
              </TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>

      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span class="text-sm font-semibold text-foreground">Weekly total</span>
        <span class="text-lg font-semibold tabular-nums text-foreground">
          {formatDuration(detail.draftTotalMinutes)}
        </span>
      </div>

      <div class="grid gap-8 pt-6 sm:grid-cols-2">
        <div>
          <p class="max-w-[65ch] border-t border-border pt-2 text-sm font-normal text-muted-foreground">
            Supervisor signature
          </p>
        </div>
        <div>
          <p class="max-w-[65ch] border-t border-border pt-2 text-sm font-normal text-muted-foreground">
            Date signed
          </p>
        </div>
      </div>
    </CardContent>
  </Card>
</div>
