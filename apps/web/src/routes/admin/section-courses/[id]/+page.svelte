<script lang="ts">
  import { reassignAdviserSchema } from "@catalyst-v2/core/academics/contract";
  import { tick, untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";
  import { enhance } from "$app/forms";

  import { formatCount } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    DataTable,
    EmptyState,
    LoadingButton,
    LiveRegion,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import type { DataTableColumn } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const course = $derived(data.course);

  const reassignSuper = untrack(() =>
    superForm(data.reassignForm, {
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
  let reassignForm = $state<HTMLFormElement | null>(null);
  let archiveReason = $state("");
  let restoreReason = $state("");
  let archiveOpen = $state(false);
  let restoreOpen = $state(false);
  let reassignOpen = $state(false);

  const confirmArchive = async (reason: string) => {
    archiveReason = reason;
    await tick();
    archiveForm?.requestSubmit();
  };

  const confirmRestore = async (reason: string) => {
    restoreReason = reason;
    await tick();
    restoreForm?.requestSubmit();
  };

  const confirmReassign = async (reason: string) => {
    $reassignData.reason = reason;
    await tick();
    reassignForm?.requestSubmit();
  };

  const announcement = $derived(
    $reassignMessage ?? form?.message ?? data.notice ?? ""
  );

  const studentColumns = $derived<DataTableColumn<(typeof course.students)[number]>[]>([
    { cell: studentIdCell, header: "Student ID", key: "studentId", sortable: true },
    { cell: studentNameCell, header: "Name", key: "name", sortable: true },
  ]);
</script>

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

<div class="space-y-6">
  <PageHeader
    description={`${course.sectionCode.toUpperCase()} / ${course.termCode.toUpperCase()}`}
    title={course.courseName}
  >
    {#snippet actions()}
      {#if course.archivedAt}
        <StatusBadge label="Archived" tone="neutral" />
      {/if}
      <Button href="/admin/section-courses" variant="outline">
        Back to section courses
      </Button>
      <Button href={`/admin/sections/${course.sectionId}`} variant="outline">
        Open section
      </Button>
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  {#if data.notice}
    <Banner description={data.notice} tone="success" />
  {/if}

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

  {#if $reassignMessage}
    <Banner description={$reassignMessage} tone="error" />
  {/if}

  {#if course.archivedAt}
    <Banner
      description="This section course sits in the archive. Restore it before you reassign the adviser."
      tone="warning"
    />
  {/if}

  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <SummaryCard label="Section" value={course.sectionCode} />
    <SummaryCard label="Program" value={course.programCode.toUpperCase()} />
    <SummaryCard label="Term" value={course.termCode} />
    <SummaryCard label="Students" value={String(course.students.length)} />
  </div>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      <Card>
        <CardHeader class="flex flex-wrap items-center justify-between gap-2">
          <CardTitle class="text-lg font-semibold">Roster</CardTitle>
          <p class="text-sm text-muted-foreground">
            {formatCount(course.students.length, "student")}
          </p>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={studentColumns}
            empty={noStudents}
            frame={false}
            getRowId={(student) => student.studentId}
            rows={course.students}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Course record</CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
    </div>

    <aside class="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Adviser</CardTitle>
        </CardHeader>
        <CardContent class="grid gap-4">
          <p class="text-sm font-medium text-foreground">{course.adviserName}</p>

          <form
            bind:this={reassignForm}
            class="grid gap-4 border-t border-border pt-4"
            method="post"
            action="?/reassign"
            novalidate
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

            <input type="hidden" name="reason" value={$reassignData.reason} />

            {#if $errors.reason}
              <Field.Field data-invalid>
                <Field.Error errors={fieldErrors($errors.reason)} />
              </Field.Field>
            {/if}

            <div>
              <LoadingButton
                disabled={Boolean(course.archivedAt)}
                loading={$submitting}
                loadingLabel="Reassigning adviser"
                onclick={() => (reassignOpen = true)}
                size="sm"
                type="button"
              >
                Reassign adviser
              </LoadingButton>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        {#if course.archivedAt}
          <CardHeader>
            <CardTitle class="text-base font-semibold">
              Restore section course
            </CardTitle>
            <CardDescription class="leading-6">
              Restored courses return to the section course list.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              bind:this={restoreForm}
              method="post"
              action="?/restore"
              novalidate
              use:enhance
            >
              <input type="hidden" name="reason" bind:value={restoreReason} />
            </form>
            <Button onclick={() => (restoreOpen = true)} size="sm" variant="secondary">
              Restore course
            </Button>
          </CardContent>
        {:else}
          <CardHeader>
            <CardTitle class="text-base font-semibold">
              Archive section course
            </CardTitle>
            <CardDescription class="leading-6">
              Archiving hides the course. It must have no active enrollments or
              placements.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              bind:this={archiveForm}
              method="post"
              action="?/archive"
              novalidate
              use:enhance
            >
              <input type="hidden" name="reason" bind:value={archiveReason} />
            </form>
            <Button onclick={() => (archiveOpen = true)} size="sm" variant="destructive">
              Archive course
            </Button>
          </CardContent>
        {/if}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Related records</CardTitle>
        </CardHeader>
        <CardContent class="grid gap-3">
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
        </CardContent>
      </Card>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={reassignOpen}
  confirmLabel="Change adviser"
  description="The roster moves to the new adviser. The reason stays on the audit row."
  onConfirm={confirmReassign}
  reason="optional"
  reasonLabel="Reason"
  reasonPlaceholder="Why does the adviser change?"
  title="Change the adviser?"
/>

<ConfirmDialog
  bind:open={archiveOpen}
  confirmLabel="Archive course"
  danger
  description="The course leaves the list. The reason stays on the audit row."
  onConfirm={confirmArchive}
  reason="required"
  reasonPlaceholder="Why is this course archived?"
  title="Archive this section course?"
/>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore course"
  description="Restored courses return to the section course list."
  onConfirm={confirmRestore}
  reason="optional"
  reasonPlaceholder="Why is this course restored?"
  title="Restore this section course?"
/>
