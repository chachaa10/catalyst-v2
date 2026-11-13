<script lang="ts">
  import { formatCount, formatHours } from "#lib/admin/format.ts"
  import { inputClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  let query = $state("")

  const matches = (value: string, term: string) =>
    value.toLowerCase().includes(term)

  const programs = $derived.by(() => {
    const term = query.trim().toLowerCase()
    return data.catalog.programs
      .map((program) => {
        const programMatch =
          term === "" || matches(program.name, term) || matches(program.code, term)
        const courses = data.catalog.courses.filter(
          (course) =>
            course.programCode === program.code &&
            (programMatch ||
              matches(course.name, term) ||
              matches(course.code, term))
        )
        return { ...program, courses }
      })
      .filter((program) => program.courses.length > 0)
  })

  const courseCount = $derived(
    programs.reduce((total, program) => total + program.courses.length, 0)
  )
</script>

<div class="space-y-8">
  <PageHeader
    icon="list"
    accent="green"
    title="Catalog"
    description="Programs and OJT courses available to sections."
  />

  <Panel padding="sm">
    <div class="flex flex-wrap items-end gap-3">
      <label class="min-w-56 flex-1">
        <span class="text-sm font-semibold">Search</span>
        <input
          class={`${inputClass} mt-2`}
          bind:value={query}
          placeholder="Program or course"
        />
      </label>
      <p class="pb-3 text-sm text-lcc-stone">
        {formatCount(programs.length, "program")} · {formatCount(courseCount, "course")}
      </p>
    </div>
  </Panel>

  {#if programs.length === 0}
    <EmptyState
      title="No programs match this search"
      description="Reset the search to see the full catalog."
    >
      <button
        class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4"
        onclick={() => (query = "")}
        type="button"
      >
        Reset search
      </button>
    </EmptyState>
  {:else}
    <div class="grid gap-6 md:grid-cols-2">
      {#each programs as program (program.code)}
        <Panel>
          <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
            {program.code.toUpperCase()}
          </p>
          <h2 class="mt-2 text-xl font-semibold tracking-[-0.01em]">{program.name}</h2>
          <p class="mt-1 text-xs text-lcc-stone">OJT starts in {program.ojtStartYear === 3 ? "3rd" : "4th"} Year · <a class="underline underline-offset-4" href="/admin/programs">Manage</a></p>
          <ul class="mt-4 divide-y divide-lcc-line border-t border-lcc-line">
            {#each program.courses as course (course.code)}
              <li class="flex items-start justify-between gap-4 py-3">
                <div>
                  <p class="text-sm font-medium">{course.name}</p>
                  <p class="mt-0.5 text-xs text-lcc-stone">{course.code}</p>
                </div>
                <p class="text-sm text-lcc-stone">{formatHours(course.defaultMinutes)}</p>
              </li>
            {/each}
          </ul>
        </Panel>
      {/each}
    </div>
  {/if}
</div>
