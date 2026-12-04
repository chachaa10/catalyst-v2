<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { z } from "zod";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import UploadIcon from "@lucide/svelte/icons/upload";

  import {
    Banner,
    EmptyState,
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
  import { Progress } from "#lib/components/ui/progress/index.js";
  import {
    formatDate,
    formatDateRange,
    formatDuration,
    formatHoursTarget,
    statusLabel,
    warTone
  } from "#lib/ojt/format.js";

  import type { HoursProgress, WarWeekRow } from "#lib/ojt/views.js";

  import type { PageProps } from "./$types";
  import type { OjtRead, WeekData } from "./week-data.js";
  import { weekQueryOptions } from "./week-data.js";

  let { data }: PageProps = $props();

  const fileRefSchema = z.object({
    fileName: z.string(),
    href: z.string(),
    sizeBytes: z.number(),
  });

  const hoursProgressSchema = z.object({
    recordedMinutes: z.number(),
    targetMinutes: z.number().nullable(),
  }) satisfies z.ZodType<HoursProgress>;

  const warWeekRowSchema = z.object({
    decidedAt: z.string().nullable(),
    id: z.string(),
    returnReason: z.string().nullable(),
    revision: z.number(),
    signedFile: fileRefSchema.nullable(),
    status: z.enum([
      "draft",
      "hours_recorded",
      "in_review",
      "none",
      "returned",
    ]),
    studentName: z.string(),
    submittedAt: z.string().nullable(),
    totalMinutes: z.number().nullable(),
    weekEnd: z.string(),
    weekNumber: z.number(),
    weekStart: z.string(),
  }) satisfies z.ZodType<WarWeekRow>;

  const failureSchema = z.object({
    code: z.string(),
    message: z.string(),
  });

  const hoursReadSchema = z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), value: hoursProgressSchema }),
    z.object({ ok: z.literal(false), failure: failureSchema }),
  ]) satisfies z.ZodType<OjtRead<HoursProgress>>;

  const weeksReadSchema = z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), value: z.array(warWeekRowSchema) }),
    z.object({ ok: z.literal(false), failure: failureSchema }),
  ]) satisfies z.ZodType<OjtRead<WarWeekRow[]>>;

  const initialData: WeekData = $derived.by(() => ({
    hours: hoursReadSchema.parse(data.hours),
    weeks: weeksReadSchema.parse(data.weeks),
  }));

  const query = createQuery(() => weekQueryOptions(data.scope, initialData));
  
  const current = $derived(query.data ?? initialData);
  const hours = $derived(current.hours.ok ? current.hours.value : null);

  const weeks = $derived(
    current.weeks.ok
      ? current.weeks.value.toSorted(
          (left, right) => right.weekNumber - left.weekNumber
        )
      : []
  );

  const percent = $derived.by(() => {
    if (hours === null || hours.targetMinutes === null || hours.targetMinutes === 0) {
      return 0;
    }

    return Math.min(
      100,
      Math.round((hours.recordedMinutes / hours.targetMinutes) * 100)
    );
  });

  const targetReached = $derived(
    hours !== null &&
      hours.targetMinutes !== null &&
      hours.recordedMinutes >= hours.targetMinutes
  );
</script>

<svelte:head>
  <title>Weekly reports · Catalyst</title>
  <meta
    name="description"
    content="Your weekly accomplishment reports and the hours the adviser recorded."
  />
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="One report for each reporting week. Only the signed report that the adviser records counts toward the target."
    title="Weekly reports"
  >
    {#snippet actions()}
      <Button href="/student/war/new" size="lg">
        Create WAR
        <ArrowRightIcon class="size-4" aria-hidden="true" />
      </Button>
    {/snippet}
  </PageHeader>

  <Card>
    <CardHeader class="gap-1">
      <CardTitle class="text-lg font-semibold">Recorded hours</CardTitle>
      <CardDescription>
        The adviser records the total on the signed report. A submitted week does not count yet.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      {#if !current.hours.ok}
        <Banner
          description={current.hours.failure.message}
          title="Hours are not available"
          tone="warning"
        />
      {:else if hours}
        <div class="flex flex-wrap items-baseline gap-2">
          <span class="text-3xl font-semibold tabular-nums text-foreground">
            {formatDuration(hours.recordedMinutes)}
          </span>
          <span class="text-sm text-muted-foreground">
            of {formatHoursTarget(hours.targetMinutes)}
          </span>
        </div>
        {#if hours.targetMinutes === null}
          <Banner
            description="The school has not confirmed the target for your program. The PEF download and the final report stay closed until it is set."
            tone="info"
          />
        {:else}
          <Progress
            aria-label="Recorded hours against the program target"
            class="h-2"
            value={percent}
          />
          <p class="text-[13px] text-muted-foreground">
            {percent}% of the program target
            {#if targetReached}
              · the PEF download is open in OJT records
            {/if}
          </p>
        {/if}
      {/if}
    </CardContent>
  </Card>

  <div class="flex flex-wrap items-center gap-2">
    <Button href="/student/war/new" size="lg">Create WAR</Button>
    <Button href="/student/war/upload" size="lg" variant="outline">
      <UploadIcon class="size-4" aria-hidden="true" />
      Upload signed WAR
    </Button>
    <p class="text-[13px] text-muted-foreground">
      A report that you filled outside Catalyst needs no draft.
    </p>
  </div>

  {#if query.isRefetchError && current.weeks.ok}
    <Banner
      description="The weeks could not refresh. Reopen Weekly reports to check the list."
      title="The refresh did not finish"
      tone="warning"
    />
  {:else if !current.weeks.ok}
    <Banner
      description={current.weeks.failure.message}
      title="Weekly reports are not available"
      tone="warning"
    />
  {:else if weeks.length === 0}
    <EmptyState
      action={undefined}
      description="Start a week with a draft, or upload a report that the supervisor already signed."
      title="No weekly report yet"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Your weeks</CardTitle>
        <CardDescription>
          Each week keeps its own history. A returned week does not count.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#each weeks as week (week.id)}
          <div class="rounded-xl border border-border bg-card p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">
                  Week {week.weekNumber}
                </p>
                <p class="text-[13px] text-muted-foreground">
                  {formatDateRange(week.weekStart, week.weekEnd)}
                </p>
              </div>
              <StatusBadge
                label={statusLabel(week.status)}
                tone={warTone[week.status]}
              />
            </div>

            <dl class="mt-2 grid gap-1 text-[13px] text-muted-foreground">
              {#if week.status === "hours_recorded" && week.totalMinutes !== null}
                <div class="flex gap-1">
                  <dt>Recorded</dt>
                  <dd class="font-medium text-foreground">
                    {formatDuration(week.totalMinutes)}
                  </dd>
                </div>
              {/if}
              {#if week.submittedAt}
                <div class="flex gap-1">
                  <dt>Signed file sent</dt>
                  <dd class="text-foreground">{formatDate(week.submittedAt)}</dd>
                </div>
              {/if}
              {#if week.returnReason}
                <div class="grid gap-0.5">
                  <dt class="font-medium text-danger-ink">Adviser reason</dt>
                  <dd class="text-foreground">{week.returnReason}</dd>
                </div>
              {/if}
            </dl>

            <div class="mt-3 flex flex-wrap gap-2">
              <Button href={`/student/war/${week.id}`} size="lg" variant="outline">
                {week.status === "draft" ? "Open the draft" : "Open the week"}
              </Button>
              {#if week.status === "returned"}
                <Button href={`/student/war/${week.id}`} size="lg">
                  Upload the corrected week
                </Button>
              {/if}
              {#if week.signedFile}
                <Button href={week.signedFile.href} size="lg" variant="ghost">
                  Download the signed file
                </Button>
              {/if}
            </div>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
