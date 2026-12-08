<script lang="ts">
  import { z } from "zod";

  import {
    Banner,
    PageHeader,
    StatusBadge,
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
    clearanceTone,
    formatDate,
    formatDateRange,
    formatDuration,
    formatHoursTarget,
    narrativeTone,
    statusLabel,
    warTone,
  } from "#lib/ojt/format.js";

  import NarrativeDecisionForm from "./narrative-decision-form.svelte";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const placement = $derived(data.placement);

  const openNarratives = $derived(
    placement.narratives.filter((row) => row.status === "in_review")
  );

  const clearanceStateSchema = z.enum([
    "cleared",
    "needs_review",
    "none",
    "returned",
  ]);

  const warStatusSchema = z.enum([
    "draft",
    "hours_recorded",
    "in_review",
    "none",
    "returned",
  ]);

  const clearanceToneFor = (state: string) => {
    const parsed = clearanceStateSchema.safeParse(state);

    return parsed.success ? clearanceTone[parsed.data] : undefined;
  };

  const warToneFor = (status: string) => {
    const parsed = warStatusSchema.safeParse(status);

    return parsed.success ? warTone[parsed.data] : undefined;
  };
</script>

<svelte:head>
  <title>{placement.studentName} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${placement.companyName} · ${placement.programCode} · ${formatDuration(placement.recordedMinutes)} of ${formatHoursTarget(placement.targetMinutes)}`}
    title={placement.studentName}
  >
    {#snippet actions()}
      <StatusBadge
        label={statusLabel(placement.clearanceState)}
        tone={clearanceToneFor(placement.clearanceState) ?? "neutral"}
      />
      <Button href={data.back.href} variant="outline">{data.back.label}</Button>
    {/snippet}
  </PageHeader>

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Signed weeks</CardTitle>
      <CardDescription>
        Hours count once per report. A returned week keeps its history.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-2">
      {#if placement.warWeeks.length === 0}
        <p class="text-sm text-muted-foreground">No weekly report yet.</p>
      {:else}
        {#each placement.warWeeks as week (week.id)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground">Week {week.weekNumber}</p>
              <p class="text-[13px] text-muted-foreground">
                {formatDateRange(week.weekStart, week.weekEnd)}
                {#if week.status === "hours_recorded" && week.totalMinutes !== null}
                  · {formatDuration(week.totalMinutes)} recorded
                {/if}
              </p>
            </div>
            <StatusBadge label={statusLabel(week.status)} tone={warToneFor(week.status) ?? "neutral"} />
          </div>
        {/each}
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Finished Narrative Report</CardTitle>
      <CardDescription>
        Download the report first. An acceptance completes OJT for this student.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      <p class="text-sm text-muted-foreground">
        Recorded {formatDuration(placement.recordedMinutes)}. Program target {formatHoursTarget(placement.targetMinutes)}.
      </p>

      {#if !placement.narrativeGate.open && openNarratives.length > 0}
        <Banner
          description={placement.narrativeGate.reason ?? "The recorded hours do not reach the program target yet."}
          title="The acceptance is closed"
          tone="warning"
        />
      {/if}

      {#if placement.narratives.length === 0}
        <p class="text-sm text-muted-foreground">No finished report uploaded yet.</p>
      {:else}
        {#each placement.narratives as narrative (narrative.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-semibold text-foreground">
                Revision {narrative.revision}
              </p>
              <StatusBadge
                label={statusLabel(narrative.status)}
                tone={narrativeTone[narrative.status]}
              />
            </div>
            <p class="mt-1 text-[13px] text-muted-foreground">
              Sent {formatDate(narrative.submittedAt)}
              {#if narrative.decidedAt}
                · decided {formatDate(narrative.decidedAt)}
              {/if}
            </p>
            {#if narrative.targetMinutes !== null}
              <p class="mt-1 text-[13px] text-muted-foreground">
                {narrative.recordedMinutes === null
                  ? `The program target was ${formatHoursTarget(narrative.targetMinutes)} at the decision.`
                  : `Recorded ${formatDuration(narrative.recordedMinutes)} against the target ${formatHoursTarget(narrative.targetMinutes)} at the decision.`}
              </p>
            {/if}
            {#if narrative.returnReason}
              <p class="mt-1 text-[13px] leading-5 text-foreground">
                Reason: {narrative.returnReason}
              </p>
            {/if}
            <Button class="mt-2" href={narrative.file.href} size="sm" variant="outline">
              Download the report
            </Button>

            {#if narrative.status === "in_review"}
              <NarrativeDecisionForm
                disabled={false}
                gateOpen={placement.narrativeGate.open}
                {narrative}
                scope={data.scope}
                studentName={placement.studentName}
              />
            {/if}
          </div>
        {/each}
      {/if}

      {#if openNarratives.length === 0 && placement.narratives.length > 0}
        <Banner
          description="No finished report waits for a decision."
          tone="info"
        />
      {/if}
    </CardContent>
  </Card>

  {#if placement.clearance}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Folder history</CardTitle>
        <CardDescription>
          The paper copies stay with the school. The portal keeps the result.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-2">
        {#each placement.clearance.submissions as submission (submission.id)}
          <div class="rounded-lg border border-border bg-card p-3 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="font-semibold text-foreground">
                Submission {submission.revision}
              </p>
              <StatusBadge
                label={statusLabel(submission.decision)}
                tone={clearanceTone[submission.decision === "cleared" ? "cleared" : submission.decision === "returned" ? "returned" : "needs_review"]}
              />
            </div>
            <p class="text-[13px] text-muted-foreground">
              Sent {formatDate(submission.submittedAt)}
            </p>
            {#if submission.returnReason}
              <p class="text-[13px] leading-5 text-foreground">
                Reason: {submission.returnReason}
              </p>
            {/if}
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
