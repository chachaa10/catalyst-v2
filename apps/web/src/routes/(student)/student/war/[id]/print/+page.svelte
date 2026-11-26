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
  import { weekDays } from "#lib/ojt/week.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const detail = $derived(data.detail);
  const rows = $derived(weekDays(detail.weekStart));

  const toTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  };

  const rangeText = (index: number) => {
    const ranges = detail.days[index]?.timeRanges ?? [];
    if (ranges.length === 0) {
      return "—";
    }
    return ranges
      .map((range) => `${toTime(range.startMinute)} to ${toTime(range.endMinute)}`)
      .join(", ");
  };

  const printSheet = () => {
    window.print();
  };
</script>

<svelte:head>
  <title>Print week {detail.weekNumber} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Check the total and the layout. Print the page, then get the supervisor signature on paper."
    title="Review for print"
  >
    {#snippet actions()}
      <Button class="print:hidden" href={`/student/war/${detail.id}`} variant="outline">
        Back to the week
      </Button>
      <Button class="print:hidden" onclick={printSheet}>
        <DownloadIcon class="size-4" aria-hidden="true" />
        Download WAR
      </Button>
    {/snippet}
  </PageHeader>

  <Banner
    class="print:hidden"
    description="The printed report has no signature. The supervisor signs the paper copy. Then upload the signed PDF."
    tone="info"
  />

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">
        Weekly Accomplishment Report
      </CardTitle>
    </CardHeader>
    <CardContent class="space-y-6">
      <dl class="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt class="text-[13px] text-muted-foreground">Trainee</dt>
          <dd class="font-medium text-foreground">{detail.studentName}</dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted-foreground">Host company</dt>
          <dd class="font-medium text-foreground">{detail.hostName}</dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted-foreground">Department</dt>
          <dd class="font-medium text-foreground">
            {detail.department ?? "Not stated"}
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted-foreground">Reporting week</dt>
          <dd class="font-medium text-foreground">
            Week {detail.weekNumber} · {formatDateRange(detail.weekStart, detail.weekEnd)}
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted-foreground">Supervisor</dt>
          <dd class="font-medium text-foreground">
            {detail.supervisorName ?? "Not stated"}
          </dd>
        </div>
        <div>
          <dt class="text-[13px] text-muted-foreground">Supervisor contact</dt>
          <dd class="font-medium text-foreground">
            {detail.supervisorContact ?? "Not stated"}
          </dd>
        </div>
      </dl>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Day</TableHead>
            <TableHead>Time worked</TableHead>
            <TableHead>Accomplishments</TableHead>
            <TableHead class="text-right">Hours</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each rows as row, index (row.date)}
            {@const day = detail.days[index]}
            <TableRow>
              <TableCell class="whitespace-nowrap">
                <span class="font-medium text-foreground">{row.label}</span>
                <span class="block text-[13px] text-muted-foreground">
                  {formatDate(row.date)}
                </span>
              </TableCell>
              <TableCell class="whitespace-nowrap text-muted-foreground">
                {rangeText(index)}
              </TableCell>
              <TableCell class="text-foreground">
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
          <p class="border-t border-border pt-2 text-[13px] text-muted-foreground">
            Supervisor signature
          </p>
        </div>
        <div>
          <p class="border-t border-border pt-2 text-[13px] text-muted-foreground">
            Date signed
          </p>
        </div>
      </div>
    </CardContent>
  </Card>
</div>
