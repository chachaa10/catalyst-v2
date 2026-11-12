<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "$lib/components/ui/form/index.js"

  import { formatCount } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass, textareaClass } from "#lib/ui/controls.ts"

  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Field from "#lib/ui/field.svelte"
  import type { PageProps } from "./$types"

  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import { reassignAdviserSchema } from "@catalyst-v2/core/academics/contract"

  let { data, form }: PageProps = $props()
  const reassignSuper = superForm(data.reassignForm, { validators: zod4Client(reassignAdviserSchema) })

  const course = $derived(data.course)
  const { form: reassignData, enhance: reassignEnhance, message: reassignMessage } = reassignSuper
</script>

<div class="space-y-8">
  <PageHeader
    icon="book-open"
    accent="green"
    title={course.courseName}
    description={`${course.sectionCode} / ${course.termCode}`}
  >
    {#if course.archivedAt}
      <StatusDot label="Archived" tone="closed" />
    {/if}

    <Button href="/admin/section-courses" variant="secondary">Back to section courses</Button>

    <Button href={`/admin/sections/${course.sectionId}`} variant="secondary">Open section</Button>
  </PageHeader>

  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  {#if $reassignMessage}
    <Notice tone="error">{$reassignMessage}</Notice>
  {/if}

  {#if course.archivedAt}
    <Notice tone="warning">
      This section course sits in the archive. Restore it before you reassign the adviser.
    </Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Section", value: course.sectionCode },

      { label: "Program", value: course.programCode.toUpperCase() },

      { label: "Term", value: course.termCode },

      { label: "Students", value: String(course.students.length) },
    ]}
  />

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      <Panel padding="none">
        <div class="flex items-center justify-between border-b border-lcc-line px-5 py-4">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Roster</h2>

          <p class="text-sm text-lcc-stone">{formatCount(course.students.length, "student")}</p>
        </div>

        {#if course.students.length === 0}
          <div class="p-5">
            <EmptyState
              title="No students yet"
              description="Students appear here after placement in this section course."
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
                {#each course.students as student (student.studentId)}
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

      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Course record</h2>

        <dl class="mt-4 divide-y divide-lcc-line">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Course code</dt>

            <dd class="font-medium">{course.courseCode}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Section</dt>

            <dd class="font-medium">{course.sectionCode}</dd>
          </div>

          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Term</dt>

            <dd class="font-medium">{course.termCode}</dd>
          </div>
        </dl>
      </Panel>
    </div>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Adviser</h2>

        <p class="mt-3 text-sm font-medium">{course.adviserName}</p>

        <form method="post" action="?/reassign" use:reassignEnhance class="mt-5 space-y-4 border-t border-lcc-line pt-5">
          <Form.Field form={reassignSuper} name="adviserId">
            {#snippet children({ constraints })}
              <Form.Label>New adviser</Form.Label>

              <Form.Control>
                {#snippet children({ props })}
                  <select
                    {...props}

                    {...constraints}

                    bind:value={$reassignData.adviserId}

                    class={selectClass}
                  >
                    {#if !data.advisers.some((adviser) => adviser.id === course.adviserId)}
                      <option value={course.adviserId}>{course.adviserName}</option>
                    {/if}

                    {#each data.advisers as adviser (adviser.id)}
                      <option value={adviser.id}>{adviser.name}</option>
                    {/each}
                  </select>
                {/snippet}
              </Form.Control>

              <Form.FieldErrors />
            {/snippet}
          </Form.Field>

          <Form.Field form={reassignSuper} name="reason">
            {#snippet children({ constraints })}
              <Form.Label>Reason</Form.Label>

              <Form.Control>
                {#snippet children({ props })}
                  <textarea
                    {...props}

                    {...constraints}

                    bind:value={$reassignData.reason}

                    class={textareaClass}

                    rows="3"

                    maxlength="500"

                    placeholder="Why does the adviser change?"
                  ></textarea>
                {/snippet}
              </Form.Control>

              <Form.FieldErrors />
            {/snippet}
          </Form.Field>

          <p class="text-xs leading-5 text-lcc-stone">The reason is stored in the audit log.</p>

          <Button type="submit" size="sm" disabled={Boolean(course.archivedAt)}>Reassign adviser</Button>
        </form>
      </Panel>

      <Panel>
        {#if course.archivedAt}
          <h2 class="text-base font-semibold">Restore section course</h2>

          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            Restored courses return to the section course list.
          </p>

          <form method="post" action="?/restore" class="mt-4 space-y-3">
            <Field for="restore-course-reason" label="Reason" optional>
              <input
                id="restore-course-reason"
                name="reason"
                class={inputClass}
                maxlength="500"
                placeholder="Why is this course restored?"
              />
            </Field>

            <Button type="submit" variant="secondary" size="sm">Restore course</Button>
          </form>
        {:else}
          <h2 class="text-base font-semibold">Archive section course</h2>

          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            Archiving hides the course. It must have no active enrollments or placements.
          </p>

          <form method="post" action="?/archive" class="mt-4 space-y-3">
            <Field for="archive-course-reason" label="Reason">
              <textarea
                id="archive-course-reason"
                name="reason"
                class={textareaClass}
                maxlength="500"
                required
                placeholder="Why is this course archived?"
              ></textarea>
            </Field>

            <Button type="submit" variant="danger" size="sm">Archive course</Button>
          </form>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>

        <div class="mt-4 space-y-3">
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/sections/${course.sectionId}`}
          >
            Open section
          </a>

          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href="/admin/section-courses"
          >
            All section courses
          </a>
        </div>
      </Panel>
    </aside>
  </div>
</div>
