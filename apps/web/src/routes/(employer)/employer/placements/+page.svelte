<script lang="ts">
  import { enhance } from "$app/forms";

  import { Banner, EmptyState, PageHeader, StatusBadge } from "#lib/components/app/index.js";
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
    formatDuration,
    formatHoursTarget,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const placements = $derived(
    data.placements.ok ? data.placements.value : []
  );
</script>

<svelte:head>
  <title>Hosted students · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Name the supervisor who signs the weekly reports. The adviser records the hours and decides completion."
    title="Hosted students"
  />

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}
  {#if !data.placements.ok && data.placements.failure.code === "UNAVAILABLE"}
    <Banner
      description="The server does not list the company placements yet. The adviser records the hours, so ask the school for the signed weekly reports meanwhile."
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
          <CardContent class="space-y-4">
            <p class="text-[13px] text-muted-foreground">
              Recorded {formatDuration(placement.recordedMinutes)} of
              {formatHoursTarget(placement.targetMinutes)}
            </p>

            <form action="?/supervisor" class="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" method="POST" use:enhance>
              <input name="placementId" type="hidden" value={placement.id} />
              <div class="grid gap-1.5">
                <Label for={`supervisor-${placement.id}`}>Supervisor name</Label>
                <Input id={`supervisor-${placement.id}`} name="supervisorName" />
              </div>
              <div class="grid gap-1.5">
                <Label for={`contact-${placement.id}`}>Supervisor contact</Label>
                <Input id={`contact-${placement.id}`} name="supervisorContact" />
              </div>
              <Button type="submit" variant="outline">Save the supervisor</Button>
            </form>

            <form action="?/evaluation" class="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" method="POST" use:enhance>
              <input name="placementId" type="hidden" value={placement.id} />
              <div class="grid gap-1.5">
                <Label for={`evaluation-${placement.id}`}>Supervisor evaluation note</Label>
                <Input
                  id={`evaluation-${placement.id}`}
                  name="note"
                  placeholder="Punctual. Handles user calls with care."
                />
              </div>
              <Button type="submit" variant="outline">Save the note</Button>
            </form>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
