<script lang="ts">
  import { enhance } from "$app/forms";
  import DownloadIcon from "@lucide/svelte/icons/download";

  import {
    Banner,
    EmptyState,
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
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    formatDate,
    formatDuration,
    formatHoursTarget,
    narrativeTone,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const records = $derived(data.records.ok ? data.records.value : null);
  const history = $derived(
    records === null
      ? []
      : records.narrative.toSorted(
          (left, right) => right.revision - left.revision
        )
  );
  const accepted = $derived(
    records !== null && records.narrative.some((row) => row.status === "accepted")
  );
</script>

<svelte:head>
  <title>OJT records · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="The PEF opens when your recorded hours reach the program target. The adviser checks the finished report last."
    title="Finish OJT"
  />

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}
  {#if !data.records.ok}
    <Banner
      description={data.records.failure.message}
      title="The OJT records are not available"
      tone="warning"
    />
  {:else if records}
    {#if accepted}
      <Banner
        description="The adviser accepted the finished Narrative Report. OJT is complete. The official grade stays with the school."
        title="OJT complete"
        tone="success"
      />
    {/if}

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Performance Evaluation Form</CardTitle>
        <CardDescription>
          Recorded {formatDuration(records.hours.recordedMinutes)} of {formatHoursTarget(records.hours.targetMinutes)}.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#if records.pefOpen && records.pefTemplate}
          <p class="text-sm text-muted-foreground">
            Download the form. The adviser signs first, then the supervisor evaluates and signs the same form.
          </p>
          <Button href={records.pefTemplate.file.href} variant="outline">
            <DownloadIcon class="size-4" aria-hidden="true" />
            Download the PEF
          </Button>
        {:else}
          <Banner
            description={`${records.pefBlockedReason ?? "The PEF download is closed until the recorded hours reach the program target."} Recorded ${formatDuration(records.hours.recordedMinutes)} of ${formatHoursTarget(records.hours.targetMinutes)}.`}
            title="The PEF download is closed"
            tone="warning"
          />
        {/if}
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Upload the finished Narrative Report</CardTitle>
        <CardDescription>
          One PDF with the initial documents, the Ledger, the signed WARs, and the signed PEF. Catalyst does not merge the files.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {#if accepted}
          <p class="text-sm text-muted-foreground">
            The report is accepted. No further upload is needed.
          </p>
        {:else}
          <form
            action="?/upload"
            class="grid gap-4"
            enctype="multipart/form-data"
            method="POST"
            use:enhance
          >
            <FileUpload
              description="One PDF, up to 10 MB."
              id="narrative-file"
              label="Finished OJT Narrative Report"
              name="file"
            />
            <div class="flex items-start gap-2">
              <Checkbox id="narrative-ack" name="acknowledged" />
              <Label class="text-[13px] font-normal" for="narrative-ack">
                The report holds the initial documents, the Ledger, the signed WARs, and the signed PEF.
              </Label>
            </div>
            <div class="flex justify-end">
              <Button type="submit">Submit the finished report</Button>
            </div>
          </form>
        {/if}
      </CardContent>
    </Card>

    {#if history.length > 0}
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Report history</CardTitle>
        </CardHeader>
        <CardContent class="grid gap-3">
          {#each history as row (row.id)}
            <div class="rounded-lg border border-border bg-card p-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-semibold text-foreground">
                  Revision {row.revision}
                </p>
                <StatusBadge label={statusLabel(row.status)} tone={narrativeTone[row.status]} />
              </div>
              <p class="mt-1 text-[13px] text-muted-foreground">
                Sent {formatDate(row.submittedAt)}
                {#if row.decidedAt}
                  · decided {formatDate(row.decidedAt)}
                {/if}
              </p>
              {#if row.returnReason}
                <p class="mt-1 text-[13px] leading-5 text-foreground">
                  Reason: {row.returnReason}
                </p>
              {/if}
              <Button class="mt-2" href={row.file.href} size="sm" variant="ghost">
                Download the file
              </Button>
            </div>
          {/each}
        </CardContent>
      </Card>
    {:else}
      <EmptyState
        description="The history shows each upload and the adviser decision."
        title="No report uploaded yet"
      />
    {/if}
  {/if}
</div>
