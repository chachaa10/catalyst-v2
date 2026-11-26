<script lang="ts">
  import { Banner, EmptyState, PageHeader, StatusBadge } from "#lib/components/app/index.js";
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
    formatDuration,
    formatHoursTarget,
    statusLabel,
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const placements = $derived(data.placements.ok ? data.placements.value : []);
</script>

<svelte:head>
  <title>Hosted students · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="The company names the supervisor who signs the printed weekly reports. The adviser records the hours and decides completion."
    title="Hosted students"
  />

  {#if !data.placements.ok && data.placements.failure.code === "UNAVAILABLE"}
    <Banner
      description="The server does not list the company placements yet. Ask the school for the signed weekly reports meanwhile."
      title="The hosted student list is not open yet"
      tone="info"
    />
  {:else if !data.placements.ok}
    <Banner
      description={data.placements.failure.message}
      title="The placements are not available"
      tone="warning"
    />
  {:else if placements.length === 0}
    <EmptyState
      description="A student appears here after the adviser clears the folder."
      title="No student yet"
    />
  {:else}
    <div class="grid gap-3">
      {#each placements as placement (placement.id)}
        <Card>
          <CardHeader class="gap-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">
                  {placement.studentName}
                </CardTitle>
                <CardDescription>
                  {placement.programCode}
                  {#if placement.startedAt}
                    · started {formatDate(placement.startedAt)}
                  {/if}
                </CardDescription>
              </div>
              <StatusBadge
                label={statusLabel(placement.clearanceState)}
                tone={clearanceTone[placement.clearanceState]}
              />
            </div>
          </CardHeader>
          <CardContent>
            <p class="text-[13px] text-muted-foreground">
              Recorded {formatDuration(placement.recordedMinutes)} of
              {formatHoursTarget(placement.targetMinutes)}
            </p>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The supervisor and the evaluation</CardTitle>
      <CardDescription>
        The supervisor signs each printed weekly report. After the adviser signs the PEF,
        the supervisor evaluates the student and signs the same form on paper.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <p class="text-[13px] leading-5 text-muted-foreground">
        Catalyst holds no company evaluation of its own. The school keeps the signed form.
      </p>
    </CardContent>
  </Card>
</div>
