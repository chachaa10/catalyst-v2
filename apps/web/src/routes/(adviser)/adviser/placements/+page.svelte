<script lang="ts">
  import { z } from "zod";

  import { Banner, EmptyState, PageHeader, StatusBadge } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import {
    clearanceTone,
    formatDate,
    formatDuration,
    formatHoursTarget,
    narrativeTone,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const placements = $derived(data.placements.ok ? data.placements.value : []);
  const clearances = $derived(data.clearances.ok ? data.clearances.value : []);
  const narratives = $derived(data.narratives.ok ? data.narratives.value : []);

  const failureSchema = z.object({
    failure: z.object({ message: z.string() }),
  });

  type OjtFailureResult =
    | PageProps["data"]["placements"]
    | PageProps["data"]["clearances"]
    | PageProps["data"]["narratives"];

  const failureMessage = (value: OjtFailureResult) => {
    const parsed = failureSchema.safeParse(value);

    return parsed.success ? parsed.data.failure.message : "";
  };

  const clearanceStateSchema = z.enum([
    "cleared",
    "needs_review",
    "none",
    "returned",
  ]);

  const toneFor = (state: string) => {
    const parsed = clearanceStateSchema.safeParse(state);

    return parsed.success ? clearanceTone[parsed.data] : undefined;
  };
</script>

<svelte:head>
  <title>Students and folders · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Your assigned students. The folder check clears a student to start. The finished report needs recorded hours at the target."
    title="Students and folders"
  />

  {#if !data.placements.ok}
    <Banner
      description={failureMessage(data.placements)}
      title="The student list is not available"
      tone="warning"
    />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Initial folders</CardTitle>
      <CardDescription>
        A portal application and an outside company follow the same check.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      {#if !data.clearances.ok}
        <Banner description={failureMessage(data.clearances)} tone="warning" />
      {:else if clearances.length === 0}
        <EmptyState
          description="A folder appears here when the student submits the full set."
          title="No folder waits"
        />
      {:else}
        <ul class="grid gap-3">
          {#each clearances as folder (folder.id)}
            <li class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{folder.studentName}</p>
                <p class="text-[13px] text-muted-foreground">
                  {folder.companyName} · revision {folder.revision} · sent {formatDate(folder.submittedAt)}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <StatusBadge
                  label={statusLabel(folder.state)}
                  tone={toneFor(folder.state) ?? "neutral"}
                />
                <Button href={`/adviser/folders/${folder.id}`} size="sm" variant="outline">
                  Open the folder
                </Button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Students on record</CardTitle>
      <CardDescription>
        Recorded hours come from signed reports only. The journal stays private.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      {#if placements.length === 0}
        <EmptyState
          description="A student appears here after the folder check."
          title="No student yet"
        />
      {:else}
        {#each placements as placement (placement.id)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground">
                {placement.studentName}
              </p>
              <p class="text-[13px] text-muted-foreground">
                {placement.companyName} · {placement.programCode} ·
                {formatDuration(placement.recordedMinutes)} of {formatHoursTarget(placement.targetMinutes)}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <StatusBadge
                label={statusLabel(placement.clearanceState)}
                tone={toneFor(placement.clearanceState) ?? "neutral"}
              />
              <Button href={`/adviser/placements/${placement.id}`} size="sm" variant="outline">
                Open the record
              </Button>
            </div>
          </div>
        {/each}
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Finished Narrative Reports</CardTitle>
      <CardDescription>
        Accept only when the recorded hours meet the current program target.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      {#if !data.narratives.ok}
        <Banner description={failureMessage(data.narratives)} tone="warning" />
      {:else if narratives.length === 0}
        <p class="text-sm text-muted-foreground">No finished report waits.</p>
      {:else}
        {#each narratives as narrative (narrative.id)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground">
                {narrative.studentName}
              </p>
              <p class="text-[13px] text-muted-foreground">
                Revision {narrative.revision} · sent {formatDate(narrative.submittedAt)}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <StatusBadge
                label={statusLabel(narrative.status)}
                tone={narrativeTone[narrative.status]}
              />
              <Button
                href={`/adviser/placements/${narrative.placementId}`}
                size="sm"
                variant="outline"
              >
                Open the report
              </Button>
            </div>
          </div>
        {/each}
      {/if}
    </CardContent>
  </Card>
</div>
