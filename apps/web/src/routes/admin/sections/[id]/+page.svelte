<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { updateSectionSchema } from "@catalyst-v2/core/academics/contract";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";
  import type { ActionResult, SubmitFunction } from "$app/forms";
  import { enhance } from "$app/forms";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";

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

  import * as Field from "#lib/components/ui/field/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const section = $derived(data.section);

  const updateSuper = untrack(() =>
    superForm(data.updateForm, {
      validationMethod: "onblur",
      validators: zod4Client(updateSectionSchema),
    })
  );
  const { form: updateData, enhance: updateEnhance, message, errors, submitting } =
    updateSuper;

  let archiveForm = $state<HTMLFormElement | null>(null);
  let restoreForm = $state<HTMLFormElement | null>(null);
  let archiveReason = $state("");
  let archiveError = $state("");
  let archiveSubmitting = $state(false);
  let archivePanelOpen = $state(false);
  let restoreOpen = $state(false);
  let saved = $state(false);

  const clearSaved = () => {
    saved = false;
  };

  /** The note clears after three seconds. An edit clears it sooner. */
  $effect(() => {
    if (!saved) {
      return;
    }
    const timer = setTimeout(() => {
      saved = false;
    }, 3000);
    return () => {
      clearTimeout(timer);
    };
  });

  /** The notice named the save. The page holds the value, so it answers here. */
  const clearNoticeParam = () => {
    const url = new URL(page.url.href);
    if (!url.searchParams.has("notice")) {
      return;
    }
    url.searchParams.delete("notice");
    void goto(url.href, {
      replace: true,
      reset: false,
      shallow: true,
      state: page.state,
    });
  };

  $effect(() => {
    if (data.notice !== "saved" || !page.url.searchParams.has("notice")) {
      return;
    }
    saved = true;
    clearNoticeParam();
  });

  interface ConfirmOutcome {
    error?: string;
    ok: boolean;
  }

  let settleConfirm: ((outcome: ConfirmOutcome) => void) | null = null;

  const failureText = (result: ActionResult, fallback: string) => {
    if (result.type !== "failure") {
      return fallback;
    }
    const payload = result.data as { message?: unknown } | undefined;
    return typeof payload?.message === "string" &&
      payload.message.trim() !== ""
      ? withoutBracketHint(payload.message)
      : fallback;
  };

  const dialogEnhance: SubmitFunction = () => async ({ result, update }) => {
    const settle = settleConfirm;
    settleConfirm = null;

    if (result.type === "success" || result.type === "redirect") {
      await update();
      settle?.({ ok: true });
      return;
    }

    settle?.({
      error: failureText(result, "The action did not run. Try again."),
      ok: false,
    });
  };

  const confirmForm = (
    element: HTMLFormElement | null
  ): Promise<ConfirmOutcome> => {
    if (!element) {
      return Promise.resolve({
        error: "The action did not run. Try again.",
        ok: false,
      });
    }
    const { promise, resolve } = Promise.withResolvers<ConfirmOutcome>();
    settleConfirm = resolve;
    element.requestSubmit();
    return promise;
  };

  const archiveEnhance: SubmitFunction = ({ cancel }) => {
    if (archiveReason.trim().length === 0) {
      archiveError = "Enter a reason before you archive the section.";
      cancel();
      return;
    }

    archiveSubmitting = true;
    archiveError = "";

    return async ({ result, update }) => {
      archiveSubmitting = false;

      if (result.type === "failure" || result.type === "error") {
        archiveError = failureText(
          result,
          "The section was not archived. Try again."
        );
        return;
      }

      archiveReason = "";
      await update();
    };
  };

  const courseColumns = $derived<DataTableColumn<(typeof section.courses)[number]>[]>([
    { cell: courseCell, header: "Course", key: "courseCode", sortable: true },
    { cell: adviserCell, header: "Adviser", key: "adviserName", sortable: true },
    {
      align: "right",
      cell: courseStudentCell,
      header: "Students",
      key: "studentCount",
      sortable: true,
    },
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
    <a
      class="text-sm font-semibold text-link underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      href={`/admin/section-courses/${course.id}`}
    >
      {course.courseCode}
    </a>
    <p class="wrap-break-word text-[13px] text-muted-foreground">{course.courseName}</p>
  </div>
{/snippet}

{#snippet adviserCell(course: (typeof section.courses)[number])}
  <span class="text-sm text-muted-foreground">{course.adviserName}</span>
{/snippet}

{#snippet courseStudentCell(course: (typeof section.courses)[number])}
  <span class="text-sm text-muted-foreground tabular-nums">
    {course.studentCount}
  </span>
{/snippet}

{#snippet studentIdCell(student: (typeof section.students)[number])}
  <span class="text-sm text-muted-foreground">{student.studentId}</span>
{/snippet}

{#snippet studentNameCell(student: (typeof section.students)[number])}
  <span class="text-sm font-medium text-foreground">{student.name}</span>
{/snippet}

{#snippet noCourses()}
  <EmptyState
    description="Add the first course and assign an adviser."
    title="No courses yet"
  >
    {#snippet action()}
      <Button class="h-10" href={`/admin/section-courses/new?section=${section.id}`}>
        <PlusIcon class="size-4" aria-hidden="true" />
        Add course
      </Button>
    {/snippet}
  </EmptyState>
{/snippet}

{#snippet noStudents()}
  <EmptyState
    description="Student records appear here after placement."
    title="No students in this section"
  />
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description={`${section.programName} / ${section.termCode.toUpperCase()}`}
    title={section.code.toUpperCase()}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/sections" variant="ghost" class="min-h-11 w-fit -ml-3">
        <ArrowLeft class="size-4" aria-hidden="true" />
        Back to sections
      </Button>
    {/snippet}
    {#snippet actions()}
      {#if section.archivedAt}
        <StatusBadge label="Archived" tone="neutral" />
      {/if}

      {#if !section.archivedAt}
        <Button class="h-10" href={`/admin/section-courses/new?section=${section.id}`}>
          <PlusIcon class="size-4" aria-hidden="true" />
          Add course
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <ActionFeedback clearParam="notice" message={$message ?? form?.message} />

  {#if data.notice === "archived" || data.notice === "restored"}
    <Banner
      description={data.notice === "archived" ? "Section archived." : "Section restored."}
      tone="success"
    />
  {/if}

  {#if section.archivedAt}
    <Banner description="This section sits in the archive." tone="warning" />
  {/if}

  <dl class="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-border pb-6 sm:grid-cols-4">
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Program</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{section.programCode.toUpperCase()}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Term</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{section.termCode.toUpperCase()}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Courses</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{section.courses.length}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Students</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{section.students.length}</dd>
    </div>
  </dl>

  <div class="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
    <div class="space-y-6">
      {#if !section.archivedAt}
        <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Edit section</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Change the section code. The program and term stay the same. Use
              the program code, year level, and section letter. Example: BSIS4A.
            </p>
          </header>

          <div>
            <form
              method="post"
              action="?/update"
              novalidate
              onchange={clearSaved}
              oninput={clearSaved}
              use:updateEnhance
            >
              <Field.Field data-invalid={$errors.code ? true : undefined}>
                <Field.Label for="code">Section code</Field.Label>
                <Input
                  aria-invalid={$errors.code ? true : undefined}
                  autocomplete="off"
                  bind:value={$updateData.code}
                  class="max-w-56 uppercase"
                  id="code"
                  name="code"
                  placeholder="BSIS4A"
                />
                <Field.Error errors={fieldErrors($errors.code)} />
              </Field.Field>

              <FormActions class="mt-4">
                <LoadingButton
                  class="h-10"
                  loading={$submitting}
                  loadingLabel="Saving changes"
                  type="submit"
                >
                  Save changes
                </LoadingButton>
                {#if saved}
                  <p class="text-sm font-medium text-success-ink" role="status">
                    Saved.
                  </p>
                {/if}
              </FormActions>
            </form>
          </div>
        </section>
      {/if}

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Courses</h2>
          <p class="text-sm text-muted-foreground">
            {formatCount(section.courses.length, "course")}
          </p>
        </header>

        <div>
          <DataTable
            caption="Section courses"
            captionHidden
            columns={courseColumns}
            empty={noCourses}
            getRowId={(course) => course.id}
            rows={section.courses}
          />
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Students</h2>
          <p class="text-sm text-muted-foreground">
            {formatCount(section.students.length, "student")}
          </p>
        </header>

        <div>
          <DataTable
            caption="Students in the section"
            captionHidden
            columns={studentColumns}
            empty={noStudents}
            getRowId={(student) => student.studentId}
            rows={section.students}
          />
        </div>
      </section>
    </div>

    <aside class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Section record</h2>
        </header>
        <div>
          <dl class="divide-y divide-border text-sm">
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Code</dt>
              <dd class="font-medium uppercase">{section.code}</dd>
            </div>
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Program</dt>
              <dd class="text-right font-medium">
                {section.programCode.toUpperCase()}
              </dd>
            </div>
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Term</dt>
              <dd class="font-medium uppercase">{section.termCode}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        {#if section.archivedAt}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Restore section</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Restored sections return to the active list.
            </p>
          </header>
          <div>
            <form
              bind:this={restoreForm}
              method="post"
              action="?/restore"
              novalidate
              use:enhance={dialogEnhance}
            ></form>
            <Button class="h-10" onclick={() => (restoreOpen = true)} variant="secondary">
              Restore section
            </Button>
          </div>
        {:else}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Archive section</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Archive the section to hide it from lists.
            </p>
          </header>
          {#if archivePanelOpen}
            <form
              bind:this={archiveForm}
              class="grid gap-3"
              method="post"
              action="?/archive"
              novalidate
              use:enhance={archiveEnhance}
            >
              <div class="grid gap-1.5">
                <Label class="font-semibold text-foreground" for="archive-reason">
                  Reason
                </Label>
                <Textarea
                  aria-describedby={archiveError ? "archive-reason-error" : undefined}
                  aria-invalid={archiveError ? "true" : undefined}
                  bind:value={archiveReason}
                  id="archive-reason"
                  name="reason"
                  placeholder="Why does this section close?"
                  required
                />
              </div>

              {#if archiveError}
                <p
                  class="flex items-start gap-2 text-sm font-medium text-danger-ink"
                  id="archive-reason-error"
                  role="alert"
                >
                  <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {archiveError}
                </p>
              {/if}

              <div class="flex flex-wrap items-center gap-2">
                <LoadingButton
                  class="h-10"
                  loading={archiveSubmitting}
                  loadingLabel="Archiving section"
                  type="submit"
                  variant="destructive"
                >
                  Archive section
                </LoadingButton>
                <Button
                  class="h-10"
                  onclick={() => {
                    archivePanelOpen = false;
                    archiveError = "";
                  }}
                  type="button"
                  variant="secondary"
                >
                  Cancel
                </Button>
              </div>
            </form>
          {:else}
            <div>
              <Button
                class="h-10"
                onclick={() => (archivePanelOpen = true)}
                variant="destructive"
              >
                Archive section
              </Button>
            </div>
          {/if}
        {/if}
      </section>

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Related records</h2>
        </header>
        <div class="grid gap-3">
          <a
            class="text-sm font-semibold text-link underline-offset-4 hover:underline"
            href="/admin/section-courses"
          >
            Open section courses
          </a>
          <a
            class="text-sm font-semibold text-link underline-offset-4 hover:underline"
            href="/admin/courses"
          >
            Open course catalog
          </a>
        </div>
      </section>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore section"
  description="The section returns to the active list. The audit row records the restore."
  onConfirm={() => confirmForm(restoreForm)}
  title="Restore this section?"
/>
