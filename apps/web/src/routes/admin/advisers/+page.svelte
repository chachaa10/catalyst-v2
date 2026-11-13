<script lang="ts">
  import { formatCount, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  let query = $state("")
  let status = $state("all")

  const head = "px-5 py-3"
  const cell = "px-5 py-4 align-middle"

  const rows = $derived.by(() => {
    const term = query.trim().toLowerCase()
    return data.rows.filter((row) => {
      const matchesQuery =
        term === "" ||
        [row.fullName, row.email, ...row.sectionCourses].some((value) =>
          value.toLowerCase().includes(term)
        )
      return matchesQuery && (status === "all" || row.status === status)
    })
  })

  const reset = () => {
    query = ""
    status = "all"
  }
</script>

<div class="space-y-6">
  {#if data.flash}
    <Notice tone="success">
      The adviser account is ready. The system sent the temporary password to
      the email address.
    </Notice>
  {/if}

  <PageHeader
    icon="users"
    accent="plum"
    title="Advisers"
    description="Manage adviser accounts and section course assignments."
  >
    <Button href="/admin/advisers/new">
      <Icon name="plus" class="size-4" />
      Create adviser
    </Button>
  </PageHeader>

  <Panel padding="sm">
    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label for="adviser-search" class="text-sm font-semibold text-lcc-ink">
          Search
        </label>
        <input
          id="adviser-search"
          bind:value={query}
          class="{inputClass} mt-2"
          placeholder="Name, email, or section course"
          type="search"
        />
      </div>
      <div>
        <label for="adviser-status" class="text-sm font-semibold text-lcc-ink">
          Status
        </label>
        <select id="adviser-status" bind:value={status} class="{selectClass} mt-2">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="deactivated">Deactivated</option>
        </select>
      </div>
    </div>
    <div
      class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-lcc-line pt-3"
    >
      <p class="text-sm text-lcc-stone" aria-live="polite">
        {formatCount(rows.length, "adviser")} shown
      </p>
      <button
        type="button"
        onclick={reset}
        class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-[3px] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt"
      >
        Reset filters
      </button>
    </div>
  </Panel>

  {#if rows.length === 0}
    <Panel>
      <EmptyState
        title="No advisers match these filters."
        description="Change the search or status to see other records."
      >
        <Button variant="secondary" onclick={reset}>Reset filters</Button>
      </EmptyState>
    </Panel>
  {:else}
    <div
      class="hidden overflow-hidden rounded-panel border border-lcc-line bg-lcc-paper md:block"
    >
      <div class="overflow-x-auto">
        <table class="w-full min-w-[820px] border-collapse text-left text-sm tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th scope="col" class={head}>Name</th>
              <th scope="col" class={head}>Section courses</th>
              <th scope="col" class={head}>Students</th>
              <th scope="col" class={head}>Placements</th>
              <th scope="col" class={head}>Status</th>
              <th scope="col" class={head}>Action</th>
            </tr>
          </thead>
          <tbody>
            {#each rows as row (row.id)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                <td class={cell}>
                  <a
                    href={`/admin/advisers/${row.id}`}
                    class="font-semibold text-lcc-ink hover:text-lcc-cobalt-deep"
                  >
                    {row.fullName}
                  </a>
                  <p class="mt-0.5 text-[13px] text-lcc-stone">{row.email}</p>
                </td>
                <td class={cell}>
                  {#each row.sectionCourses as course (course)}
                    <span class="block">{course}</span>
                  {/each}
                </td>
                <td class="{cell} tabular-nums">{row.studentCount}</td>
                <td class="{cell} tabular-nums">{row.activePlacements}</td>
                <td class={cell}>
                  <StatusDot
                    label={formatStatus(row.status)}
                    tone={statusTone(row.status)}
                  />
                </td>
                <td class={cell}>
                  <a
                    href={`/admin/advisers/${row.id}`}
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
      {#each rows as row (row.id)}
        <li class="rounded-panel border border-lcc-line bg-lcc-paper p-5">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <a
                href={`/admin/advisers/${row.id}`}
                class="font-semibold text-lcc-ink hover:text-lcc-cobalt-deep"
              >
                {row.fullName}
              </a>
              <p class="mt-0.5 truncate text-[13px] text-lcc-stone">{row.email}</p>
            </div>
            <StatusDot
              label={formatStatus(row.status)}
              tone={statusTone(row.status)}
            />
          </div>
          <dl class="mt-4 grid grid-cols-2 gap-3 border-t border-lcc-line pt-4 text-sm">
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Students
              </dt>
              <dd class="mt-1 tabular-nums">{row.studentCount}</dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Placements
              </dt>
              <dd class="mt-1 tabular-nums">{row.activePlacements}</dd>
            </div>
          </dl>
          <a
            href={`/admin/advisers/${row.id}`}
            class="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-lcc-cobalt-deep underline-offset-[3px] hover:underline"
          >
            View record
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>
