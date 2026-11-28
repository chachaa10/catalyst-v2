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

  /** The newest revision is the state of the report that the student reads. */
  const newest = $derived(history[0] ?? null);
  const accepted = $derived(newest?.status === "accepted");
  const waiting = $derived(newest?.status === "in_review");
  const returned = $derived(newest?.status === "returned");

  /** The send needs the signed PEF, so the send waits for the PEF gate. */
  const canSend = $derived(
    records !== null &&
      records.pefOpen &&
      !accepted &&
      !waiting
  );
</script>

<svelte:head>
  <title>OJT records · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="The PEF opens when your recorded hours reach the confirmed program target. Your adviser decides the finished report last."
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
    {#if waiting && newest}
      <Banner
        description={`Received ${newest.file.fileName} on ${formatDate(newest.submittedAt)}. Next: your adviser decides. A receipt is not an acceptance. OJT ends only when the adviser accepts.`}
        title="Receipt: the adviser holds your report"
        tone="success"
      />
    {:else if returned && newest}
      <Banner
        description={`Reason: ${newest.returnReason ?? "No reason was recorded."} Fix the items and send the full corrected set. The earlier versions stay below.`}
        title={`The adviser returned revision ${newest.revision}`}
        tone="error"
      />
    {:else if accepted && newest}
      <Banner
        description={`Receipt ${newest.file.fileName}. The adviser accepted revision ${newest.revision} on ${formatDate(newest.decidedAt)}. OJT is complete. The official grade stays with the school.`}
        title="OJT complete"
        tone="success"
      />
    {/if}

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Performance Evaluation Form</CardTitle>
        <CardDescription>
          Recorded {formatDuration(records.hours.recordedMinutes)}. Program target {formatHoursTarget(records.hours.targetMinutes)}.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#if records.pefOpen && records.pefTemplate}
          <p class="text-sm text-muted-foreground">
            The download is open because the recorded hours reach the confirmed target.
          </p>
          <Button href={records.pefTemplate.file.href} size="lg" variant="outline">
            <DownloadIcon class="size-4" aria-hidden="true" />
            Download the PEF
          </Button>
        {:else}
          <Banner
            description={records.pefBlockedReason ?? "The PEF download is closed until the recorded hours reach the program target."}
            title="The PEF download is closed"
            tone="warning"
          />
        {/if}
        <p class="text-[13px] leading-5 text-muted-foreground">
          The adviser signs first. Then the supervisor evaluates and signs the same form.
        </p>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Send the finished Narrative Report</CardTitle>
        <CardDescription>
          One PDF with the initial documents, the Ledger, the signed WARs, and the signed PEF. Catalyst does not merge the files.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {#if accepted}
          <p class="text-sm text-muted-foreground">
            The report is accepted. No further upload is needed.
          </p>
        {:else if waiting}
          <p class="text-sm text-muted-foreground">
            A report waits for the adviser. A new send opens after the adviser returns it.
          </p>
        {:else if !records.pefOpen}
          <Banner
            description="The report carries the signed PEF, so the send waits for the PEF download."
            title="The send is closed"
            tone="warning"
          />
        {:else if canSend}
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
              <Button size="lg" type="submit">Submit the finished report</Button>
            </div>
          </form>
        {/if}
      </CardContent>
    </Card>

    {#if history.length > 0}
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Report history</CardTitle>
          <CardDescription>
            Every revision stays. The target of each decision stays with its revision.
          </CardDescription>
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
              {#if row.targetMinutes !== null}
                <p class="mt-1 text-[13px] text-muted-foreground">
                  {row.recordedMinutes === null
                    ? `The program target was ${formatHoursTarget(row.targetMinutes)} at the decision.`
                    : `Recorded ${formatDuration(row.recordedMinutes)} against the target ${formatHoursTarget(row.targetMinutes)} at the decision.`}
                </p>
                {#if records.hours.targetMinutes !== null && row.targetMinutes !== records.hours.targetMinutes}
                  <p class="mt-1 text-[13px] leading-5 text-foreground">
                    The program target is now {formatHoursTarget(records.hours.targetMinutes)}. This revision keeps the target of its decision.
                  </p>
                {/if}
              {/if}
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
