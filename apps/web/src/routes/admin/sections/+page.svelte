<script lang="ts">
  import { formatCount } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import { applyFilters } from "#lib/filter-form.ts"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const count = $derived(formatCount(data.sections.length, "section"))
</script>

<div class="space-y-8">
  <PageHeader
    icon="layers"
    accent="green"
    title="Sections"
    description="Open a section for a program and a term."
  >
    <Button href="/admin/sections/new">
      <Icon name="plus" class="size-4" />
      Create section
    </Button>
  </PageHeader>

  <Panel padding="sm">
    <form novalidate method="get" onsubmit={applyFilters} class="flex flex-wrap items-end gap-3">
      <label class="min-w-48 flex-1">
        <span class="text-sm font-semibold">Search</span>
        <input
          class={`${inputClass} mt-2`}
          name="search"
          value={data.search}
          placeholder="Code, program, or term"
        />
      </label>
      <label class="w-full sm:w-56">
        <span class="text-sm font-semibold">Program code</span>
        <input
          class={`${inputClass} mt-2`}
          name="program"
          value={data.programCode}
          placeholder="bsit"
        />
      </label>
      <label class="w-full sm:w-56">
        <span class="text-sm font-semibold">Term</span>
        <select class={`${selectClass} mt-2`} name="term" value={data.termCode}>
          <option value="">All terms</option>
          {#each data.terms as term (term.id)}
            <option value={term.code}>{term.code.toUpperCase()} · {term.name}</option>
          {/each}
        </select>
      </label>
      <label class="w-full sm:w-44">
        <span class="text-sm font-semibold">Archive</span>
        <select class={`${selectClass} mt-2`} name="archive" value={data.archive}>
          <option value="active">Active records</option>
          <option value="archived">Archived</option>
          <option value="all">All records</option>
        </select>
      </label>
      <Button type="submit" variant="secondary" size="sm">Apply</Button>
      <Button href="/admin/sections" variant="ghost" size="sm">Reset</Button>
    </form>
  </Panel>

  {#if data.sections.length === 0}
    <EmptyState
      title="No sections found"
      description={data.search || data.programCode || data.termCode
        ? "No section matches these filters. Reset the filters or include archived records."
        : "Create the first section for a program and a term."}
    >
      <Button href="/admin/sections/new">
      <Icon name="plus" class="size-4" />
      Create section
    </Button>
    </EmptyState>
  {:else}
    <Panel padding="none">
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full border-collapse text-left tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th class="px-5 py-3">Code</th>
              <th class="px-5 py-3">Program</th>
              <th class="px-5 py-3">Term</th>
              <th class="px-5 py-3">Courses</th>
              <th class="px-5 py-3">Students</th>
              <th class="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {#each data.sections as section (section.id)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                <td class="px-5 py-4">
                  <p class="text-sm font-semibold uppercase">{section.code}</p>
                  {#if section.archivedAt}
                    <div class="mt-2"><StatusDot label="Archived" tone="closed" /></div>
                  {/if}
                </td>
                <td class="px-5 py-4">
                  <p class="text-sm">{section.programCode.toUpperCase()}</p>
                  <p class="mt-0.5 text-xs text-lcc-stone">{section.programName}</p>
                </td>
                <td class="px-5 py-4 text-sm uppercase text-lcc-stone">{section.termCode}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{section.courseCount}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{section.studentCount}</td>
                <td class="px-5 py-4 text-right">
                  <a
                    class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
                    href={`/admin/sections/${section.id}`}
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
        {#each data.sections as section (section.id)}
          <li class="p-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="font-semibold uppercase">{section.code}</p>
                <p class="mt-1 text-sm text-lcc-stone">{section.programCode.toUpperCase()} · {section.termCode}</p>
                {#if section.archivedAt}
                  <div class="mt-2"><StatusDot label="Archived" tone="closed" /></div>
                {/if}
              </div>
              <a
                class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
                href={`/admin/sections/${section.id}`}
              >
                View
              </a>
            </div>
            <p class="mt-3 text-xs text-lcc-stone">
              {formatCount(section.courseCount, "course")} · {formatCount(section.studentCount, "student")}
            </p>
          </li>
        {/each}
      </ul>

      <p class="border-t border-lcc-line px-5 py-4 text-sm text-lcc-stone">{count}</p>
    </Panel>
  {/if}
</div>
