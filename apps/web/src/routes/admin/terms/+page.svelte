<script lang="ts">
  import { formatCount, formatDate, formatStatus, statusTone } from "#lib/admin/format.ts"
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

  const head = "px-5 py-3"
  const cell = "px-5 py-4 align-middle"
</script>

<div class="space-y-6">
  <PageHeader
    icon="calendar"
    accent="green"
    title="Terms"
    description="Plan and open academic terms. One term can be active at a time."
  >
    <Button href="/admin/terms/new">
      <Icon name="plus" class="size-4" />
      Create term
    </Button>
  </PageHeader>

  <Panel padding="sm">
    <form novalidate method="get" onsubmit={applyFilters} class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_170px_170px_auto]">
      <div>
        <label for="term-search" class="text-sm font-semibold text-lcc-ink">
          Search
        </label>
        <input
          id="term-search"
          name="search"
          value={data.search}
          class="{inputClass} mt-2"
          placeholder="Code or name"
          type="search"
        />
      </div>
      <div>
        <label for="term-state" class="text-sm font-semibold text-lcc-ink">
          State
        </label>
        <select id="term-state" name="state" value={data.state} class="{selectClass} mt-2">
          <option value="all">All states</option>
          <option value="planned">Planned</option>
          <option value="active">Active</option>
          <option value="closed">Closed</option>
        </select>
      </div>
      <div>
        <label for="term-archive" class="text-sm font-semibold text-lcc-ink">
          Archive
        </label>
        <select id="term-archive" name="archive" value={data.archive} class="{selectClass} mt-2">
          <option value="active">Active records</option>
          <option value="archived">Archived</option>
          <option value="all">All records</option>
        </select>
      </div>
      <div class="flex items-end gap-2">
        <Button type="submit" variant="secondary" size="sm">Apply</Button>
        <Button href="/admin/terms" variant="ghost" size="sm">Reset</Button>
      </div>
    </form>
  </Panel>

  {#if data.terms.length === 0}
    <Panel>
      <EmptyState
        title="No terms found."
        description="Create a term or change the filters. Archived terms are hidden by default."
      >
        <Button href="/admin/terms/new">
      <Icon name="plus" class="size-4" />
      Create term
    </Button>
      </EmptyState>
    </Panel>
  {:else}
    <div class="hidden overflow-hidden rounded-panel border border-lcc-line bg-lcc-paper md:block">
      <div class="overflow-x-auto">
        <table class="w-full min-w-[900px] border-collapse text-left text-sm tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th scope="col" class={head}>Code</th>
              <th scope="col" class={head}>Name</th>
              <th scope="col" class={head}>Period</th>
              <th scope="col" class={head}>State</th>
              <th scope="col" class={head}>Sections</th>
              <th scope="col" class={head}>Students</th>
              <th scope="col" class={head}>Action</th>
            </tr>
          </thead>
          <tbody>
            {#each data.terms as term (term.id)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                <td class={cell}>
                  <span class="font-medium uppercase tabular-nums">{term.code}</span>
                </td>
                <td class={cell}>
                  <a
                    href={`/admin/terms/${term.id}`}
                    class="font-semibold text-lcc-ink hover:text-lcc-cobalt-deep"
                  >
                    {term.name}
                  </a>
                </td>
                <td class={cell}>
                  {formatDate(term.startsAt)} to {formatDate(term.endsAt)}
                </td>
                <td class={cell}>
                  {#if term.archivedAt}
                    <StatusDot label="Archived" tone="closed" />
                  {:else}
                    <StatusDot label={formatStatus(term.state)} tone={statusTone(term.state)} />
                  {/if}
                </td>
                <td class="{cell} tabular-nums">{term.sectionCount}</td>
                <td class="{cell} tabular-nums">{term.studentCount}</td>
                <td class={cell}>
                  <a
                    href={`/admin/terms/${term.id}`}
                    class="font-semibold text-lcc-cobalt-deep underline-offset-[3px] hover:underline"
                  >
                    View
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>

    <ul class="grid gap-3 md:hidden">
      {#each data.terms as term (term.id)}
        <li class="rounded-panel border border-lcc-line bg-lcc-paper p-5">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <a
                href={`/admin/terms/${term.id}`}
                class="font-semibold text-lcc-ink hover:text-lcc-cobalt-deep"
              >
                {term.name}
              </a>
              <p class="mt-0.5 text-[13px] uppercase tabular-nums text-lcc-stone">{term.code}</p>
            </div>
            {#if term.archivedAt}
              <StatusDot label="Archived" tone="closed" />
            {:else}
              <StatusDot label={formatStatus(term.state)} tone={statusTone(term.state)} />
            {/if}
          </div>
          <p class="mt-3 border-t border-lcc-line pt-3 text-sm text-lcc-stone">
            {formatDate(term.startsAt)} to {formatDate(term.endsAt)}
          </p>
          <dl class="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Sections
              </dt>
              <dd class="mt-1 tabular-nums">{term.sectionCount}</dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Students
              </dt>
              <dd class="mt-1 tabular-nums">{term.studentCount}</dd>
            </div>
          </dl>
          <a
            href={`/admin/terms/${term.id}`}
            class="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-lcc-cobalt-deep underline-offset-[3px] hover:underline"
          >
            View term
          </a>
        </li>
      {/each}
    </ul>

    <p class="text-sm text-lcc-stone">
      {formatCount(data.terms.length, "term")} shown.
    </p>
  {/if}
</div>
