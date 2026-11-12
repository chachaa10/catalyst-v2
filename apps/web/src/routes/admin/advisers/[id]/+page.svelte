<script lang="ts">
  import { invalidateAll } from "$app/navigation"

  import { formatCount, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Field from "#lib/ui/field.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import Tabs from "#lib/ui/tabs.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const adviser = $derived(data.adviser)
  const message = $derived(
    form && typeof form === "object" && "message" in form
      ? String(form.message)
      : ""
  )
  const saved = $derived(
    Boolean(
      form && typeof form === "object" && "success" in form && form.success
    )
  )

  let lastForm: unknown = null
  $effect(() => {
    if (form && form !== lastForm) {
      lastForm = form
      if (saved) {
        void invalidateAll()
      }
    }
  })
</script>

<div class="space-y-6">
  {#snippet overview()}
    <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">
          Section course assignments
        </h2>
        <p class="mt-1 text-sm leading-6 text-lcc-stone">
          Each assignment links the adviser to a section and a course.
        </p>
        {#if adviser.sectionCourses.length === 0}
          <div class="mt-4">
            <EmptyState
              title="No section courses."
              description="This adviser has no active assignment."
            />
          </div>
        {:else}
          <ul class="mt-4 divide-y divide-lcc-line border-t border-lcc-line">
            {#each adviser.sectionCourses as course (course)}
              <li class="flex min-h-12 items-center justify-between gap-3 py-3">
                <span class="text-sm font-medium">{course}</span>
                <StatusDot label="Assigned" tone="active" />
              </li>
            {/each}
          </ul>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Account</h2>
        <div class="mt-4 flex items-center gap-2">
          <StatusDot
            label={formatStatus(adviser.status)}
            tone={statusTone(adviser.status)}
          />
        </div>
        <dl class="mt-4 divide-y divide-lcc-line border-t border-lcc-line">
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Email</dt>
            <dd class="max-w-[60%] break-all text-right text-sm font-medium">
              {adviser.email}
            </dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Role</dt>
            <dd class="text-right text-sm font-medium">Adviser</dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Students</dt>
            <dd class="text-right text-sm font-medium tabular-nums">
              {adviser.studentCount}
            </dd>
          </div>
        </dl>
      </Panel>

      <div class="space-y-6">
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Edit record</h2>
          <form method="post" action="?/update" class="mt-4 space-y-3">
            <Field for="edit-name" label="Full name">
              <input id="edit-name" name="firstName" class={inputClass} value={adviser.fullName} required />
            </Field>
            <Field for="edit-email" label="Email">
              <input id="edit-email" name="email" type="email" class={inputClass} value={adviser.email} required />
            </Field>
            <Button type="submit" size="sm">Save record</Button>
          </form>
        </Panel>

        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Account access</h2>
          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            {adviser.status === "active"
              ? "Deactivation blocks sign-in and ends active sessions."
              : "This account cannot sign in until it is reactivated."}
          </p>
          {#if adviser.status === "active"}
            <form method="post" action="?/deactivate" class="mt-4"
              onsubmit={(event) => {
                if (!window.confirm("Deactivate this account and revoke access?")) {
                  event.preventDefault();
                }
              }}>
              <Button type="submit" variant="danger" size="sm">Deactivate account</Button>
            </form>
          {:else}
            <form method="post" action="?/reactivate" class="mt-4">
              <Button type="submit" variant="secondary" size="sm">Reactivate account</Button>
            </form>
          {/if}
        </Panel>
      </div>
    </div>
  {/snippet}

  {#snippet courses()}
    <Panel padding="none">
      {#if adviser.sectionCourses.length === 0}
        <EmptyState
          title="No section courses."
          description="This adviser has no active assignment."
        />
      {:else}
        <table class="w-full border-collapse text-left text-sm">
          <thead class="bg-lcc-blue-soft/30">
            <tr class="border-b border-lcc-line">
              <th scope="col" class="px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Section course
              </th>
              <th scope="col" class="px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {#each adviser.sectionCourses as course (course)}
              <tr class="border-b border-lcc-line/70 last:border-0">
                <td class="px-5 py-4 font-medium">{course}</td>
                <td class="px-5 py-4">
                  <StatusDot label="Assigned" tone="active" />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </Panel>
  {/snippet}

  {#snippet workload()}
    <Panel>
      <h2 class="text-xl font-semibold tracking-[-0.01em]">Workload</h2>
      <div class="mt-4 grid gap-px overflow-hidden rounded-control border border-lcc-line bg-lcc-line sm:grid-cols-2">
        <div class="bg-lcc-paper p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
            Students
          </p>
          <p class="mt-2 text-2xl font-semibold tabular-nums">
            {formatCount(adviser.studentCount, "student")}
          </p>
        </div>
        <div class="bg-lcc-paper p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
            Active placements
          </p>
          <p class="mt-2 text-2xl font-semibold tabular-nums">
            {formatCount(adviser.activePlacements, "placement")}
          </p>
        </div>
      </div>
      <p class="mt-4 text-sm leading-6 text-lcc-stone">
        Counts include active section courses and placements.
      </p>
    </Panel>
  {/snippet}

  {#snippet audit()}
    <Panel>
      <EmptyState
        title="No audit entries."
        description="Adviser audit history is not connected yet."
      />
    </Panel>
  {/snippet}

  <PageHeader icon="users" accent="plum" title={adviser.fullName} description={adviser.email}>
    <StatusDot
      label={formatStatus(adviser.status)}
      tone={statusTone(adviser.status)}
    />
    <Button href="/admin/advisers" variant="secondary">Back to advisers</Button>
  </PageHeader>

  {#if message}
    <Notice tone="error">{message}</Notice>
  {/if}
  {#if saved}
    <Notice tone="success">The account is up to date.</Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Students", value: formatCount(adviser.studentCount, "student") },
      {
        label: "Active placements",
        value: formatCount(adviser.activePlacements, "placement"),
      },
      {
        label: "Section courses",
        value: formatCount(adviser.sectionCourses.length, "course"),
      },
      { label: "Status", value: formatStatus(adviser.status) },
    ]}
  />

  <Tabs
    label="Adviser record"
    name="adviser"
    tabs={[
      { id: "overview", label: "Overview", accent: "plum", icon: "user", panel: overview },
      { id: "courses", label: "Courses", accent: "green", icon: "book-open", panel: courses },
      { id: "workload", label: "Workload", accent: "amber", icon: "bar-chart", panel: workload },
      { id: "audit", label: "Audit", accent: "stone", icon: "history", panel: audit },
    ]}
  />
</div>
