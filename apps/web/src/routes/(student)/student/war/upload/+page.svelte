<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";

  import {
    Banner,
    FileUpload,
    StatusBadge
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { z } from "zod";
  import {
    formatDate,
    formatDateRange,
    formatDuration,
    statusLabel,
    warTone
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";
  import { submitUpload } from "./upload-action.js";
  import type { UploadFailure } from "./upload-action.js";

  let { data, form: actionForm }: PageProps = $props();

  const client = useQueryClient();

  const formValuesSchema = z.record(
    z.string(),
    z.union([z.string(), z.number()])
  );

  type FormValues = z.infer<typeof formValuesSchema>;

  const isFormValues = (
    value: FormValues | null | undefined
  ): value is FormValues => formValuesSchema.safeParse(value).success;

  const uploadFailureSchema = z.object({ error: z.string() }).loose();

  const isUploadFailure = (value: unknown): value is UploadFailure =>
    uploadFailureSchema.safeParse(value).success;

  const values = $derived(
    actionForm && "values" in actionForm && isFormValues(actionForm.values)
      ? actionForm.values
      : data.form
  );

  const warStatusSchema = z.enum([
    "draft",
    "hours_recorded",
    "in_review",
    "none",
    "returned",
  ]);

  const warWeekSchema = z.object({
    decidedAt: z.string().nullable(),
    id: z.string(),
    returnReason: z.string().nullable(),
    revision: z.number(),
    signedFile: z
      .object({ fileName: z.string(), href: z.string(), sizeBytes: z.number() })
      .nullable(),
    status: warStatusSchema,
    studentName: z.string(),
    submittedAt: z.string().nullable(),
    totalMinutes: z.number().nullable(),
    weekEnd: z.string(),
    weekNumber: z.number(),
    weekStart: z.string(),
  });

  interface WarWeekSource {
    decidedAt: string | null;
    id: string;
    returnReason: string | null;
    revision: number;
    signedFile: unknown;
    status: string;
    studentName: string;
    submittedAt: string | null;
    totalMinutes: number | null;
    weekEnd: string;
    weekNumber: number;
    weekStart: string;
  }

  const warWeeksOf = (
    value: readonly WarWeekSource[] | null | undefined
  ) => {
    const parsed = z.array(warWeekSchema).safeParse(value);

    return parsed.success ? parsed.data : [];
  };

  const warToneOf = (status: string) => {
    const parsed = warStatusSchema.safeParse(status);

    return parsed.success ? warTone[parsed.data] : undefined;
  };

  const weeks = $derived(
    warWeeksOf(data.weeks).toSorted(
      (left, right) => right.weekNumber - left.weekNumber
    )
  );

  const signedWeekSchema = z.object({
    reportId: z.string(),
    weekEnd: z.string().min(1, "Pick the week end."),
    weekNumber: z.number().min(1, "Start at week 1.").max(52, "A term holds 52 weeks at most."),
    weekStart: z.string().min(1, "Pick the week start."),
  });

  const editor = createForm(() => ({
    defaultValues: {
      reportId: String(values.reportId ?? ""),
      weekEnd: String(values.weekEnd ?? ""),
      weekNumber: Number(values.weekNumber ?? 1),
      weekStart: String(values.weekStart ?? ""),
    },
    onSubmit: async ({ formApi }) => {
      if (!element) {
        return;
      }

      failure = null;
      const body = new FormData(element);

      const result = await submitUpload(client, data.scope, weeks, body);

      if (!result.ok) {
        ({ failure } = result);

        return;
      }

      formApi.reset({
        reportId: "",
        weekEnd: data.form.weekEnd,
        weekNumber: Number(data.form.weekNumber),
        weekStart: data.form.weekStart,
      });
      window.location.assign(result.location);
    },
    validators: { onSubmit: signedWeekSchema },
  }));

  let failure = $state<UploadFailure | null>(
    untrack(() =>
      actionForm && isUploadFailure(actionForm) ? actionForm : null
    )
  );

  let element: HTMLFormElement | undefined;

  const rememberForm = (node: HTMLFormElement) => {
    element = node;

    return () => {
      element = undefined;
    };
  };

  const formErrorSchema = z.union([
    z.string(),
    z.object({ message: z.string() }).loose(),
  ]);

  const formErrorsSchema = z.array(formErrorSchema);

  type FormErrors = z.infer<typeof formErrorsSchema>;

  const isTextFieldError = (entry: FormErrors[number]): entry is string =>
    z.string().safeParse(entry).success;

  type MessageEntries = readonly unknown[] | null | undefined;

  const messages = (errors: MessageEntries) => {
    const parsed = formErrorsSchema.safeParse(errors ?? []);

    return parsed.success
      ? parsed.data.map((entry) =>
          isTextFieldError(entry) ? entry : entry.message
        )
      : [];
  };
</script>

<svelte:head>
  <title>Upload a signed weekly report · Catalyst</title>
  <meta
    name="description"
    content="Upload a supervisor-signed weekly report without a Catalyst draft."
  />
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    backHref="/student/war"
    backLabel="Back to the weeks"
    description="A report that you filled outside Catalyst needs the covered week and one signed PDF. You do not enter the daily rows again."
    title="Upload a signed WAR"
    titleClass="text-wallet-deep"
  />

  {#if failure}
    <Banner description={failure.error} title="The report was not sent" tone="error" />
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
    <section
      aria-labelledby="covered-week-heading"
      class="rounded-2xl bg-card p-5 sm:p-6"
    >
      <h2 id="covered-week-heading" class="text-lg font-semibold text-wallet-deep">
        The covered week
      </h2>
      <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
        Choose the week that the signed report covers. One report covers one week.
      </p>

      <form
        action="?/submit"
        {@attach rememberForm}
        class="mt-6 w-full max-w-[40rem] space-y-8"
        enctype="multipart/form-data"
        method="POST"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          if (!editor.state.isSubmitting) {
            failure = null;
            void editor.handleSubmit();
          }
        }}
      >
        <input name="assignment" type="hidden" value={data.scope.assignmentId} />
        <div class="space-y-4">
          <editor.Field name="weekNumber">
            {#snippet children(field)}
              {@const errors = failure?.errors?.["weekNumber"] ?? messages(field.state.meta.errors)}
              <div class="grid gap-1.5">
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label class="text-sm font-normal text-foreground" for="week-number">Week number</Field.Label>
                  <Input
                    aria-describedby={errors.length ? "week-number-error" : undefined}
                    aria-invalid={errors.length ? true : undefined}
                    id="week-number"
                    max={52}
                    min={1}
                    name={field.name}
                    type="number"
                    value={field.state.value}
                    onblur={field.handleBlur}
                    oninput={(event) =>
                      field.handleChange(Number(event.currentTarget.value))}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="week-number-error" />
                  {/if}
                </Field.Field>
              </div>
            {/snippet}
          </editor.Field>

          <editor.Field name="weekStart">
            {#snippet children(field)}
              {@const errors = failure?.errors?.["weekStart"] ?? messages(field.state.meta.errors)}
              <div class="grid gap-1.5">
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label class="text-sm font-normal text-foreground" for="week-start">Week start</Field.Label>
                  <Input
                    aria-invalid={errors.length ? true : undefined}
                    id="week-start"
                    name={field.name}
                    type="date"
                    value={field.state.value}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} />
                  {/if}
                </Field.Field>
              </div>
            {/snippet}
          </editor.Field>

          <editor.Field name="weekEnd">
            {#snippet children(field)}
              {@const errors = failure?.errors?.["weekEnd"] ?? messages(field.state.meta.errors)}
              <div class="grid gap-1.5">
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label class="text-sm font-normal text-foreground" for="week-end">Week end</Field.Label>
                  <Input
                    aria-invalid={errors.length ? true : undefined}
                    id="week-end"
                    name={field.name}
                    type="date"
                    value={field.state.value}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} />
                  {/if}
                </Field.Field>
              </div>
            {/snippet}
          </editor.Field>

          </div>

          <editor.Field name="reportId">
            {#snippet children(field)}
              <input name={field.name} type="hidden" value={field.state.value} />
            {/snippet}
          </editor.Field>

          <div class="flex min-h-44 w-full flex-col justify-start">
            <FileUpload
              description="One PDF, up to 10 MB. The report must carry the supervisor signature."
              id="signed-war"
              label="Signed weekly report"
              name="file"
            />
          </div>

          <div class="flex justify-end">
            <Button disabled={editor.state.isSubmitting} size="lg" type="submit">
              Submit signed WAR
            </Button>
          </div>
      </form>
    </section>

    <Banner
      description="If Catalyst already holds the week, the upload opens the same week. The hours never count twice."
      tone="info"
    />
  {/if}

  {#if weeks.length > 0}
    <section
      aria-labelledby="weeks-on-record-heading"
      class="rounded-2xl bg-card p-5 sm:p-6"
    >
      <h2
        id="weeks-on-record-heading"
        class="text-lg font-semibold text-wallet-deep"
      >
        Weeks on record
      </h2>
      <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
        A returned week needs a corrected, signed file. A week in review needs no action.
      </p>

      <ul class="mt-2 divide-y divide-border">
        {#each weeks as week (week.id)}
          <li class="flex flex-wrap items-center justify-between gap-2 py-3">
            <div class="min-w-0">
              <p class="text-base font-semibold tabular-nums text-foreground">Week {week.weekNumber}</p>
              <p class="mt-1 text-sm font-normal tabular-nums text-muted-foreground">
                {formatDateRange(week.weekStart, week.weekEnd)}
                {#if week.status === "hours_recorded" && week.totalMinutes !== null}
                  · {formatDuration(week.totalMinutes)} recorded
                {/if}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={statusLabel(week.status)}
                tone={warToneOf(week.status) ?? "neutral"}
              />
              <span class="text-sm font-normal tabular-nums text-muted-foreground">
                Sent {formatDate(week.submittedAt)}
              </span>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>
