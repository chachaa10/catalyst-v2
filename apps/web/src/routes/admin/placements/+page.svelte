<script lang="ts">
  import { formatCount, formatDate, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import { applyFilters } from "#lib/filter-form.ts"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const count = $derived(formatCount(data.placements.length, "placement"))
</script>

<div class="space-y-8">
  <PageHeader
    icon="building"
    accent="amber"
    title="Placements"
    description="Track active, completed, and ended student placements."
  />

  <Panel padding="sm">
    <form novalidate method="get" onsubmit={applyFilters} class="flex flex-wrap items-end gap-3">
      <label class="min-w-56 flex-1">
        <span class="text-sm font-semibold">Search</span>
        <input
          class={`${inputClass} mt-2`}
          name="search"
          value={data.search}
          placeholder="Student ID or company"
        />
      </label>
      <label class="w-full sm:w-56">
        <span class="text-sm font-semibold">Status</span>
        <select class={`${selectClass} mt-2`} name="status" value={data.status}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="ended">Ended</option>
        </select>
      </label>
      <Button type="submit" variant="secondary" size="sm">Apply</Button>
      <Button href="/admin/placements" variant="ghost" size="sm">Reset</Button>
    </form>
  </Panel>

  {#if data.placements.length === 0}
    <EmptyState
      title="No placements found"
      description={data.search || data.status
        ? "No placement matches these filters. Reset the filters to see all placements."
        : "Placements appear here after a company accepts a student."}
    />
  {:else}
    <Panel padding="none">
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full border-collapse text-left tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th class="px-5 py-3">Student</th>
              <th class="px-5 py-3">Company</th>
              <th class="px-5 py-3">Period</th>
              <th class="px-5 py-3">Status</th>
              <th class="px-5 py-3">Adviser</th>
              <th class="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {#each data.placements as placement (placement.id)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                <td class="px-5 py-4 text-sm font-semibold">{placement.studentCode}</td>
                <td class="px-5 py-4 text-sm">{placement.companyName}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">
                  {formatDate(placement.startsAt)} to {formatDate(placement.endsAt)}
                </td>
                <td class="px-5 py-4">
                  <StatusDot label={formatStatus(placement.status)} tone={statusTone(placement.status)} />
                </td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{placement.adviserName}</td>
                <td class="px-5 py-4 text-right">
                  <a
                    class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
                    href={`/admin/placements/${placement.id}`}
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
        {#each data.placements as placement (placement.id)}
          <li class="p-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="font-semibold">{placement.studentCode}</p>
                <p class="mt-1 text-sm text-lcc-stone">{placement.companyName}</p>
                <p class="mt-2 text-xs text-lcc-stone">Adviser: {placement.adviserName}</p>
              </div>
              <a
                class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
                href={`/admin/placements/${placement.id}`}
              >
                View
              </a>
            </div>
            <div class="mt-3 flex items-center justify-between gap-3">
              <StatusDot label={formatStatus(placement.status)} tone={statusTone(placement.status)} />
              <p class="text-xs text-lcc-stone">
                {formatDate(placement.startsAt)} to {formatDate(placement.endsAt)}
              </p>
            </div>
          </li>
        {/each}
      </ul>

      <p class="border-t border-lcc-line px-5 py-4 text-sm text-lcc-stone">{count}</p>
    </Panel>
  {/if}
</div>
