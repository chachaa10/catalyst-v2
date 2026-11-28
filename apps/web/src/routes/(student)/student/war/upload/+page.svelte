<script lang="ts">
  import { enhance } from "$app/forms";
  import UploadIcon from "@lucide/svelte/icons/upload";

  import {
    Banner,
    FileUpload,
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

  const values = $derived(
    (form?.values ?? {}) as Record<string, string | undefined>
  );

  const weeks = $derived(
    data.weeks.toSorted((left, right) => right.weekNumber - left.weekNumber)
  );
</script>

<svelte:head>
  <title>Upload a signed weekly report · Catalyst</title>
  <meta
    name="description"
    content="Upload a supervisor-signed weekly report without a Catalyst draft."
  />
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="A report that you filled outside Catalyst needs the covered week and one signed PDF. You do not enter the daily rows again."
    title="Upload a signed WAR"
  >
    {#snippet actions()}
      <Button href="/student/war" size="lg" variant="outline">Back to the weeks</Button>
    {/snippet}
  </PageHeader>

  {#if form?.message}
    <Banner description={form.message} title="The report was not sent" tone="error" />
  {/if}

  {#if data.placementFailure}
    <Banner
      description={data.placementFailure.message}
      title="The placement is not available"
      tone="warning"
    />
  {:else if data.placement === null}
    <Banner
      description="A signed report needs a live placement. The adviser clears your initial folder first."
      title="No live placement"
      tone="warning"
    />
    <Button href="/student/placement" size="lg">Open the initial folder</Button>
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The covered week</CardTitle>
        <CardDescription>
          Choose the week that the signed report covers. One report covers one week.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          action="?/submit"
          class="grid gap-4"
          enctype="multipart/form-data"
          method="POST"
          use:enhance
        >
          <div class="grid gap-3 sm:grid-cols-3">
            <div class="grid gap-1.5">
              <Label for="week-number">Week number</Label>
              <Input
                id="week-number"
                max={52}
                min={1}
                type="number"
                value={values.weekNumber ?? data.form.weekNumber}
                name="weekNumber"
              />
              {#if form?.errors?.weekNumber}
                <p class="text-[13px] font-medium text-danger" role="alert">
                  {form.errors.weekNumber[0]}
                </p>
              {/if}
            </div>
            <div class="grid gap-1.5">
              <Label for="week-start">Week start</Label>
              <Input
                id="week-start"
                type="date"
                value={values.weekStart ?? data.form.weekStart}
                name="weekStart"
              />
              {#if form?.errors?.weekStart}
                <p class="text-[13px] font-medium text-danger" role="alert">
                  {form.errors.weekStart[0]}
                </p>
              {/if}
            </div>
            <div class="grid gap-1.5">
              <Label for="week-end">Week end</Label>
              <Input
                id="week-end"
                type="date"
                value={values.weekEnd ?? data.form.weekEnd}
                name="weekEnd"
              />
              {#if form?.errors?.weekEnd}
                <p class="text-[13px] font-medium text-danger" role="alert">
                  {form.errors.weekEnd[0]}
                </p>
              {/if}
            </div>
          </div>

          <input name="reportId" type="hidden" value="" />

          <FileUpload
            description="One PDF, up to 10 MB. The report must carry the supervisor signature."
            id="signed-war"
            label="Signed weekly report"
            name="file"
          />

          <div class="flex justify-end">
            <Button size="lg" type="submit">
              <UploadIcon class="size-4" aria-hidden="true" />
              Submit signed WAR
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>

    <Banner
      description="If Catalyst already holds the week, the upload opens the same week. The hours never count twice."
      tone="info"
    />
  {/if}

  {#if weeks.length > 0}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Weeks on record</CardTitle>
        <CardDescription>
          A returned week needs a corrected, signed file. A week in review needs no action.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-2">
        {#each weeks as week (week.id)}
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
            <div class="flex items-center gap-2">
              <StatusBadge label={statusLabel(week.status)} tone={warTone[week.status]} />
              <span class="text-[12px] text-muted-foreground">
                Sent {formatDate(week.submittedAt)}
              </span>
            </div>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
