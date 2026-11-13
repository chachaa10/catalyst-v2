<script lang="ts">
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import { enhance } from "$app/forms"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"

  import { formatCount } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { Input } from "#lib/components/ui/input/index.js"
  import { textareaClass } from "#lib/ui/controls.ts"

  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import FormField from "#lib/ui/field.svelte"

  import { updateSectionSchema } from "@catalyst-v2/core/academics/contract"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()
  const updateSuper = untrack(() => superForm(data.updateForm, { validators: zod4Client(updateSectionSchema) }))
  const section = $derived(data.section)

  const { form: updateData, enhance: updateEnhance, message, errors } = updateSuper
  const courseCount = $derived(formatCount(section.courses.length, "course"))
  const studentCount = $derived(formatCount(section.students.length, "student"))
</script>

<div class="space-y-8">
  <PageHeader
    icon="layers"
    accent="green"
    title={section.code.toUpperCase()}
    description={`${section.programName} / ${section.termCode.toUpperCase()}`}
  >
    <Button href="/admin/sections" variant="secondary">
      Back to sections
    </Button>

    {#if !section.archivedAt}
      <Button href={`/admin/section-courses/new?section=${section.id}`}>
        Add course
      </Button>
    {/if}
  </PageHeader>

  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  {#if section.archivedAt}
    <Notice tone="warning">
      This section sits in the archive.
    </Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Program", value: section.programCode.toUpperCase() },

      { label: "Term", value: section.termCode.toUpperCase() },

      { label: "Courses", value: String(section.courses.length) },

      { label: "Students", value: String(section.students.length) },
    ]}
  />

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      {#if !section.archivedAt}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">
            Edit section
          </h2>

          <p class="mt-1 text-sm leading-6 text-muted-foreground">
            Change the section code. The program and term stay the same. Use the program code, year level, and section letter. Example: BSIS4A.
          </p>

          <form novalidate method="post" action="?/update" use:updateEnhance class="mt-4">
            <Field.Field data-invalid={$errors.code ? true : undefined}>
              <div class="flex flex-wrap items-end gap-3">
                <div class="min-w-48 flex-1">
                  <Field.Label for="code">Section code</Field.Label>
                  <Input
                    id="code"
                    name="code"
                    aria-invalid={$errors.code ? true : undefined}
                    bind:value={$updateData.code}
                    autocomplete="off"
                    class="uppercase"
                    placeholder="BSIS4A"
                  />

                  <Field.Error errors={fieldErrors($errors.code)} />
                </div>

                <Button type="submit" variant="secondary">
                  Save changes
                </Button>
              </div>
            </Field.Field>
          </form>
        </Panel>
      {/if}

      <Panel padding="none">
        <div class="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Courses</h2>

          <p class="text-sm text-muted-foreground">
            {formatCount(section.courses.length, "course")}
          </p>
        </div>

        {#if section.courses.length === 0}
          <div class="p-5">
            <EmptyState
              title="No courses yet"
              description="Add the first course and assign an adviser."
            >
              <Button href={`/admin/section-courses/new?section=${section.id}`} size="sm">
                Add course
              </Button>
            </EmptyState>
          </div>
        {:else}
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-left tabular-nums">
              <thead class="bg-lcc-chalk">
                <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
                  <th class="px-5 py-3">Course</th>

                  <th class="px-5 py-3">Adviser</th>

                  <th class="px-5 py-3">Students</th>

                  <th class="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>

              <tbody>
                {#each section.courses as course (course.id)}
                  <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                    <td class="px-5 py-4">
                      <p class="text-sm font-semibold">{course.courseCode}</p>

                      <p class="mt-0.5 text-xs text-muted-foreground">
                        {course.courseName}
                      </p>
                    </td>

                    <td class="px-5 py-4 text-sm text-muted-foreground">
                      {course.adviserName}
                    </td>

                    <td class="px-5 py-4 text-sm text-muted-foreground">
                      {course.studentCount}
                    </td>

                    <td class="px-5 py-4 text-right">
                      <a
                        class="text-sm font-semibold text-primary underline-offset-4 hover:underline"
                        href={`/admin/section-courses/${course.id}`}
                      >
                        View
                      </a>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </Panel>

      <Panel padding="none">
        <div class="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Students</h2>

          <p class="text-sm text-muted-foreground">
            {formatCount(section.students.length, "student")}
          </p>
        </div>

        {#if section.students.length === 0}
          <div class="p-5">
            <EmptyState
              title="No students in this section"
              description="Student records appear here after placement."
            />
          </div>
        {:else}
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-left tabular-nums">
              <thead class="bg-lcc-chalk">
                <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
                  <th class="px-5 py-3">Student ID</th>

                  <th class="px-5 py-3">Name</th>
                </tr>
              </thead>

              <tbody>
                {#each section.students as student (student.studentId)}
                  <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                    <td class="px-5 py-4 text-sm text-muted-foreground">
                      {student.studentId}
                    </td>

                    <td class="px-5 py-4 text-sm font-medium">
                      {student.name}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </Panel>
    </div>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Section record</h2>

        <dl class="mt-4 divide-y divide-border">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Code</dt>

            <dd class="font-medium uppercase">{section.code}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Program</dt>

            <dd class="text-right font-medium">
              {section.programCode.toUpperCase()}
            </dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Term</dt>

            <dd class="font-medium uppercase">{section.termCode}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-muted-foreground">Term ID</dt>

            <dd class="font-mono text-xs">{section.termId}</dd>
          </div>
        </dl>
      </Panel>

      <Panel>
        {#if section.archivedAt}
          <h2 class="text-base font-semibold">Restore section</h2>

          <p class="mt-2 text-sm leading-6 text-muted-foreground">
            Restored sections return to the active list.
          </p>

          <form novalidate method="post" action="?/restore" use:enhance class="mt-4 space-y-3">
            <FormField for="restore-section-reason" label="Reason" optional>
              <Input
                id="restore-section-reason"
                name="reason"
                placeholder="Why does this section return?"
              />
            </FormField>

            <Button type="submit" variant="secondary" size="sm">
              Restore section
            </Button>
          </form>
        {:else}
          <h2 class="text-base font-semibold">Archive section</h2>

          <p class="mt-2 text-sm leading-6 text-muted-foreground">
            Archive the section to hide it from lists.
          </p>

          <form novalidate method="post" action="?/archive" use:enhance class="mt-4 space-y-3">
            <FormField for="archive-section-reason" label="Reason">
              <textarea
                id="archive-section-reason"
                name="reason"
                class={textareaClass}
                placeholder="Why does this section close?"
              ></textarea>
            </FormField>

            <Button type="submit" variant="danger" size="sm">
              Archive section
            </Button>
          </form>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>

        <div class="mt-4 space-y-3">
          <a
            class="block text-sm font-semibold text-primary underline-offset-4 hover:underline"
            href="/admin/section-courses"
          >
            Open section courses
          </a>

          <a
            class="block text-sm font-semibold text-primary underline-offset-4 hover:underline"
            href="/admin/catalog"
          >
            Open course catalog
          </a>
        </div>
      </Panel>
    </aside>
  </div>
</div>
