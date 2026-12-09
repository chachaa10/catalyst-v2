<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { untrack } from "svelte";
  import { z } from "zod";
  import { invalidateAll } from "$app/navigation";
  import DownloadIcon from "@lucide/svelte/icons/download";

  import {
    Banner,
    EmptyState,
    FileUpload,
    StatusBadge
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    formatDate,
    formatDuration,
    formatHoursTarget,
    narrativeTone,
    statusLabel
  } from "#lib/ojt/format.js";
  import { narrativeSchema } from "#lib/ojt/war-schema.js";

  import type { PageProps } from "./$types";
  import { sendRecordUpload } from "./upload-action.js";
  import type { RecordsFailure } from "./upload-action.js";

  let { data, form: actionForm }: PageProps = $props();

  const isRecordsFailure = (value: unknown): value is RecordsFailure =>
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string";

  const records = $derived(
    data.records.ok &&
    "value" in data.records &&
    data.records.value !== undefined
      ? data.records.value
      : null
  );

  const failureSchema = z.object({
    failure: z.object({ message: z.string() }),
  });

  type RecordsResult = PageProps["data"]["records"];

  const failureMessage = (value: RecordsResult) => {
    const parsed = failureSchema.safeParse(value);

    return parsed.success ? parsed.data.failure.message : "";
  };

  const history = $derived(
    records === null
      ? []
      : records.narrative.toSorted(
          (left, right) => right.revision - left.revision
        )
  );

  
  const newest = $derived(history[0] ?? null);
  const accepted = $derived(newest?.status === "accepted");
  const waiting = $derived(newest?.status === "in_review");
  const returned = $derived(newest?.status === "returned");

  
  const canSend = $derived(
    records !== null && records.pefOpen && !accepted && !waiting
  );

  const recordedHeadline = $derived.by(() => {
    const minutes = records?.hours.recordedMinutes ?? 0;

    if (minutes >= 60) {
      return { unit: "h", value: Math.floor(minutes / 60) };
    }

    return { unit: "min", value: minutes };
  });

  const hoursPercent = $derived.by(() => {
    if (records === null || records.hours.targetMinutes === null) {
      return null;
    }

    if (records.hours.targetMinutes === 0) {
      return 100;
    }

    return Math.min(
      100,
      Math.round(
        (records.hours.recordedMinutes / records.hours.targetMinutes) * 100
      )
    );
  });

  const initialFailure = untrack(() =>
    isRecordsFailure(actionForm) ? actionForm : null
  );

  const initialNotice = untrack(() =>
    actionForm && "notice" in actionForm ? String(actionForm.notice) : ""
  );

  let failure = $state<RecordsFailure | null>(initialFailure);
  let notice = $state(initialNotice);
  let element: HTMLFormElement | undefined;

  const rememberForm = (node: HTMLFormElement) => {
    element = node;

    return () => {
      element = undefined;
    };
  };

  const editor = createForm(() => ({
    defaultValues: { acknowledged: false },
    onSubmit: async ({ formApi }) => {
      if (!element) {
        return;
      }

      failure = null;
      notice = "";
      const result = await sendRecordUpload(new FormData(element));

      if (!result.ok) {
        ({ failure } = result);

        return;
      }

      ({ notice } = result);
      formApi.reset({ acknowledged: false });

      if (element) {
        element.reset();
      }

      await invalidateAll();
    },
    validators: { onSubmit: narrativeSchema },
  }));

  const acknowledgeErrors = $derived(
    editor.state.fieldMeta.acknowledged?.errors ?? []
  );
</script>

<svelte:head>
  <title>OJT records · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    description="The PEF opens when your recorded hours reach the confirmed program target. Your adviser decides the finished report last."
    title="Finish OJT"
    titleClass="text-wallet-deep"
  />

  {#if failure}
    <Banner description={failure.error} tone="error" />
  {/if}
  {#if notice && !waiting}
    <Banner
      description={notice}
      title="Receipt: the adviser holds your report"
      tone="success"
    />
  {/if}
  {#if !data.records.ok}
    <Banner
      description={failureMessage(data.records)}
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

    <section
      aria-labelledby="pef-heading"
      class="rounded-2xl bg-card p-5 sm:p-6"
    >
      <h2 id="pef-heading" class="text-lg font-semibold text-wallet-deep">
        Performance Evaluation Form
      </h2>
      <div class="mt-5 space-y-4">
        <div>
          <p class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span
              class="text-4xl font-semibold tabular-nums tracking-[-0.02em] text-wallet-deep sm:text-5xl"
            >
              {recordedHeadline.value}
            </span>
            <span class="text-xl font-semibold text-wallet-accent">
              {recordedHeadline.unit} recorded
            </span>
          </p>
          <p
            class="mt-2 text-sm font-normal tabular-nums text-muted-foreground"
          >
            Recorded {formatDuration(records.hours.recordedMinutes)}. Program target {formatHoursTarget(records.hours.targetMinutes)}.
          </p>
          {#if records.hours.targetMinutes !== null && hoursPercent !== null}
            <div
              class="mt-4 h-3 rounded-full bg-primary-soft"
              role="progressbar"
              aria-label={`Hours progress: ${formatDuration(records.hours.recordedMinutes)} recorded of ${formatHoursTarget(records.hours.targetMinutes)} target`}
              aria-valuemin={0}
              aria-valuemax={records.hours.targetMinutes}
              aria-valuenow={Math.min(
                records.hours.recordedMinutes,
                records.hours.targetMinutes
              )}
              aria-valuetext={`${formatDuration(records.hours.recordedMinutes)} recorded of ${formatHoursTarget(records.hours.targetMinutes)} target`}
            >
              <div
                class="h-full rounded-full bg-wallet-accent"
                style:width={`${hoursPercent}%`}
              ></div>
            </div>
            <div
              class="mt-2 flex justify-between text-meta font-normal tabular-nums text-muted-foreground"
            >
              <span>0 h</span>
              <span>{formatHoursTarget(records.hours.targetMinutes)} target</span>
            </div>
          {/if}
        </div>
        {#if records.pefOpen && records.pefTemplate}
          <p class="max-w-[65ch] text-sm font-normal text-muted-foreground">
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
        <p class="max-w-[65ch] text-sm font-normal text-muted-foreground">
          The adviser signs first. Then the supervisor evaluates and signs the same form.
        </p>
      </div>
    </section>

    <section
      aria-labelledby="send-heading"
      class="rounded-2xl bg-card p-5 sm:p-6"
    >
      <h2 id="send-heading" class="text-lg font-semibold text-wallet-deep">
        Send the finished Narrative Report
      </h2>
      <p class="mt-1 max-w-[65ch] text-sm font-normal text-muted-foreground">
        One PDF with the initial documents, the Ledger, the signed WARs, and the signed PEF. Catalyst does not merge the files.
      </p>
      <div class="mt-4">
        {#if accepted}
          <p class="text-sm font-normal text-muted-foreground">
            The report is accepted. No further upload is needed.
          </p>
        {:else if waiting}
          <p class="text-sm font-normal text-muted-foreground">
            A report waits for the adviser. A new send opens after the adviser returns it.
          </p>
        {:else if !records.pefOpen}
          <Banner
            description="The report carries the signed PEF, so the send waits for the PEF download."
            title="The send is closed"
            tone="warning"
          />
        {:else if canSend}
          <editor.Field name="acknowledged">
            {#snippet children(field)}
              <form
                action="?/upload"
                {@attach rememberForm}
                class="grid max-w-[40rem] gap-4"
                enctype="multipart/form-data"
                method="POST"
                novalidate
                onsubmit={(event) => {
                  event.preventDefault();
                  if (!editor.state.isSubmitting) {
                    void editor.handleSubmit();
                  }
                }}
              >
                <input name="assignment" type="hidden" value={data.scope.assignmentId} />
                <FileUpload
                  description="One PDF, up to 10 MB."
                  id="narrative-file"
                  label="Finished OJT Narrative Report"
                  name="file"
                />
                <div class="grid gap-1.5">
                  <div class="flex items-start gap-2">
                    <Checkbox
                      aria-invalid={acknowledgeErrors.length > 0}
                      id="narrative-ack"
                      name={field.name}
                      value="on"
                      checked={field.state.value}
                      onCheckedChange={(checked) => field.handleChange(checked === true)}
                    />
                    <Label class="text-sm font-normal text-foreground" for="narrative-ack">
                      The report holds the initial documents, the Ledger, the signed WARs, and the signed PEF.
                    </Label>
                  </div>
                  {#if acknowledgeErrors.length > 0}
                    <p class="text-sm font-normal text-danger" role="alert">
                      {String(acknowledgeErrors[0]?.message ?? acknowledgeErrors[0])}
                    </p>
                  {/if}
                </div>
                <div class="flex justify-end">
                  <Button disabled={editor.state.isSubmitting} size="lg" type="submit">
                    Submit the finished report
                  </Button>
                </div>
              </form>
            {/snippet}
          </editor.Field>
        {/if}
      </div>
    </section>

    {#if history.length > 0}
      <section
        aria-labelledby="history-heading"
        class="rounded-2xl bg-card p-5 sm:p-6"
      >
        <h2 id="history-heading" class="text-lg font-semibold text-wallet-deep">
          Report history
        </h2>
        <p class="mt-1 max-w-[65ch] text-sm font-normal text-muted-foreground">
          Every revision stays. The target of each decision stays with its revision.
        </p>
        <div class="divide-y divide-border">
          {#each history as row (row.id)}
            <div class="py-4 first:pt-4 last:pb-0">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-semibold tabular-nums text-wallet-deep">
                  Revision {row.revision}
                </p>
                <div class="flex items-center gap-3">
                  {#if row.recordedMinutes !== null}
                    <span
                      class="text-sm font-semibold tabular-nums text-success-ink"
                    >
                      +{formatDuration(row.recordedMinutes)}
                    </span>
                  {/if}
                  <StatusBadge label={statusLabel(row.status)} tone={narrativeTone[row.status]} />
                </div>
              </div>
              <div class="mt-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <p class="text-sm font-normal text-muted-foreground tabular-nums">
                  Sent {formatDate(row.submittedAt)}{#if row.decidedAt}
                    · decided {formatDate(row.decidedAt)}
                  {/if}
                </p>
                {#if row.targetMinutes !== null}
                  <p class="text-sm font-normal text-muted-foreground tabular-nums sm:ml-auto sm:text-right">
                    {row.recordedMinutes === null
                      ? `The program target was ${formatHoursTarget(row.targetMinutes)} at the decision.`
                      : `Recorded ${formatDuration(row.recordedMinutes)} against the target ${formatHoursTarget(row.targetMinutes)} at the decision.`}
                  </p>
                {/if}
              </div>
              {#if row.targetMinutes !== null && records.hours.targetMinutes !== null && row.targetMinutes !== records.hours.targetMinutes}
                <p class="mt-1 max-w-[65ch] text-sm font-normal text-foreground tabular-nums">
                  The program target is now {formatHoursTarget(records.hours.targetMinutes)}. This revision keeps the target of its decision.
                </p>
              {/if}
              {#if row.returnReason}
                <p class="mt-1 max-w-[65ch] text-sm font-normal text-foreground">
                  Reason: {row.returnReason}
                </p>
              {/if}
              <Button class="mt-2" href={row.file.href} size="sm" variant="ghost">
                Download the file
              </Button>
            </div>
          {/each}
        </div>
      </section>
    {:else}
      <EmptyState
        description="The history shows each upload and the adviser decision."
        title="No report uploaded yet"
      />
    {/if}
  {/if}
</div>
