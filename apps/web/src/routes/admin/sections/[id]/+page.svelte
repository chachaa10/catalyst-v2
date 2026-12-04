<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import {
    archiveRecordSchema,
    updateSectionSchema,
  } from "@catalyst-v2/core/academics/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    FormActions,
    LoadingButton,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import { feedback } from "#lib/feedback/register.ts";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";

  import { postAction } from "@/routes/admin/terms/form-action.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const section = $derived(data.section);

  type Values = typeof data.values;

  type FieldErrorsInput = readonly unknown[] | null | undefined;

  interface FormError<FormValues> {
    readonly error?: string | null;
    readonly errors?: Partial<Record<keyof FormValues, string[]>>;
    readonly message?: string;
    readonly values: FormValues;
  }

  const errorTextSchema = z.string();
  const errorObjectSchema = z.looseObject({ message: z.string() });

  const errorMessages = (errors: FieldErrorsInput) => {
    if (errors === null || errors === undefined) {
      return [];
    }

    const messages: string[] = [];

    for (const error of errors) {
      const text = errorTextSchema.safeParse(error);
      const object = errorObjectSchema.safeParse(error);

      if (text.success) {
        messages.push(text.data);
      } else if (object.success) {
        messages.push(object.data.message);
      }
    }

    return messages;
  };

  const isFormError = (value: unknown): value is FormError<Values> =>
    typeof value === "object" &&
    value !== null &&
    "values" in value &&
    value.values !== undefined;

  const initial = untrack(() => (isFormError(form) ? form : null));
  let updateError = $state(initial?.error ?? "");
  let updateElement: HTMLFormElement | undefined;

  const rememberUpdate = (element: HTMLFormElement) => {
    updateElement = element;

    return () => {
      updateElement = undefined;
    };
  };

  const updateForm = createForm(() => ({
    defaultValues: initial?.values ?? data.values,
    onSubmit: async ({ value }) => {
      updateError = (await submitValues("?/update", value)) ?? "";
    },
    onSubmitInvalid: async () => {
      await tick();
      updateElement
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    },
    validators: { onBlur: updateSectionSchema, onSubmit: updateSectionSchema },
  }));

  const isUpdating = updateForm.useSelector((state) => state.isSubmitting);

  let archivePanelOpen = $state(false);
  let restoreOpen = $state(false);
  let archiveError = $state("");
  let confirmPending = $state(false);

  const noticeText = $derived.by(() => {
    if (data.notice === "archived") {
      return "Section archived.";
    }

    if (data.notice === "restored") {
      return "Section restored.";
    }

    if (data.notice === "saved") {
      return feedback.saveSection.announce;
    }

    return null;
  });

  const failurePayloadSchema = z.object({
    message: z.string().trim().min(1),
  });

  const failureText = (
    result: Awaited<ReturnType<typeof postAction>>,
    fallback: string
  ) => {
    if (!result || result.type !== "failure") {
      return fallback;
    }

    const parsed = failurePayloadSchema.safeParse(result.data);

    return parsed.success ? withoutBracketHint(parsed.data.message) : fallback;
  };

  const submitValues = async (action: string, values: Values) => {
    const result = await postAction(action, values);

    return result?.type === "failure"
      ? failureText(result, "The section was not saved. Try again.")
      : "";
  };

  const confirm = async (action: "restore" | "archive", reason: string) => {
    if (confirmPending) {
      return { error: "Wait for the current change to finish.", ok: false };
    }

    confirmPending = true;
    const result = await postAction(`?/${action}`, { reason });
    confirmPending = false;

    if (result?.type === "redirect") {
      return { ok: true };
    }

    if (!result || result.type === "failure" || result.type === "error") {
      return {
        error: failureText(result, "The action did not run. Try again."),
        ok: false,
      };
    }

    return { ok: true };
  };

  const archiveForm = createForm(() => ({
    defaultValues: { reason: "" },
    onSubmit: async ({ value }) => {
      const result = await postAction("?/archive", value);

      if (result?.type === "redirect") {
        archivePanelOpen = false;
        archiveError = "";

        return;
      }

      archiveError = failureText(result, "The section was not archived. Try again.");
    },
    validators: { onSubmit: archiveRecordSchema },
  }));

  const isArchiving = archiveForm.useSelector((state) => state.isSubmitting);

  const courseColumns = $derived<DataTableColumn<(typeof section.courses)[number]>[]>([
    { cell: courseCell, header: "Course", key: "courseCode", sortable: true },
    { cell: adviserCell, header: "Adviser", key: "adviserName", sortable: true },
    { align: "right", cell: courseStudentCell, header: "Students", key: "studentCount", sortable: true },
  ]);

  const studentColumns = $derived<DataTableColumn<(typeof section.students)[number]>[]>([
    { cell: studentIdCell, header: "Student ID", key: "studentId", sortable: true },
    { cell: studentNameCell, header: "Name", key: "name", sortable: true },
  ]);
</script>

<svelte:head>
  <title>{section.code.toUpperCase()} · Catalyst</title>
</svelte:head>

{#snippet courseCell(course: (typeof section.courses)[number])}
  <div class="min-w-0">
    <a class="text-sm font-semibold text-link underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" href={`/admin/section-courses/${course.id}`}>
      {course.courseCode}
    </a>
    <p class="wrap-break-word text-[13px] text-muted-foreground">{course.courseName}</p>
  </div>
{/snippet}

{#snippet adviserCell(course: (typeof section.courses)[number])}
  <span class="text-sm text-muted-foreground">{course.adviserName}</span>
{/snippet}

{#snippet courseStudentCell(course: (typeof section.courses)[number])}
  <span class="text-sm text-muted-foreground tabular-nums">{course.studentCount}</span>
{/snippet}

{#snippet studentIdCell(student: (typeof section.students)[number])}
  <span class="text-sm text-muted-foreground">{student.studentId}</span>
{/snippet}

{#snippet studentNameCell(student: (typeof section.students)[number])}
  <span class="text-sm font-medium text-foreground">{student.name}</span>
{/snippet}

{#snippet noCourses()}
  <EmptyState description="Add the first course and assign an adviser." title="No courses yet">
    {#snippet action()}
      <Button class="h-10" href={`/admin/section-courses/new?section=${section.id}`}>
        <PlusIcon class="size-4" aria-hidden="true" /> Add course
      </Button>
    {/snippet}
  </EmptyState>
{/snippet}

{#snippet noStudents()}
  <EmptyState description="Student records appear here after placement." title="No students in this section" />
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description={`${section.programName} / ${section.termCode.toUpperCase()}`}
    title={section.code.toUpperCase()}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/sections" variant="ghost" class="min-h-11 w-fit -ml-3">
        <ArrowLeft class="size-4" aria-hidden="true" /> Back to sections
      </Button>
    {/snippet}
    {#snippet actions()}
      {#if section.archivedAt}<StatusBadge label="Archived" tone="neutral" />{/if}
      {#if !section.archivedAt}
        <Button class="h-10" href={`/admin/section-courses/new?section=${section.id}`}>
          <PlusIcon class="size-4" aria-hidden="true" /> Add course
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <ActionFeedback
    clearParam="notice"
    notice={noticeText}
    message={updateError || (form && "message" in form ? String(form.message ?? "") : null)}
  />

  {#if section.archivedAt}
    <Banner description="This section sits in the archive." tone="warning" />
  {/if}

  <dl class="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:grid-cols-4 sm:p-5">
    <div><dt class="text-sm font-medium text-muted-foreground">Program</dt><dd class="mt-1 font-semibold break-words tabular-nums">{section.programCode.toUpperCase()}</dd></div>
    <div><dt class="text-sm font-medium text-muted-foreground">Term</dt><dd class="mt-1 font-semibold break-words tabular-nums">{section.termCode.toUpperCase()}</dd></div>
    <div><dt class="text-sm font-medium text-muted-foreground">Courses</dt><dd class="mt-1 font-semibold break-words tabular-nums">{section.courses.length}</dd></div>
    <div><dt class="text-sm font-medium text-muted-foreground">Students</dt><dd class="mt-1 font-semibold break-words tabular-nums">{section.students.length}</dd></div>
  </dl>

  <div class="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
    <div class="space-y-6">
      {#if !section.archivedAt}
        <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Edit section</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Change the section code. The program and term stay the same. Use the
              program code, year level, and section letter. Example: BSIS4A.
            </p>
          </header>
          <form
            method="post"
            action="?/update"
            novalidate
            {@attach rememberUpdate}
            onsubmit={(event) => {
              event.preventDefault();
              if (!isUpdating.current) {
                void updateForm.handleSubmit();
              }
            }}
          >
            <updateForm.Field name="code">
              {#snippet children(field)}
                {@const errors = initial?.errors?.code ?? errorMessages(field.state.meta.errors)}
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label for="code">Section code</Field.Label>
                  <Input
                    aria-describedby={errors.length ? "code-error" : undefined}
                    aria-invalid={errors.length ? true : undefined}
                    autocomplete="off"
                    class="max-w-56 uppercase"
                    id="code"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    placeholder="BSIS4A"
                    value={field.state.value}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="code-error" />
                  {/if}
                </Field.Field>
              {/snippet}
            </updateForm.Field>
            <FormActions class="mt-4">
              <LoadingButton
                class="h-10"
                disabled={isUpdating.current}
                loading={isUpdating.current}
                loadingLabel="Saving changes"
                type="submit"
              >
                Save changes
              </LoadingButton>
            </FormActions>
          </form>
        </section>
      {/if}

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Courses</h2>
          <p class="text-sm text-muted-foreground">{formatCount(section.courses.length, "course")}</p>
        </header>
        <DataTable caption="Section courses" captionHidden columns={courseColumns} empty={noCourses} getRowId={(course) => course.id} rows={section.courses} />
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Students</h2>
          <p class="text-sm text-muted-foreground">{formatCount(section.students.length, "student")}</p>
        </header>
        <DataTable caption="Students in the section" captionHidden columns={studentColumns} empty={noStudents} getRowId={(student) => student.studentId} rows={section.students} />
      </section>
    </div>

    <aside class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Section record</h2></header>
        <dl class="divide-y divide-border text-sm">
          <div class="flex items-start justify-between gap-4 py-3"><dt class="text-muted-foreground">Code</dt><dd class="font-medium uppercase">{section.code}</dd></div>
          <div class="flex items-start justify-between gap-4 py-3"><dt class="text-muted-foreground">Program</dt><dd class="text-right font-medium">{section.programCode.toUpperCase()}</dd></div>
          <div class="flex items-start justify-between gap-4 py-3"><dt class="text-muted-foreground">Term</dt><dd class="font-medium uppercase">{section.termCode}</dd></div>
        </dl>
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        {#if section.archivedAt}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Restore section</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">Restored sections return to the active list.</p>
          </header>
          
          <form action="?/restore" method="post">
            <Button
              class="h-10"
              disabled={confirmPending}
              onclick={(event) => {
                event.preventDefault();
                restoreOpen = true;
              }}
              type="submit"
              variant="secondary"
            >
              Restore section
            </Button>
          </form>
        {:else}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Archive section</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">Archive the section to hide it from lists.</p>
          </header>
          {#if archivePanelOpen}
            <form
              class="grid gap-3"
              method="post"
              action="?/archive"
              novalidate
              onsubmit={(event) => {
                event.preventDefault();
                if (!isArchiving.current) {
                  void archiveForm.handleSubmit();
                }
              }}
            >
              <archiveForm.Field name="reason">
                {#snippet children(field)}
                  {@const errors = errorMessages(field.state.meta.errors)}
                  <div class="grid gap-1.5">
                    <Label class="font-semibold text-foreground" for="archive-reason">Reason</Label>
                    <Textarea
                      aria-describedby={errors.length || archiveError ? "archive-reason-error" : undefined}
                      aria-invalid={errors.length || archiveError ? "true" : undefined}
                      id="archive-reason"
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      placeholder="Why does this section close?"
                      value={field.state.value}
                    />
                    {#if errors.length}
                      <Field.Error errors={errors.map((message) => ({ message }))} id="archive-reason-error" />
                    {/if}
                  </div>
                {/snippet}
              </archiveForm.Field>
              {#if archiveError}
                <p class="flex items-start gap-2 text-sm font-medium text-danger-ink" id="archive-reason-error" role="alert">
                  <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {archiveError}
                </p>
              {/if}
              <div class="flex flex-wrap items-center gap-2">
                <LoadingButton class="h-10" disabled={isArchiving.current} loading={isArchiving.current} loadingLabel="Archiving section" type="submit" variant="destructive">Archive section</LoadingButton>
                <Button class="h-10" onclick={() => { archivePanelOpen = false; archiveError = ""; }} type="button" variant="secondary">Cancel</Button>
              </div>
            </form>
          {:else}
            <Button class="h-10" onclick={() => (archivePanelOpen = true)} variant="destructive">Archive section</Button>
          {/if}
        {/if}
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Related records</h2></header>
        <div class="grid gap-3">
          <a class="text-sm font-semibold text-link underline-offset-4 hover:underline" href="/admin/section-courses">Open section courses</a>
          <a class="text-sm font-semibold text-link underline-offset-4 hover:underline" href="/admin/courses">Open course catalog</a>
        </div>
      </section>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore section"
  description="The section returns to the active list. The audit row records the restore."
  reason="optional"
  onConfirm={(reason) => confirm("restore", reason || "Restored by an admin.")}
  title="Restore this section?"
/>
