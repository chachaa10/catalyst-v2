<script lang="ts">
  import { updateSectionSchema } from "@catalyst-v2/core/academics/contract";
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
    FormActions,
    LiveRegion,
    LoadingButton,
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
  import { Input } from "#lib/components/ui/input/index.js";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const section = $derived(data.section);

  const updateSuper = untrack(() =>
    superForm(data.updateForm, {
      validators: zod4Client(updateSectionSchema),
    })
  );
  const { form: updateData, enhance: updateEnhance, message, errors, submitting } =
    updateSuper;

  let archiveForm = $state<HTMLFormElement | null>(null);
  let restoreForm = $state<HTMLFormElement | null>(null);
  let archiveReason = $state("");
  let restoreReason = $state("");
  let archiveOpen = $state(false);
  let restoreOpen = $state(false);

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

  const announcement = $derived($message ?? form?.message ?? data.notice ?? "");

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
    { align: "right", cell: courseActionCell, header: "Action", key: "action" },
  ]);

  const studentColumns = $derived<DataTableColumn<(typeof section.students)[number]>[]>([
    { cell: studentIdCell, header: "Student ID", key: "studentId", sortable: true },
    { cell: studentNameCell, header: "Name", key: "name", sortable: true },
  ]);
</script>

{#snippet courseCell(course: (typeof section.courses)[number])}
  <div class="min-w-0">
    <p class="text-sm font-semibold text-foreground">{course.courseCode}</p>
    <p class="truncate text-[13px] text-muted-foreground">{course.courseName}</p>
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

{#snippet courseActionCell(course: (typeof section.courses)[number])}
  <Button
    href={`/admin/section-courses/${course.id}`}
    size="sm"
    variant="outline"
  >
    View
  </Button>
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
      <Button href={`/admin/section-courses/new?section=${section.id}`} size="sm">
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

<div class="space-y-6">
  <PageHeader
    description={`${section.programName} / ${section.termCode.toUpperCase()}`}
    title={section.code.toUpperCase()}
  >
    {#snippet actions()}
      {#if section.archivedAt}
        <StatusBadge label="Archived" tone="neutral" />
      {/if}
      <Button href="/admin/sections" variant="outline">Back to sections</Button>
      {#if !section.archivedAt}
        <Button href={`/admin/section-courses/new?section=${section.id}`}>
          Add course
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  {#if data.notice}
    <Banner description={data.notice} tone="success" />
  {/if}

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  {#if section.archivedAt}
    <Banner description="This section sits in the archive." tone="warning" />
  {/if}

  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <SummaryCard label="Program" value={section.programCode.toUpperCase()} />
    <SummaryCard label="Term" value={section.termCode.toUpperCase()} />
    <SummaryCard label="Courses" value={section.courses.length} />
    <SummaryCard label="Students" value={section.students.length} />
  </div>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      {#if !section.archivedAt}
        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">Edit section</CardTitle>
            <CardDescription class="leading-6">
              Change the section code. The program and term stay the same. Use
              the program code, year level, and section letter. Example: BSIS4A.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form method="post" action="?/update" novalidate use:updateEnhance>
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
                  loading={$submitting}
                  loadingLabel="Saving changes"
                  type="submit"
                  variant="secondary"
                >
                  Save changes
                </LoadingButton>
              </FormActions>
            </form>
          </CardContent>
        </Card>
      {/if}

      <Card>
        <CardHeader class="flex flex-wrap items-center justify-between gap-2">
          <CardTitle class="text-lg font-semibold">Courses</CardTitle>
          <p class="text-sm text-muted-foreground">
            {formatCount(section.courses.length, "course")}
          </p>
        </CardHeader>

        <CardContent>
          <DataTable
            columns={courseColumns}
            empty={noCourses}
            frame={false}
            getRowId={(course) => course.id}
            rows={section.courses}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader class="flex flex-wrap items-center justify-between gap-2">
          <CardTitle class="text-lg font-semibold">Students</CardTitle>
          <p class="text-sm text-muted-foreground">
            {formatCount(section.students.length, "student")}
          </p>
        </CardHeader>

        <CardContent>
          <DataTable
            columns={studentColumns}
            empty={noStudents}
            frame={false}
            getRowId={(student) => student.studentId}
            rows={section.students}
          />
        </CardContent>
      </Card>
    </div>

    <aside class="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Section record</CardTitle>
        </CardHeader>
        <CardContent>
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
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Term ID</dt>
              <dd class="font-mono text-xs">{section.termId}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        {#if section.archivedAt}
          <CardHeader>
            <CardTitle class="text-base font-semibold">Restore section</CardTitle>
            <CardDescription class="leading-6">
              Restored sections return to the active list.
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
            <Button onclick={() => (restoreOpen = true)} variant="secondary">
              Restore section
            </Button>
          </CardContent>
        {:else}
          <CardHeader>
            <CardTitle class="text-base font-semibold">Archive section</CardTitle>
            <CardDescription class="leading-6">
              Archive the section to hide it from lists.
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
            <Button onclick={() => (archiveOpen = true)} variant="destructive">
              Archive section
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
            href="/admin/section-courses"
          >
            Open section courses
          </a>
          <a
            class="text-sm font-semibold text-link underline-offset-4 hover:underline"
            href="/admin/catalog"
          >
            Open course catalog
          </a>
        </CardContent>
      </Card>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={archiveOpen}
  confirmLabel="Archive section"
  danger
  description="The section leaves the active list. The reason stays on the audit row."
  onConfirm={confirmArchive}
  reason="required"
  reasonPlaceholder="Why does this section close?"
  title="Archive this section?"
/>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore section"
  description="Restored sections return to the active list."
  onConfirm={confirmRestore}
  reason="optional"
  reasonPlaceholder="Why does this section return?"
  title="Restore this section?"
/>
