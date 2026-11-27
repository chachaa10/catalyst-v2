<script lang="ts">
  import { enhance } from "$app/forms";
  import DownloadIcon from "@lucide/svelte/icons/download";

  import {
    Banner,
    PageHeader,
    StatusBadge
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    formatDate,
    formatDateRange,
    formatDuration,
    statusLabel,
    warTone
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const week = $derived(data.week);
  const decidable = $derived(week.status === "in_review");
</script>

<svelte:head>
  <title>Week {week.weekNumber} review · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${week.studentName} · week ${week.weekNumber} · ${formatDateRange(week.weekStart, week.weekEnd)}`}
    title="Review the signed report"
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(week.status)} tone={warTone[week.status]} />
      <Button href={data.back.href} size="lg" variant="outline">{data.back.label}</Button>
    {/snippet}
  </PageHeader>

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  <div class="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The signed file</CardTitle>
        <CardDescription>
          Download the file first. Check the week, the supervisor signature, and the total.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if week.signedFile}
          <div class="rounded-lg border border-border bg-muted/50 p-3 text-sm">
            <p class="font-medium text-foreground">{week.signedFile.fileName}</p>
            <p class="text-muted-foreground">
              {Math.ceil(week.signedFile.sizeBytes / 1024)} KB
            </p>
          </div>
          <Button href={week.signedFile.href} size="lg" variant="outline">
            <DownloadIcon class="size-4" aria-hidden="true" />
            Download the signed report
          </Button>
        {:else}
          <Banner description="Catalyst holds no file for this report." tone="warning" />
        {/if}

        <dl class="grid gap-2 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Student</dt>
            <dd class="font-medium text-foreground">{week.studentName}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Host company</dt>
            <dd class="font-medium text-foreground">{week.hostName ?? "Not recorded"}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Department</dt>
            <dd class="text-foreground">{week.department ?? "Not stated"}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Supervisor</dt>
            <dd class="text-foreground">{week.supervisorName ?? "Not stated"}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Revision</dt>
            <dd class="text-foreground">{week.revision}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Arrived</dt>
            <dd class="text-foreground">{formatDate(week.submittedAt)}</dd>
          </div>
          {#if week.totalMinutes !== null}
            <div class="flex flex-wrap items-center justify-between gap-2">
              <dt class="text-muted-foreground">Hours on record</dt>
              <dd class="font-semibold text-foreground">
                {formatDuration(week.totalMinutes)}
              </dd>
            </div>
          {/if}
        </dl>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The decision</CardTitle>
        <CardDescription>
          Enter the total that the signed report shows. The draft total never fills this field.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-6">
        {#if decidable}
          <form action="?/recordHours" class="grid gap-3" method="POST" use:enhance>
            <div class="grid gap-3 sm:grid-cols-[6rem_6rem_auto] sm:items-end">
              <div class="grid gap-1.5">
                <Label for="hours">Hours</Label>
                <Input
                  class="w-24"
                  id="hours"
                  max={400}
                  min={0}
                  name="hours"
                  type="number"
                />
              </div>
              <div class="grid gap-1.5">
                <Label for="minutes">Minutes</Label>
                <Input
                  class="w-24"
                  id="minutes"
                  max={59}
                  min={0}
                  name="minutes"
                  type="number"
                />
              </div>
              <Button class="w-full sm:w-auto" size="lg" type="submit">
                Record hours
              </Button>
            </div>
            <p class="text-[13px] text-muted-foreground">
              The hours count once toward the program target.
            </p>
          </form>

          <form
            action="?/returnForCorrection"
            class="grid gap-3 border-t border-border pt-4"
            method="POST"
            use:enhance
          >
            <div class="grid gap-1.5">
              <Label for="return-reason">Return for correction</Label>
              <Input
                id="return-reason"
                name="reason"
                placeholder="The weekly total does not match the daily hours."
              />
              <p class="text-[13px] text-muted-foreground">
                Name the problem. The student gets a new signature and uploads the corrected file.
              </p>
            </div>
            <div class="flex justify-end">
              <Button size="lg" type="submit" variant="outline">
                Return the report
              </Button>
            </div>
          </form>
        {:else}
          <Banner
            description={
              week.status === "hours_recorded"
                ? "The hours are already recorded for this week. A second decision is not allowed."
                : "The report is back with the student. No decision is open on this revision."
            }
            tone="info"
          />
        {/if}
      </CardContent>
    </Card>
  </div>

  {#if week.history.length > 0}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">History</CardTitle>
        <CardDescription>
          The earlier file and reason stay on record.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol class="grid gap-2">
          {#each week.history as entry (entry.id)}
            <li class="rounded-lg border border-border bg-card p-3 text-sm">
              <p class="font-semibold text-foreground">Revision {entry.revision}</p>
              <p class="text-[13px] text-muted-foreground">
                Sent {formatDate(entry.submittedAt)}
                {#if entry.decidedAt}
                  · decided {formatDate(entry.decidedAt)}
                {/if}
                · {statusLabel(entry.decision)}
              </p>
              {#if entry.recordedMinutes !== null}
                <p class="text-[13px] text-foreground">
                  {formatDuration(entry.recordedMinutes)} recorded
                </p>
              {/if}
              {#if entry.returnReason}
                <p class="text-[13px] leading-5 text-foreground">
                  Reason: {entry.returnReason}
                </p>
              {/if}
            </li>
          {/each}
        </ol>
      </CardContent>
    </Card>
  {/if}
</div>
