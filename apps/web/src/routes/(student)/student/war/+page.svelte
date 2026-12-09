<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { z } from "zod";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import UploadIcon from "@lucide/svelte/icons/upload";

  import {
    Banner,
    EmptyState,
    StatusBadge
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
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

  const remainingMinutes = $derived(
    hours !== null && hours.targetMinutes !== null
      ? Math.max(0, hours.targetMinutes - hours.recordedMinutes)
      : null
  );

  const balanceMinutes = $derived(
    remainingMinutes ?? hours?.recordedMinutes ?? null
  );

  const balanceHeadline = $derived.by(() => {
    if (balanceMinutes === null) {
      return null;
    }

    if (balanceMinutes >= 60) {
      return { unit: "h", value: Math.floor(balanceMinutes / 60) };
    }

    return { unit: "min", value: balanceMinutes };
  });

  const isEmpty = $derived(current.weeks.ok && weeks.length === 0);
</script>

<svelte:head>
  <title>Weekly reports · Catalyst</title>
  <meta
    name="description"
    content="Your weekly accomplishment reports and the hours the adviser recorded."
  />
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    description="One report for each reporting week. Only the signed report that the adviser records counts toward the target."
    title="Weekly reports"
    titleClass="text-wallet-deep"
  >
    {#snippet actions()}
      {#if !isEmpty}
        <Button href="/student/war/new" size="lg">
          Create WAR
          <ArrowRightIcon class="size-4" aria-hidden="true" />
        </Button>
        <Button href="/student/war/upload" size="lg" variant="outline">
          <UploadIcon class="size-4" aria-hidden="true" />
          Upload signed WAR
        </Button>
      {/if}
    {/snippet}
  </StudentPageHeader>

  <section
    aria-labelledby="recorded-hours-heading"
    class="rounded-2xl bg-card p-5 sm:p-6"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2
        id="recorded-hours-heading"
        class="text-lg font-semibold text-foreground"
      >
        Recorded hours
      </h2>
      {#if hours && hours.targetMinutes !== null}
        <p class="text-sm font-normal text-muted-foreground">
          Target {formatHoursTarget(hours.targetMinutes)}
        </p>
      {/if}
    </div>
    <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
      The adviser records the total on the signed report. A submitted week does not count yet.
    </p>

    <div class="mt-4 space-y-3">
      {#if !current.hours.ok}
        <Banner
          description={current.hours.failure.message}
          title="Hours are not available"
          tone="warning"
        />
      {:else if hours}
        {#if balanceHeadline !== null}
          <p class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span
              class="text-4xl font-semibold tabular-nums tracking-[-0.02em] text-wallet-deep"
            >
              {balanceHeadline.value}
            </span>
            <span class="text-2xl font-semibold text-wallet-accent">
              {balanceHeadline.unit}
              {remainingMinutes !== null ? "left" : "recorded"}
            </span>
          </p>
          <p
            class="mt-1 text-sm font-normal tabular-nums text-muted-foreground"
          >
            {formatDuration(hours.recordedMinutes)} of {formatHoursTarget(
              hours.targetMinutes
            )}
          </p>
        {/if}
        {#if hours.targetMinutes === null}
          <Banner
            description="The school has not confirmed the target for your program. The PEF download and the final report stay closed until it is set."
            tone="info"
          />
        {:else}
          <div
            class="mt-4 h-3 rounded-full bg-primary-soft"
            role="progressbar"
            aria-label="Recorded hours against the program target"
            aria-valuemin={0}
            aria-valuemax={hours.targetMinutes}
            aria-valuenow={Math.min(
              hours.recordedMinutes,
              hours.targetMinutes
            )}
            aria-valuetext={`${formatDuration(hours.recordedMinutes)} recorded of ${formatHoursTarget(hours.targetMinutes)} target`}
          >
            <div
              class="h-full rounded-full bg-wallet-accent"
              style:width={`${percent}%`}
            ></div>
          </div>
          <div
            class="mt-2 flex justify-between text-meta font-normal tabular-nums text-muted-foreground"
          >
            <span>0 h</span>
            <span>{formatHoursTarget(hours.targetMinutes)} target</span>
          </div>
          <div
            class="mt-3 flex flex-wrap items-baseline justify-between gap-2"
          >
            <p class="text-sm font-normal tabular-nums text-muted-foreground">
              {percent}% of the program target
              {#if targetReached}
                · the PEF download is open in OJT records
              {/if}
            </p>
          </div>
        {/if}
      {/if}
    </div>
  </section>

  {#if !isEmpty}
    <p class="max-w-[65ch] text-sm font-normal text-muted-foreground">
      A report that you filled outside Catalyst needs no draft.
    </p>
  {/if}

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
      description="Start a week with a draft, or upload a report that the supervisor already signed."
      title="No weekly report yet"
    >
      {#snippet action()}
        <Button href="/student/war/new" size="lg">
          Create WAR
          <ArrowRightIcon class="size-4" aria-hidden="true" />
        </Button>
        <Button href="/student/war/upload" size="lg" variant="outline">
          <UploadIcon class="size-4" aria-hidden="true" />
          Upload signed WAR
        </Button>
      {/snippet}
    </EmptyState>
  {:else}
    <section
      aria-labelledby="your-weeks-heading"
      class="rounded-2xl bg-card p-5 sm:p-6"
    >
      <h2 id="your-weeks-heading" class="text-lg font-semibold text-foreground">
        Your weeks
      </h2>
      <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
        Each week keeps its own history. A returned week does not count.
      </p>

      <ul class="mt-2 divide-y divide-border">
        {#each weeks as week (week.id)}
          <li class="py-4">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p
                  class="text-base font-semibold tabular-nums text-foreground"
                >
                  Week {week.weekNumber}
                </p>
                <p class="mt-1 text-sm font-normal tabular-nums text-muted-foreground">
                  {formatDateRange(week.weekStart, week.weekEnd)}
                  {#if week.status === "hours_recorded" && week.totalMinutes !== null}
                    <span aria-hidden="true">·</span>
                    <span>Recorded</span>
                    <span class="font-semibold text-foreground">{formatDuration(week.totalMinutes)}</span>
                  {/if}
                  {#if week.submittedAt}
                    <span aria-hidden="true">·</span>
                    Signed file sent {formatDate(week.submittedAt)}
                  {/if}
                </p>
              </div>
              <StatusBadge
                label={statusLabel(week.status)}
                tone={warTone[week.status]}
              />
            </div>

            {#if week.returnReason}
              <div class="mt-2 grid max-w-[65ch] gap-0.5 text-sm">
                <p class="font-semibold text-danger-ink">Adviser reason</p>
                <p class="font-normal text-foreground">{week.returnReason}</p>
              </div>
            {/if}

            <div class="mt-3 flex flex-wrap gap-2">
              <Button href={`/student/war/${week.id}`} size="lg" variant="outline">
                {week.status === "draft" ? "Open the draft" : "Open the week"}
              </Button>
              {#if week.status === "returned"}
                <Button href={`/student/war/${week.id}`} size="lg" variant="outline">
                  Upload the corrected week
                </Button>
              {/if}
              {#if week.signedFile}
                <Button href={week.signedFile.href} size="lg" variant="ghost">
                  Download the signed file
                </Button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>
