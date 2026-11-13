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
  let program = $state("all")
  let placement = $state("all")
  let account = $state("all")

  const programs = $derived([...new Set(data.rows.map((row) => row.program))])
  const placements = ["active", "completed", "ended", "none"] as const
  const accounts = ["active", "deactivated"] as const
  const head = "px-5 py-3"
  const cell = "px-5 py-4 align-middle"

  const initials = (name: string) =>
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("")

  const rows = $derived.by(() => {
    const term = query.trim().toLowerCase()
    return data.rows.filter((row) => {
      const matchesQuery =
        term === "" ||
        [
          row.fullName,
          row.studentId,
          row.email,
          row.program,
          row.section,
          row.sectionCourse,
          row.term,
          row.yearLevel,
        ].some((value) => value.toLowerCase().includes(term))
      return (
        matchesQuery &&
        (program === "all" || row.program === program) &&
        (placement === "all" || row.placementStatus === placement) &&
        (account === "all" || row.accountStatus === account)
      )
    })
  })

  const reset = () => {
    query = ""
    program = "all"
    placement = "all"
    account = "all"
  }
</script>

<div class="space-y-6">
  {#if data.flash}
    <Notice tone="success">
      The student account is ready. The system sent the temporary password to the
      email address.
    </Notice>
  {/if}

  <PageHeader
    icon="graduation-cap"
    accent="plum"
    title="Students"
    description="Manage student records and imports."
  >
    <Button href="/admin/students/import" variant="secondary">
      <Icon name="upload" class="size-4" />
      Import students
    </Button>
    <Button href="/admin/students/new">
      <Icon name="plus" class="size-4" />
      Create student
    </Button>
  </PageHeader>

  <Panel padding="sm">
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <label for="student-search" class="text-sm font-semibold text-lcc-ink">
          Search
        </label>
        <input
          id="student-search"
          bind:value={query}
          class="{inputClass} mt-2"
          placeholder="Name, ID, program, or section"
          type="search"
        />
      </div>

      <div>
        <label for="student-program" class="text-sm font-semibold text-lcc-ink">
          Program
        </label>
        <select id="student-program" bind:value={program} class="{selectClass} mt-2">
          <option value="all">All programs</option>
          {#each programs as item (item)}
            <option value={item}>{item}</option>
          {/each}
        </select>
      </div>

      <div>
        <label for="student-placement" class="text-sm font-semibold text-lcc-ink">
          Placement
        </label>
        <select id="student-placement" bind:value={placement} class="{selectClass} mt-2">
          <option value="all">All placements</option>
          {#each placements as item (item)}
            <option value={item}>{formatStatus(item)}</option>
          {/each}
        </select>
      </div>

      <div>
        <label for="student-account" class="text-sm font-semibold text-lcc-ink">
          Account
        </label>
        <select id="student-account" bind:value={account} class="{selectClass} mt-2">
          <option value="all">All accounts</option>
          {#each accounts as item (item)}
            <option value={item}>{formatStatus(item)}</option>
          {/each}
        </select>
      </div>
    </div>

    <div
      class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-lcc-line pt-3"
    >
      <p class="text-sm text-lcc-stone" aria-live="polite">
        {formatCount(rows.length, "student")} shown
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
        title="No students match these filters."
        description="Change the search or filters to see other records."
      >
        <Button variant="secondary" onclick={reset}>Reset filters</Button>
      </EmptyState>
    </Panel>
  {:else}
    <div
      class="hidden overflow-hidden rounded-panel border border-lcc-line bg-lcc-paper md:block"
    >
      <div class="overflow-x-auto">
        <table class="w-full min-w-[900px] border-collapse text-left text-sm tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th scope="col" class={head}>Student ID</th>
              <th scope="col" class={head}>Name</th>
              <th scope="col" class={head}>Program</th>
              <th scope="col" class={head}>Section</th>
              <th scope="col" class={head}>Placement</th>
              <th scope="col" class={head}>Account</th>
              <th scope="col" class={head}>Action</th>
            </tr>
          </thead>
          <tbody>
            {#each rows as row (row.id)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                <td class={cell}>
                  <span class="font-medium tabular-nums text-lcc-ink">
                    {row.studentId}
                  </span>
                </td>
                <td class={cell}>
                  <div class="flex items-center gap-3">
                    <span
                      class="grid size-9 shrink-0 place-items-center rounded-full bg-lcc-blue-soft text-[11px] font-bold text-lcc-cobalt-deep"
                      aria-hidden="true"
                    >
                      {initials(row.fullName)}
                    </span>
                    <div class="min-w-0">
                      <a
                        href={`/admin/students/${row.id}`}
                        class="font-semibold text-lcc-ink hover:text-lcc-cobalt-deep"
                      >
                        {row.fullName}
                      </a>
                      <p class="mt-0.5 text-[13px] text-lcc-stone">
                        {row.email || "No email"}
                      </p>
                    </div>
                  </div>
                </td>
                <td class={cell}>{row.program}</td>
                <td class={cell}>
                  {row.section}
                  <p class="mt-0.5 text-[13px] text-lcc-stone">
                    {row.sectionCourse}
                  </p>
                </td>
                <td class={cell}>
                  <StatusDot
                    label={formatStatus(row.placementStatus)}
                    tone={statusTone(row.placementStatus)}
                  />
                </td>
                <td class={cell}>
                  <StatusDot
                    label={formatStatus(row.accountStatus)}
                    tone={statusTone(row.accountStatus)}
                  />
                </td>
                <td class={cell}>
                  <a
                    href={`/admin/students/${row.id}`}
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
                href={`/admin/students/${row.id}`}
                class="font-semibold text-lcc-ink hover:text-lcc-cobalt-deep"
              >
                {row.fullName}
              </a>
              <p class="mt-0.5 text-[13px] text-lcc-stone">{row.studentId}</p>
            </div>
            <StatusDot
              label={formatStatus(row.accountStatus)}
              tone={statusTone(row.accountStatus)}
            />
          </div>

          <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-lcc-line pt-4 text-sm">
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Program
              </dt>
              <dd class="mt-1">{row.program}</dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Section
              </dt>
              <dd class="mt-1">{row.section}</dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Placement
              </dt>
              <dd class="mt-1">
                <StatusDot
                  label={formatStatus(row.placementStatus)}
                  tone={statusTone(row.placementStatus)}
                />
              </dd>
            </div>
            <div>
              <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Term
              </dt>
              <dd class="mt-1">{row.term}</dd>
            </div>
          </dl>

          <a
            href={`/admin/students/${row.id}`}
            class="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-lcc-cobalt-deep underline-offset-[3px] hover:underline"
          >
            View record
          </a>
        </li>
      {/each}
    </ul>

    <p class="text-sm text-lcc-stone">
      Showing {rows.length} of {formatCount(data.rows.length, "student")}.
    </p>
  {/if}
</div>
