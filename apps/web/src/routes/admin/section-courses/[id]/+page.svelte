<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import { reassignAdviserSchema } from "@catalyst-v2/core/academics/contract";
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
    LoadingButton,
    PageHeader,
    StatusBadge,

  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";

  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const course = $derived(data.course);

  const reassignSuper = untrack(() =>
    superForm(data.reassignForm, {
      validationMethod: "onblur",
      validators: zod4Client(reassignAdviserSchema),
    })
  );
  const {
    form: reassignData,
    enhance: reassignEnhance,
    message: reassignMessage,
    errors,
    submitting,
  } = reassignSuper;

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
    if (data.notice !== "reassigned" || !page.url.searchParams.has("notice")) {
      return;
    }
    saved = true;
    clearNoticeParam();
  });

  const reassignError = $derived(withoutBracketHint($reassignMessage ?? ""));
  const reassignReasonDescribedBy = $derived(
    [
      fieldErrors($errors.reason).length > 0
        ? "reassign-reason-field-error"
        : "",
      reassignError ? "reassign-reason-error" : "",
    ]
      .filter((id) => id !== "")
      .join(" ") || undefined
  );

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
      archiveError = "Enter a reason before you archive the course.";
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
          "The course was not archived. Try again."
        );
        return;
      }

      archiveReason = "";
      await update();
    };
  };

  const sameAdviser = $derived(
    $reassignData.adviserId === (course.adviserId ?? "")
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
  <EmptyState
    description="Students appear here after placement in this section course."
    title="No students yet"
  />
{/snippet}

<div class="grid min-w-0 gap-6">
  <PageHeader
    description={`${course.sectionCode.toUpperCase()} / ${course.termCode.toUpperCase()}`}
    title={course.courseName}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/section-courses" variant="ghost" class="min-h-11 w-fit -ml-3">
        <ArrowLeft class="size-4" aria-hidden="true" />
        Back to section courses
      </Button>
    {/snippet}
    {#snippet actions()}
      {#if course.archivedAt}
        <StatusBadge label="Archived" tone="neutral" />
      {/if}
      <Button class="h-10" href={`/admin/sections/${course.sectionId}`} variant="outline">
        Open section
        <ArrowRight class="size-4" aria-hidden="true" />
      </Button>
    {/snippet}
  </PageHeader>

  {#if data.notice === "archived" || data.notice === "restored"}
    <Banner
      description={data.notice === "archived" ? "Section course archived." : "Section course restored."}
      tone="success"
    />
  {/if}

  {#if course.archivedAt}
    <Banner
      description="This section course sits in the archive. Restore it before you reassign the adviser."
      tone="warning"
    />
  {/if}

  <dl class="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-border pb-6 sm:grid-cols-4">
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Section</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{course.sectionCode}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Program</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{course.programCode.toUpperCase()}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Term</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{course.termCode}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Students</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{String(course.students.length)}</dd>
    </div>
  </dl>

  <div class="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
    <div class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Roster</h2>
          <p class="text-sm text-muted-foreground">
            {formatCount(course.students.length, "student")}
          </p>
        </header>
        <div>
          <DataTable
            caption="Roster"
            captionHidden
            columns={studentColumns}
            empty={noStudents}
            getRowId={(student) => student.studentId}
            rows={course.students}
          />
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Course record</h2>
        </header>
        <div>
          <dl class="divide-y divide-border text-sm">
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Course code</dt>
              <dd class="font-medium">{course.courseCode}</dd>
            </div>
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Section</dt>
              <dd class="font-medium uppercase">{course.sectionCode}</dd>
            </div>
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Term</dt>
              <dd class="font-medium uppercase">{course.termCode}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>

    <aside class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Adviser</h2>
        </header>
        <div class="grid gap-4">
          <p class="text-sm font-medium text-foreground">{course.adviserName}</p>

          <form
            class="grid gap-4 border-t border-border pt-4"
            method="post"
            action="?/reassign"
            novalidate
            onchange={clearSaved}
            oninput={clearSaved}
            use:reassignEnhance
          >
            <Field.Field data-invalid={$errors.adviserId ? true : undefined}>
              <Field.Label for="adviserId">New adviser</Field.Label>
              <NativeSelect
                aria-invalid={$errors.adviserId ? true : undefined}
                bind:value={$reassignData.adviserId}
                class="w-full"
                id="adviserId"
                name="adviserId"
              >
                {#if !data.advisers.some((adviser) => adviser.id === course.adviserId)}
                  <option value={course.adviserId}>{course.adviserName}</option>
                {/if}
                {#each data.advisers as adviser (adviser.id)}
                  <option value={adviser.id}>{adviser.name}</option>
                {/each}
              </NativeSelect>
              <Field.Error errors={fieldErrors($errors.adviserId)} />
            </Field.Field>

            <Field.Field data-invalid={$errors.reason ? true : undefined}>
              <Field.Label for="reassign-reason">Reason</Field.Label>
              <Textarea
                aria-describedby={reassignReasonDescribedBy}
                aria-invalid={$errors.reason || reassignError ? "true" : undefined}
                bind:value={$reassignData.reason}
                id="reassign-reason"
                name="reason"
                placeholder="Why does the adviser change?"
              />
              <Field.Error
                errors={fieldErrors($errors.reason)}
                id="reassign-reason-field-error"
              />
              {#if reassignError}
                <p
                  class="flex items-start gap-2 text-sm font-medium text-danger-ink"
                  id="reassign-reason-error"
                  role="alert"
                >
                  <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {reassignError}
                </p>
              {/if}
            </Field.Field>

            <div class="flex flex-wrap items-center gap-3">
              <LoadingButton
                class="h-10"
                disabled={Boolean(course.archivedAt) || sameAdviser}
                loading={$submitting}
                loadingLabel="Reassigning adviser"
                type="submit"
              >
                Reassign adviser
              </LoadingButton>
              {#if saved}
                <p class="text-sm font-medium text-success-ink" role="status">
                  Saved.
                </p>
              {/if}
              {#if sameAdviser && !course.archivedAt}
                <p class="text-[13px] text-muted-foreground">
                  Choose a different adviser.
                </p>
              {/if}
            </div>
          </form>
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        {#if course.archivedAt}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">
              Restore section course
            </h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Restored courses return to the section course list.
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
              Restore course
            </Button>
          </div>
        {:else}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">
              Archive section course
            </h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Archiving hides the course. It must have no active enrollments or
              placements.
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
                  placeholder="Why is this course archived?"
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
                  loadingLabel="Archiving course"
                  type="submit"
                  variant="destructive"
                >
                  Archive course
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
                Archive course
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
            href={`/admin/sections/${course.sectionId}`}
          >
            Open section
          </a>
          <a
            class="text-sm font-semibold text-link underline-offset-4 hover:underline"
            href="/admin/section-courses"
          >
            All section courses
          </a>
        </div>
      </section>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore course"
  description="The course returns to the section course list. The audit row records the restore."
  onConfirm={() => confirmForm(restoreForm)}
  title="Restore this section course?"
/>
