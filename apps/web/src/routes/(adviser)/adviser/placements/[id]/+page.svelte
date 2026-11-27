<script lang="ts">
  import { enhance } from "$app/forms";

  import {
    Banner,
    ConfirmDialog,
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
    clearanceTone,
    formatDate,
    formatDateRange,
    formatDuration,
    formatHoursTarget,
    narrativeTone,
    statusLabel,
    warTone
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const placement = $derived(data.placement);
  const openNarratives = $derived(
    placement.narratives.filter((row) => row.status === "in_review")
  );

  /** The accept dialog names the student and the effect before the commit. */
  let acceptDialogOpen = $state(false);
  let acceptForm = $state<HTMLFormElement | null>(null);

  const confirmAccept = () => {
    acceptForm?.requestSubmit();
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
        tone={clearanceTone[placement.clearanceState]}
      />
      <Button href="/adviser/placements" variant="outline">Back to the students</Button>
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
            <StatusBadge label={statusLabel(week.status)} tone={warTone[week.status]} />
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
              <div class="mt-3 grid gap-3 border-t border-border pt-3">
                <p class="text-[13px] leading-5 text-muted-foreground">
                  An acceptance completes OJT for {placement.studentName}.
                </p>
                <form
                  action="?/decideNarrative"
                  bind:this={acceptForm}
                  method="POST"
                  use:enhance
                >
                  <input name="submissionId" type="hidden" value={narrative.id} />
                  <input name="decision" type="hidden" value="accepted" />
                  <Button
                    disabled={!placement.narrativeGate.open}
                    onclick={() => {
                      acceptDialogOpen = true;
                    }}
                    type="button"
                  >
                    Accept the finished report
                  </Button>
                </form>
                <form action="?/decideNarrative" class="grid gap-2" method="POST" use:enhance>
                  <input name="submissionId" type="hidden" value={narrative.id} />
                  <input name="decision" type="hidden" value="returned" />
                  <div class="grid gap-1.5">
                    <Label for={`reason-${narrative.id}`}>Return with a reason</Label>
                    <Input
                      id={`reason-${narrative.id}`}
                      name="reason"
                      placeholder="The signed PEF is missing."
                    />
                  </div>
                  <div class="flex justify-end">
                    <Button type="submit" variant="outline">Return the report</Button>
                  </div>
                </form>
              </div>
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

<ConfirmDialog
  bind:open={acceptDialogOpen}
  confirmLabel="Accept and complete OJT"
  description={`This completes OJT for ${placement.studentName}. The decision is final, and the official grade stays with the school.`}
  onConfirm={confirmAccept}
  title="Accept the finished Narrative Report?"
/>
