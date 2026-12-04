<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import { archiveRecordSchema } from "@catalyst-v2/core/academics/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    LoadingButton,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";

  import { fieldMessages, postAction } from "@/routes/admin/terms/form-action.js";
  import { reassignDraftSchema } from "@/routes/admin/section-courses/draft-schemas.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const course = $derived(data.course);

  type Values = typeof data.values;

  interface FormError<V> {
    error: string | null;
    errors?: Partial<Record<keyof V, string[]>>;
    values?: V;
  }

  const submitValues = async (action: string, values: Values) => {
    const result = await postAction(action, values, true);

    if (!result) {
      return "Could not save. Reopen the page and try again.";
    }

    if (result.type === "failure" || result.type === "error") {
      const payload = result.type === "failure" ? result.data : undefined;

      const parsed = z
        .object({
          error: z.string().optional(),
          message: z.string().optional(),
        })
        .safeParse(payload);

      if (parsed.success) {
        if (parsed.data.error) {
          return parsed.data.error;
        }

        if (parsed.data.message) {
          return parsed.data.message;
        }
      }

      return "Could not save. Try again.";
    }

    return null;
  };

  const runtimeValueSchema = z.union([
    z.string(),
    z.number(),
    z.bigint(),
    z.boolean(),
    z.null(),
    z.undefined(),
    z.array(z.union([z.string(), z.number(), z.bigint(), z.boolean()])),
  ]);

  const fieldErrors = (errors: readonly unknown[]) => {
    const parsed = runtimeValueSchema.safeParse(errors);

    return parsed.success ? fieldMessages(parsed.data) : [];
  };

  const messages = (name: keyof Values, errors: readonly unknown[]) => {
    const server = initial?.errors?.[name];

    return server && server.length > 0 ? server : fieldErrors(errors);
  };

  const isFormError = (value: unknown): value is FormError<Values> =>
    typeof value === "object" &&
    value !== null &&
    "values" in value &&
    typeof value.values === "object" &&
    value.values !== null;

  const initial = untrack(() => (isFormError(form) ? form : null));
  let updateError = $state(initial?.error ?? "");
  let reassignElement: HTMLFormElement | undefined;

  const rememberReassign = (element: HTMLFormElement) => {
    reassignElement = element;

    return () => {
      reassignElement = undefined;
    };
  };

  const reassignForm = createForm(() => ({
    defaultValues: initial?.values ?? data.values,
    onSubmit: async ({ value }) => {
      updateError = (await submitValues("?/reassign", value)) ?? "";
    },
    onSubmitInvalid: async () => {
      await tick();
      reassignElement?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
    validators: {
      onBlur: reassignDraftSchema,
      onSubmit: reassignDraftSchema,
    },
  }));

  const isReassigning = reassignForm.useSelector((state) => state.isSubmitting);

  let archivePanelOpen = $state(false);
  let restoreOpen = $state(false);
  let archiveError = $state("");
  let confirmPending = $state(false);

  const noticeText = $derived.by(() => {
    if (data.notice === "reassigned") {
      return "Adviser changed.";
    }

    if (data.notice === "archived") {
      return "Section course archived.";
    }

    if (data.notice === "restored") {
      return "Section course restored.";
    }

    return null;
  });

  const isMessagePayload = (value: unknown): value is { message: string } =>
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof value.message === "string";

  const failureText = (
    result: Awaited<ReturnType<typeof postAction>>,
    fallback: string
  ) => {
    if (!result || result.type !== "failure") {
      return fallback;
    }

    const payload = result.data;
    const message = isMessagePayload(payload) ? payload.message : null;

    return message !== null && message.trim() !== ""
      ? withoutBracketHint(message)
      : fallback;
  };

  const confirm = async (
    action: "restore" | "archive",
    reason: string
  )=> {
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

      archiveError = failureText(result, "The course was not archived. Try again.");
    },
    validators: { onSubmit: archiveRecordSchema },
  }));

  const isArchiving = archiveForm.useSelector((state) => state.isSubmitting);
  const reassignValues = reassignForm.useSelector((state) => state.values);

  const sameAdviser = $derived(
    reassignValues.current.adviserId === (course.adviserId ?? "")
  );

  const studentColumns = $derived<DataTableColumn<(typeof course.students)[number]>[]>([
    { cell: studentIdCell, header: "Student ID", key: "studentId", sortable: true },
    { cell: studentNameCell, header: "Name", key: "name", sortable: true },
  ]);
</script>

<svelte:head>
  <title>{course.courseName} · Catalyst</title>
</svelte:head>

{#snippet studentIdCell(student: (typeof course.students)[number])}
  <span class="text-sm text-muted-foreground">{student.studentId}</span>
{/snippet}

{#snippet studentNameCell(student: (typeof course.students)[number])}
  <span class="text-sm font-medium text-foreground">{student.name}</span>
{/snippet}

{#snippet noStudents()}
  <EmptyState description="Students appear here after placement in this section course." title="No students yet" />
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description={`${course.sectionCode.toUpperCase()} / ${course.termCode.toUpperCase()}`}
    title={course.courseName}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/section-courses" variant="ghost" class="min-h-11 w-fit -ml-3">
        <ArrowLeft class="size-4" aria-hidden="true" /> Back to section courses
      </Button>
    {/snippet}
    {#snippet actions()}
      {#if course.archivedAt}<StatusBadge label="Archived" tone="neutral" />{/if}
      <Button class="h-10" href={`/admin/sections/${course.sectionId}`} variant="outline">
        Open section <ArrowRight class="size-4" aria-hidden="true" />
      </Button>
    {/snippet}
  </PageHeader>

  <ActionFeedback
    clearParam="notice"
    message={updateError || (form && "message" in form ? String(form.message ?? "") : null)}
    notice={noticeText}
  />

  {#if course.archivedAt}
    <Banner description="This section course sits in the archive. Restore it before you reassign the adviser." tone="warning" />
  {/if}

  <dl class="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:grid-cols-4 sm:p-5">
    <div><dt class="text-sm font-medium text-muted-foreground">Section</dt><dd class="mt-1 font-semibold break-words tabular-nums">{course.sectionCode}</dd></div>
    <div><dt class="text-sm font-medium text-muted-foreground">Program</dt><dd class="mt-1 font-semibold break-words tabular-nums">{course.programCode.toUpperCase()}</dd></div>
    <div><dt class="text-sm font-medium text-muted-foreground">Term</dt><dd class="mt-1 font-semibold break-words tabular-nums">{course.termCode}</dd></div>
    <div><dt class="text-sm font-medium text-muted-foreground">Students</dt><dd class="mt-1 font-semibold break-words tabular-nums">{String(course.students.length)}</dd></div>
  </dl>

  <div class="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
    <div class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Roster</h2>
          <p class="text-sm text-muted-foreground">{formatCount(course.students.length, "student")}</p>
        </header>
        <DataTable caption="Roster" captionHidden columns={studentColumns} empty={noStudents} getRowId={(student) => student.studentId} rows={course.students} />
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Course record</h2></header>
        <dl class="divide-y divide-border text-sm">
          <div class="flex items-start justify-between gap-4 py-3"><dt class="text-muted-foreground">Course code</dt><dd class="font-medium">{course.courseCode}</dd></div>
          <div class="flex items-start justify-between gap-4 py-3"><dt class="text-muted-foreground">Section</dt><dd class="font-medium uppercase">{course.sectionCode}</dd></div>
          <div class="flex items-start justify-between gap-4 py-3"><dt class="text-muted-foreground">Term</dt><dd class="font-medium uppercase">{course.termCode}</dd></div>
        </dl>
      </section>
    </div>

    <aside class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Adviser</h2></header>
        <p class="text-sm font-medium text-foreground">{course.adviserName}</p>
        <form
          class="grid gap-4 border-t border-border pt-4"
          method="post"
          action="?/reassign"
          novalidate
          {@attach rememberReassign}
          onsubmit={(event) => {
            event.preventDefault();
            if (!isReassigning.current) {
              void reassignForm.handleSubmit();
            }
          }}
        >
          <reassignForm.Field name="adviserId">
            {#snippet children(field)}
              {@const errors = messages("adviserId", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="adviserId">New adviser</Field.Label>
                <NativeSelect
                  aria-describedby={errors.length ? "adviserId-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="w-full"
                  id="adviserId"
                  name={field.name}
                  onblur={field.handleBlur}
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  {#if !data.advisers.some((adviser) => adviser.id === course.adviserId)}
                    <option value={course.adviserId}>{course.adviserName}</option>
                  {/if}
                  {#each data.advisers as adviser (adviser.id)}
                    <option value={adviser.id}>{adviser.name}</option>
                  {/each}
                </NativeSelect>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="adviserId-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </reassignForm.Field>

          <reassignForm.Field name="reason">
            {#snippet children(field)}
              {@const errors = messages("reason", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="reassign-reason">Reason</Field.Label>
                <Textarea
                  aria-describedby={errors.length ? "reassign-reason-field-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  id="reassign-reason"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  placeholder="Why does the adviser change?"
                  value={field.state.value}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="reassign-reason-field-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </reassignForm.Field>

          <div class="flex flex-wrap items-center gap-3">
            <LoadingButton
              class="h-10"
              disabled={Boolean(course.archivedAt) || sameAdviser || isReassigning.current}
              loading={isReassigning.current}
              loadingLabel="Reassigning adviser"
              type="submit"
            >
              Reassign adviser
            </LoadingButton>
            {#if sameAdviser && !course.archivedAt}
              <p class="text-[13px] text-muted-foreground">Choose a different adviser.</p>
            {/if}
          </div>
        </form>
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        {#if course.archivedAt}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Restore section course</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">Restored courses return to the section course list.</p>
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
              Restore course
            </Button>
          </form>
        {:else}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Archive section course</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">Archiving hides the course. It must have no active enrollments or placements.</p>
          </header>
          {#if archivePanelOpen}
            <form class="grid gap-3" method="post" action="?/archive" novalidate onsubmit={(event) => {
              event.preventDefault();
              if (!isArchiving.current) {
                void archiveForm.handleSubmit();
              }
            }}>
              <archiveForm.Field name="reason">
                {#snippet children(field)}
                  {@const errors = fieldErrors(field.state.meta.errors)}
                  <div class="grid gap-1.5">
                    <Label class="font-semibold text-foreground" for="archive-reason">Reason</Label>
                    <Textarea
                      aria-describedby={errors.length || archiveError ? "archive-reason-error" : undefined}
                      aria-invalid={errors.length || archiveError ? "true" : undefined}
                      id="archive-reason"
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      placeholder="Why is this course archived?"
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
                <LoadingButton class="h-10" disabled={isArchiving.current} loading={isArchiving.current} loadingLabel="Archiving course" type="submit" variant="destructive">Archive course</LoadingButton>
                <Button class="h-10" onclick={() => { archivePanelOpen = false; archiveError = ""; }} type="button" variant="secondary">Cancel</Button>
              </div>
            </form>
          {:else}
            <Button class="h-10" onclick={() => (archivePanelOpen = true)} variant="destructive">Archive course</Button>
          {/if}
        {/if}
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Related records</h2></header>
        <div class="grid gap-3">
          <a class="text-sm font-semibold text-link underline-offset-4 hover:underline" href={`/admin/sections/${course.sectionId}`}>Open section</a>
          <a class="text-sm font-semibold text-link underline-offset-4 hover:underline" href="/admin/section-courses">All section courses</a>
        </div>
      </section>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore course"
  description="The course returns to the section course list. The audit row records the restore."
  reason="optional"
  onConfirm={(reason) => confirm("restore", reason || "Restored by an admin.")}
  title="Restore this section course?"
/>
