<script lang="ts">
  import { formatCount } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const count = $derived(formatCount(data.courses.length, "section course"))
</script>

<div class="space-y-8">
  <PageHeader
    icon="book-open"
    accent="green"
    title="Section courses"
    description="Assign an adviser to each course in a section."
  >
    <Button href="/admin/section-courses/new">
      <Icon name="plus" class="size-4" />
      Add section course
    </Button>
  </PageHeader>

  <Panel padding="sm">
    <form method="get" class="flex flex-wrap items-end gap-3">
      <label class="min-w-56 flex-1">
        <span class="text-sm font-semibold">Search</span>
        <input
          class={`${inputClass} mt-2`}
          name="search"
          value={data.search}
          placeholder="Section or course"
        />
      </label>
      <Button type="submit" variant="secondary" size="sm">Apply</Button>
      <Button href="/admin/section-courses" variant="ghost" size="sm">Reset</Button>
    </form>
  </Panel>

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
        <table class="w-full border-collapse text-left">
          <thead class="bg-lcc-blue-soft/30">
            <tr class="border-b border-lcc-line text-[11px] uppercase tracking-[0.08em] text-lcc-stone">
              <th class="px-5 py-3 font-semibold">Course</th>
              <th class="px-5 py-3 font-semibold">Section</th>
              <th class="px-5 py-3 font-semibold">Program</th>
              <th class="px-5 py-3 font-semibold">Term</th>
              <th class="px-5 py-3 font-semibold">Adviser</th>
              <th class="px-5 py-3 font-semibold">Students</th>
              <th class="px-5 py-3 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {#each data.courses as course (course.id)}
              <tr class="border-b border-lcc-line/70 last:border-0">
                <td class="px-5 py-4">
                  <p class="text-sm font-semibold">{course.courseCode}</p>
                  <p class="mt-0.5 text-xs text-lcc-stone">{course.courseName}</p>
                </td>
                <td class="px-5 py-4 text-sm">{course.sectionCode}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{course.programCode.toUpperCase()}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{course.termCode}</td>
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
              <div>
                <p class="font-semibold">{course.courseCode} · {course.courseName}</p>
                <p class="mt-1 text-sm text-lcc-stone">{course.sectionCode} · {course.termCode}</p>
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

      <p class="border-t border-lcc-line px-5 py-4 text-sm text-lcc-stone">{count}</p>
    </Panel>
  {/if}
</div>
