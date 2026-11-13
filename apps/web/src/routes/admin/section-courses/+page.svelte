<script lang="ts">
  // Section course list with bulk adviser assignment.
  import { formatCount } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"

  import EmptyState from "#lib/ui/empty-state.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  import { applyFilters } from "#lib/filter-form.ts"
  import { allCoursesSelected, courseLabel, groupBySection } from "./helpers.ts"
  import type { PageProps as GeneratedPageProps } from "./$types"

  interface AdviserOption {
    id: string
    name: string
  }

  interface BulkFailure { id: string, message: string }

  interface BulkResult { failed: BulkFailure[], succeeded: string[], updated: number }

  interface BulkForm { bulkResult?: BulkResult | null, message?: string }

  // The generated action type lags behind the bulk action in the language server.
  type PageProps = Omit<GeneratedPageProps, "data" | "form"> & {
    data: GeneratedPageProps["data"] & { advisers: AdviserOption[] }
    form: BulkForm | null
  }

  let { data, form }: PageProps = $props()

  let adviserId = $state("")
  let reason = $state("")
  let selected = $state<string[]>([])

  const count = $derived(formatCount(data.courses.length, "section course"))
  const allSelected = $derived(allCoursesSelected(data.courses, selected))
  const failed = $derived(form?.bulkResult?.failed ?? [])
  const succeededSections = $derived(
    form?.bulkResult ? groupBySection(data.courses, form.bulkResult.succeeded) : []
  )

  const selectEveryCourse = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement

    selected = input.checked ? data.courses.map((course) => course.id) : []
  }
</script>

<div class="space-y-8">
  <PageHeader
    icon="book-open"
    accent="green"
    title="Section courses"
    description="Assign an adviser to one course or many courses."
  >
    <Button href="/admin/section-courses/new">
      <Icon name="plus" class="size-4" />
      Add section course
    </Button>
  </PageHeader>

  <Panel padding="sm">
    <form novalidate method="get" onsubmit={applyFilters} class="flex flex-wrap items-end gap-3">
      <label class="min-w-56 flex-1">
        <span class="text-sm font-semibold">Search</span>
        <input
          class={`${inputClass} mt-2`}
          name="search"
          value={data.search}
          placeholder="Section, course, program, or term"
        />
      </label>
      <Button type="submit" variant="secondary" size="sm">Apply</Button>
      <Button href="/admin/section-courses" variant="ghost" size="sm">Reset</Button>
    </form>
  </Panel>

  <Panel padding="sm">
    <form id="bulk-assign" method="post" action="?/bulkAssign" class="flex flex-wrap items-end gap-3">
      <label class="min-w-56 flex-1">
        <span class="text-sm font-semibold">Adviser</span>
        <select name="adviserId" bind:value={adviserId} class={`${selectClass} mt-2`}>
          <option value="">Select an adviser</option>
          {#each data.advisers as adviser (adviser.id)}
            <option value={adviser.id}>{adviser.name}</option>
          {/each}
        </select>
      </label>

      <label class="min-w-48 flex-1">
        <span class="text-sm font-semibold">Reason</span>
        <input
          class={`${inputClass} mt-2`}
          name="reason"
          bind:value={reason}
          maxlength={500}
          placeholder="Optional. Stored in the audit log."
        />
      </label>

      <Button type="submit" disabled={selected.length === 0 || adviserId === ""}>
        Assign adviser
      </Button>
    </form>
  </Panel>

  {#if form?.message}
    <Notice tone="error" title="Adviser assignment failed">{form.message}</Notice>
  {:else if form?.bulkResult}
    <Notice
      tone={form.bulkResult.failed.length === 0 ? "success" : "warning"}
      title={`Adviser assigned to ${formatCount(form.bulkResult.updated, "section course")}.`}
    >
      {#if succeededSections.length > 0}
        <ul class="mt-2 space-y-1">
          {#each succeededSections as section (section.sectionCode)}
            <li>
              <span class="font-semibold uppercase">{section.sectionCode}</span>
              · {section.courseCodes.join(", ")}
            </li>
          {/each}
        </ul>
      {/if}

      {#if failed.length > 0}
        <ul class="mt-2 list-disc space-y-1 pl-5">
          {#each failed as item (item.id)}
            <li>{courseLabel(data.courses, item.id)}: {item.message}</li>
          {/each}
        </ul>
      {/if}
    </Notice>
  {/if}

  {#if data.courses.length === 0}
    <EmptyState
      title="No section courses found"
      description={data.search
        ? "No section course matches this search. Reset the filter to see all courses."
        : "Add the first course to a section."}
    >
      <Button href="/admin/section-courses/new">
        <Icon name="plus" class="size-4" />
        Add section course
      </Button>
    </EmptyState>
  {:else}
    <Panel padding="none">
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full border-collapse text-left tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr
              class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70"
            >
              <th class="w-10 px-5 py-3">
                <input
                  type="checkbox"
                  aria-label="Select every course"
                  checked={allSelected}
                  onchange={selectEveryCourse}
                />
              </th>
              <th class="px-5 py-3">Course</th>
              <th class="px-5 py-3">Section</th>
              <th class="px-5 py-3">Program</th>
              <th class="px-5 py-3">Term</th>
              <th class="px-5 py-3">Adviser</th>
              <th class="px-5 py-3">Students</th>
              <th class="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {#each data.courses as course (course.id)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                <td class="px-5 py-4">
                  <input
                    type="checkbox"
                    name="ids"
                    value={course.id}
                    form="bulk-assign"
                    bind:group={selected}
                    aria-label="Select course"
                  />
                </td>
                <td class="px-5 py-4">
                  <p class="text-sm font-semibold">{course.courseCode}</p>
                  <p class="mt-0.5 text-xs text-lcc-stone">{course.courseName}</p>
                </td>
                <td class="px-5 py-4 text-sm uppercase">{course.sectionCode}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{course.programCode.toUpperCase()}</td>
                <td class="px-5 py-4 text-sm uppercase text-lcc-stone">{course.termCode}</td>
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

      <ul class="divide-y divide-lcc-line md:hidden">
        {#each data.courses as course (course.id)}
          <li class="p-4">
            <div class="flex items-start justify-between gap-3">
              <input
                type="checkbox"
                name="ids"
                value={course.id}
                form="bulk-assign"
                bind:group={selected}
                aria-label="Select course"
                class="mt-1"
              />
              <div>
                <p class="font-semibold">{course.courseCode} · {course.courseName}</p>
                <p class="mt-1 text-sm uppercase text-lcc-stone">{course.sectionCode} · {course.termCode}</p>
              </div>
              <a
                class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
                href={`/admin/section-courses/${course.id}`}
              >
                View
              </a>
            </div>
            <p class="mt-3 text-xs text-lcc-stone">Adviser · {course.adviserName}</p>
            <p class="mt-1 text-xs text-lcc-stone">{formatCount(course.studentCount, "student")}</p>
          </li>
        {/each}
      </ul>

      <p class="border-t border-lcc-line px-5 py-4 text-sm text-lcc-stone">
        {count}
        {#if selected.length > 0}
          · {formatCount(selected.length, "course")} selected
        {/if}
      </p>
    </Panel>
  {/if}
</div>
