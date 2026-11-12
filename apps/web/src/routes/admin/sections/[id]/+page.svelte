<script lang="ts">
  import { formatCount } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, textareaClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Field from "#lib/ui/field.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const section = $derived(data.section)
  const values = $derived(
    (form as { values?: Record<string, string> } | null | undefined)?.values
  )
  const courseCount = $derived(formatCount(section.courses.length, "course"))
  const studentCount = $derived(formatCount(section.students.length, "student"))
</script>

<div class="space-y-8">
  <PageHeader
    icon="layers"
    accent="green"
    title={section.code}
    description={`${section.programName} / ${section.termCode}`}
  >
    {#if section.archivedAt}
      <StatusDot label="Archived" tone="closed" />
    {/if}
    <Button href="/admin/sections" variant="secondary">Back to sections</Button>
    {#if !section.archivedAt}
      <Button href={`/admin/section-courses/new?section=${section.id}`}>Add course</Button>
    {/if}
  </PageHeader>

  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  {#if section.archivedAt}
    <Notice tone="warning">
      This section is archived. Restore it before you add courses or change the code.
    </Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Program", value: section.programCode.toUpperCase() },
      { label: "Term", value: section.termCode },
      { label: "Courses", value: String(section.courses.length) },
      { label: "Students", value: String(section.students.length) },
    ]}
  />

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      {#if !section.archivedAt}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Edit section</h2>
          <p class="mt-1 text-sm leading-6 text-lcc-stone">
            Change the section code. The program and term stay the same.
          </p>
          <form method="post" action="?/update" class="mt-4 flex flex-wrap items-end gap-3">
            <Field for="section-code" label="Section code" class="min-w-48 flex-1">
              <input
                id="section-code"
                name="code"
                class={inputClass}
                value={values?.code ?? section.code}
                maxlength="32"
                required
              />
            </Field>
            <Button type="submit" variant="secondary">Save changes</Button>
          </form>
        </Panel>
      {/if}

      <Panel padding="none">
        <div class="flex items-center justify-between border-b border-lcc-line px-5 py-4">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Courses</h2>
          <p class="text-sm text-lcc-stone">{courseCount}</p>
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
            <table class="w-full border-collapse text-left">
              <thead class="bg-lcc-blue-soft/30">
                <tr class="border-b border-lcc-line text-[11px] uppercase tracking-[0.08em] text-lcc-stone">
                  <th class="px-5 py-3 font-semibold">Course</th>
                  <th class="px-5 py-3 font-semibold">Adviser</th>
                  <th class="px-5 py-3 font-semibold">Students</th>
                  <th class="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {#each section.courses as course (course.id)}
                  <tr class="border-b border-lcc-line/70 last:border-0">
                    <td class="px-5 py-4">
                      <p class="text-sm font-semibold">{course.courseCode}</p>
                      <p class="mt-0.5 text-xs text-lcc-stone">{course.courseName}</p>
                    </td>
                    <td class="px-5 py-4 text-sm text-lcc-stone">{course.adviserName}</td>
                    <td class="px-5 py-4 text-sm text-lcc-stone">{course.studentCount}</td>
                    <td class="px-5 py-4 text-right">
                      <a
                        class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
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
        <div class="flex items-center justify-between border-b border-lcc-line px-5 py-4">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Students</h2>
          <p class="text-sm text-lcc-stone">{studentCount}</p>
        </div>
        {#if section.students.length === 0}
          <div class="p-5">
            <EmptyState
              title="No students in this section"
              description="Student records appear here after placement in this section."
            />
          </div>
        {:else}
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-left">
              <thead class="bg-lcc-blue-soft/30">
                <tr class="border-b border-lcc-line text-[11px] uppercase tracking-[0.08em] text-lcc-stone">
                  <th class="px-5 py-3 font-semibold">Student ID</th>
                  <th class="px-5 py-3 font-semibold">Name</th>
                </tr>
              </thead>
              <tbody>
                {#each section.students as student (student.studentId)}
                  <tr class="border-b border-lcc-line/70 last:border-0">
                    <td class="px-5 py-4 text-sm text-lcc-stone">{student.studentId}</td>
                    <td class="px-5 py-4 text-sm font-medium">{student.name}</td>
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
        <dl class="mt-4 divide-y divide-lcc-line">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Code</dt>
            <dd class="font-medium">{section.code}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Program</dt>
            <dd class="text-right font-medium">{section.programCode.toUpperCase()}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Term</dt>
            <dd class="font-medium">{section.termCode}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Term ID</dt>
            <dd class="font-mono text-xs">{section.termId}</dd>
          </div>
        </dl>
      </Panel>

      <Panel>
        {#if section.archivedAt}
          <h2 class="text-base font-semibold">Restore section</h2>
          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            Restored sections return to the active list.
          </p>
          <form method="post" action="?/restore" class="mt-4 space-y-3">
            <Field for="restore-section-reason" label="Reason" optional>
              <input
                id="restore-section-reason"
                name="reason"
                class={inputClass}
                maxlength="500"
                placeholder="Why is this section restored?"
              />
            </Field>
            <Button type="submit" variant="secondary" size="sm">Restore section</Button>
          </form>
        {:else}
          <h2 class="text-base font-semibold">Archive section</h2>
          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            Archiving hides the section. Remove or archive its courses first.
          </p>
          <form method="post" action="?/archive" class="mt-4 space-y-3">
            <Field for="archive-section-reason" label="Reason">
              <textarea
                id="archive-section-reason"
                name="reason"
                class={textareaClass}
                maxlength="500"
                required
                placeholder="Why is this section archived?"
              ></textarea>
            </Field>
            <Button type="submit" variant="danger" size="sm">Archive section</Button>
          </form>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>
        <div class="mt-4 space-y-3">
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href="/admin/section-courses"
          >
            Open section courses
          </a>
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href="/admin/catalog"
          >
            Open course catalog
          </a>
        </div>
      </Panel>
    </aside>
  </div>
</div>
