<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import DownloadIcon from "@lucide/svelte/icons/download";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { z } from "zod";

  import {
    Banner,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/types.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import {
    formatDate,
    formatDateRange,
    formatDuration,
    statusLabel,
    warTone,
  } from "#lib/ojt/format.js";

  import { reasonSchema, warHoursSchema } from "@/routes/(adviser)/adviser/adviser-schemas.js";
  import { emptyQueuePayload } from "@/routes/(adviser)/adviser/reviews/queue.js";
  import {
    reviewQueueOptions,
    writeReviewCase,
  } from "@/routes/(adviser)/adviser/reviews/review-query.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const feedbackSchema = z.object({
    message: z.string().optional(),
    notice: z.string().optional(),
  });

  const warStatusSchema = z.enum([
    "draft",
    "hours_recorded",
    "in_review",
    "none",
    "returned",
  ]);

  const fieldMetaSchema = z.record(
    z.string(),
    z.object({ errors: z.array(z.object({ message: z.string().optional() })) })
  );

  const parsedFeedback = $derived(feedbackSchema.safeParse(form));
  const feedback = $derived(parsedFeedback.success ? parsedFeedback.data : null);
  const week = $derived(data.week);
  const weekStatus = $derived(warStatusSchema.safeParse(week.status));
  const decidable = $derived(weekStatus.success && weekStatus.data === "in_review");

  const weekTone = $derived(
    (weekStatus.success ? warTone[weekStatus.data] : "neutral") satisfies StatusTone
  );

  const client = useQueryClient();
  const options = $derived(reviewQueueOptions(client, data.scope, emptyQueuePayload));

  const change = $derived.by(() => ({
    focusId: `review-war-${week.id}`,
    pendingLabel: "Saving the decision",
    removeOnSuccess: true,
  }));

  let failure = $state("");

  const write = async (action: string, values: Record<string, string>) => {
    const answer = await writeReviewCase(client, options, data.scope, {
      action,
      assignmentId: data.scope.assignmentId,
      change,
      values,
    });

    if (!answer.ok) {
      failure = answer.error;

      return false;
    }

    failure = "";

    return true;
  };

  const hoursForm = createForm(() => ({
    defaultValues: {
      assignment: data.scope.assignmentId,
      hours: "",
      minutes: "",
    },
    onSubmit: async ({ value, formApi }) => {
      if (await write("recordHours", value)) {
        formApi.reset({ assignment: data.scope.assignmentId, hours: "", minutes: "" });
      }
    },
    validators: {
      onChange: warHoursSchema,
      onSubmit: warHoursSchema,
    },
  }));

  const returnForm = createForm(() => ({
    defaultValues: { assignment: data.scope.assignmentId, reason: "" },
    onSubmit: async ({ value, formApi }) => {
      if (await write("returnForCorrection", value)) {
        formApi.reset({ assignment: data.scope.assignmentId, reason: "" });
      }
    },
    validators: {
      onChange: reasonSchema,
      onSubmit: reasonSchema,
    },
  }));

  const hoursMeta = hoursForm.useSelector((state) => state.fieldMeta);
  const reasonMeta = returnForm.useSelector((state) => state.fieldMeta);
  const parsedHoursMeta = $derived(fieldMetaSchema.safeParse(hoursMeta.current));
  const parsedReasonMeta = $derived(fieldMetaSchema.safeParse(reasonMeta.current));
  const hoursBusy = hoursForm.useSelector((state) => state.isSubmitting);
  const returnBusy = returnForm.useSelector((state) => state.isSubmitting);

  const firstError = (
    parsed: ReturnType<typeof fieldMetaSchema.safeParse>,
    field: string
  ) => {
    if (!parsed.success) {
      return "";
    }

    for (const error of parsed.data[field]?.errors ?? []) {
      const message = error.message ?? "";

      if (message.length > 0) {
        return message;
      }
    }

    return "";
  };
</script>

<svelte:head>
  <title>Week {week.weekNumber} review · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${week.studentName} · week ${week.weekNumber} · ${formatDateRange(week.weekStart, week.weekEnd)}`}
    title="Review the signed report"
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(week.status)} tone={weekTone} />
      <Button href={data.back.href} size="lg" variant="outline">{data.back.label}</Button>
    {/snippet}
  </PageHeader>

  {#if feedback?.message || failure}
    <Banner description={failure || feedback?.message || ""} tone="error" />
  {/if}
  {#if feedback?.notice}
    <Banner description={feedback.notice} tone="success" />
  {/if}

  <div class="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The signed file</CardTitle>
        <CardDescription>
          Download the file first. Check the week, the supervisor signature, and the total.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if week.signedFile}
          <div class="rounded-lg border border-border bg-muted/50 p-3 text-sm">
            <p class="font-medium text-foreground">{week.signedFile.fileName}</p>
            <p class="text-muted-foreground">
              {Math.ceil(week.signedFile.sizeBytes / 1024)} KB
            </p>
          </div>
          <Button href={week.signedFile.href} size="lg" variant="outline">
            <DownloadIcon class="size-4" aria-hidden="true" />
            Download the signed report
          </Button>
        {:else}
          <Banner description="Catalyst holds no file for this report." tone="warning" />
        {/if}

        <dl class="grid gap-2 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Student</dt>
            <dd class="font-medium text-foreground">{week.studentName}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Host company</dt>
            <dd class="font-medium text-foreground">{week.hostName ?? "Not recorded"}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Department</dt>
            <dd class="text-foreground">{week.department ?? "Not stated"}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Supervisor</dt>
            <dd class="text-foreground">{week.supervisorName ?? "Not stated"}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Revision</dt>
            <dd class="text-foreground">{week.revision}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <dt class="text-muted-foreground">Arrived</dt>
            <dd class="text-foreground">{formatDate(week.submittedAt)}</dd>
          </div>
          {#if week.totalMinutes !== null}
            <div class="flex flex-wrap items-center justify-between gap-2">
              <dt class="text-muted-foreground">Hours on record</dt>
              <dd class="font-semibold text-foreground">
                {formatDuration(week.totalMinutes)}
              </dd>
            </div>
          {/if}
        </dl>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The decision</CardTitle>
        <CardDescription>
          Enter the total that the signed report shows. The draft total never fills this field.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-6">
        {#if decidable}
          <form
            action="?/recordHours"
            class="grid gap-3"
            method="POST"
            novalidate
            onsubmit={(event) => {
              event.preventDefault();
              if (!hoursBusy.current) {
                void hoursForm.handleSubmit();
              }
            }}
          >
            <input name="assignment" type="hidden" value={data.scope.assignmentId} />
            <div class="grid gap-3 sm:grid-cols-[6rem_6rem_auto] sm:items-end">
              <hoursForm.Field name="hours">
                {#snippet children(field)}
                  {@const error = firstError(parsedHoursMeta, "hours")}
                  <Field.Field data-invalid={error ? true : undefined}>
                    <Field.Label for="hours">Hours</Field.Label>
                    <Input
                      aria-describedby={error ? "hours-error" : undefined}
                      aria-invalid={error ? "true" : undefined}
                      class="w-24"
                      id="hours"
                      max={400}
                      min={0}
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      type="number"
                      value={field.state.value}
                    />
                    {#if error}
                      <Field.Error id="hours-error" errors={[{ message: error }]} />
                    {/if}
                  </Field.Field>
                {/snippet}
              </hoursForm.Field>
              <hoursForm.Field name="minutes">
                {#snippet children(field)}
                  {@const error = firstError(parsedHoursMeta, "minutes")}
                  <Field.Field data-invalid={error ? true : undefined}>
                    <Field.Label for="minutes">Minutes</Field.Label>
                    <Input
                      aria-describedby={error ? "minutes-error" : undefined}
                      aria-invalid={error ? "true" : undefined}
                      class="w-24"
                      id="minutes"
                      max={59}
                      min={0}
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      type="number"
                      value={field.state.value}
                    />
                    {#if error}
                      <Field.Error id="minutes-error" errors={[{ message: error }]} />
                    {/if}
                  </Field.Field>
                {/snippet}
              </hoursForm.Field>
              <Button class="w-full sm:w-auto" disabled={hoursBusy.current} size="lg" type="submit">
                Record hours
              </Button>
            </div>
            <p class="text-[13px] text-muted-foreground">
              The hours count once toward the program target.
            </p>
          </form>

          <form
            action="?/returnForCorrection"
            class="grid gap-3 border-t border-border pt-4"
            method="POST"
            novalidate
            onsubmit={(event) => {
              event.preventDefault();
              if (!returnBusy.current) {
                void returnForm.handleSubmit();
              }
            }}
          >
            <input name="assignment" type="hidden" value={data.scope.assignmentId} />
            <returnForm.Field name="reason">
              {#snippet children(field)}
                {@const error = firstError(parsedReasonMeta, "reason")}
                <Field.Field data-invalid={error ? true : undefined}>
                  <Field.Label for="return-reason">Return for correction</Field.Label>
                  <Input
                    aria-describedby={error ? "return-reason-error" : undefined}
                    aria-invalid={error ? "true" : undefined}
                    id="return-reason"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    placeholder="The weekly total does not match the daily hours."
                    value={field.state.value}
                  />
                  {#if error}
                    <Field.Error id="return-reason-error" errors={[{ message: error }]} />
                  {:else}
                    <p class="text-[13px] text-muted-foreground">
                      Name the problem. The student gets a new signature and uploads the corrected file.
                    </p>
                  {/if}
                </Field.Field>
              {/snippet}
            </returnForm.Field>
            <div class="flex justify-end">
              <Button disabled={returnBusy.current} size="lg" type="submit" variant="outline">
                Return the report
              </Button>
            </div>
          </form>
        {:else}
          <Banner
            description={
              week.status === "hours_recorded"
                ? "The hours are already recorded for this week. A second decision is not allowed."
                : "The report is back with the student. No decision is open on this revision."
            }
            tone="info"
          />
        {/if}
      </CardContent>
    </Card>
  </div>

  {#if week.history.length > 0}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">History</CardTitle>
        <CardDescription>
          The earlier file and reason stay on record.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol class="grid gap-2">
          {#each week.history as entry (entry.id)}
            <li class="rounded-lg border border-border bg-card p-3 text-sm">
              <p class="font-semibold text-foreground">Revision {entry.revision}</p>
              <p class="text-[13px] text-muted-foreground">
                Sent {formatDate(entry.submittedAt)}
                {#if entry.decidedAt}
                  · decided {formatDate(entry.decidedAt)}
                {/if}
                · {statusLabel(entry.decision)}
              </p>
              {#if entry.recordedMinutes !== null}
                <p class="text-[13px] text-foreground">
                  {formatDuration(entry.recordedMinutes)} recorded
                </p>
              {/if}
              {#if entry.returnReason}
                <p class="text-[13px] leading-5 text-foreground">
                  Reason: {entry.returnReason}
                </p>
              {/if}
            </li>
          {/each}
        </ol>
      </CardContent>
    </Card>
  {/if}
</div>
