<script lang="ts">
  import { enhance } from "$app/forms"

  import { formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, textareaClass } from "#lib/ui/controls.ts"

  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import Tabs from "#lib/ui/tabs.svelte"

  import Editor from "./editor.svelte"
  import { messageFor } from "./helpers.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()
  const adviser = $derived(data.adviser)
  const message = $derived(messageFor(form))
</script>

<div class="space-y-6">
  {#snippet overview()}
    <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">
          Section course assignments
        </h2>

        <p class="mt-1 text-sm leading-6 text-muted-foreground">
          Each assignment links the adviser to a section and a course.
        </p>

        {#if adviser.sectionCourses.length === 0}
          <div class="mt-4">
            <EmptyState
              title="No section courses."
              description="This adviser holds no assignment yet."
            />
          </div>
        {:else}
          <ul class="mt-4 divide-y divide-border border-t border-border">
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

        <dl class="mt-4 divide-y divide-border border-t border-border">
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-muted-foreground">Email</dt>

            <dd class="max-w-[60%] break-all text-right text-sm font-medium">
              {adviser.email}
            </dd>
          </div>

          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-muted-foreground">Role</dt>

            <dd class="text-right text-sm font-medium">Adviser</dd>
          </div>

          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-muted-foreground">Students</dt>

            <dd class="text-right text-sm font-medium tabular-nums">
              {adviser.studentCount}
            </dd>
          </div>
        </dl>
      </Panel>

      <div class="space-y-6">
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Edit record</h2>

          <Editor adviser={adviser} updateForm={data.updateForm} />
        </Panel>

        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Account access</h2>

          <p class="mt-2 text-sm leading-6 text-muted-foreground">
            {adviser.status === "active" ? "Deactivation blocks sign-in and ends active sessions." : "This account stays locked until reactivation."}
          </p>

          {#if adviser.status === "active"}
            <form novalidate
              method="post"
              action="?/deactivate"
              class="mt-4"
              use:enhance
              onsubmit={(event) => {
                if (!window.confirm("Deactivate this account and revoke access?")) {
                  event.preventDefault()
                }
              }}
            >
              <Button type="submit" variant="danger" size="sm">Deactivate account</Button>
            </form>
          {:else}
            <form novalidate method="post" action="?/reactivate" class="mt-4" use:enhance>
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
          description="This adviser holds no assignment yet."
        />
      {:else}
        <table class="w-full border-collapse text-left text-sm tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th scope="col" class="px-5 py-3">Section course</th>

              <th scope="col" class="px-5 py-3">Status</th>
            </tr>
          </thead>

          <tbody>
            {#each adviser.sectionCourses as course (course)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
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

      <div class="mt-4 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
        <div class="bg-card p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Students
          </p>

          <p class="mt-2 text-2xl font-semibold tabular-nums">
            {adviser.studentCount}
          </p>
        </div>

        <div class="bg-card p-5">
          <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Active placements
          </p>

          <p class="mt-2 text-2xl font-semibold tabular-nums">
            {adviser.activePlacements}
          </p>
        </div>
      </div>

      <p class="mt-4 text-sm leading-6 text-muted-foreground">
        Counts include active section courses and placements.
      </p>
    </Panel>
  {/snippet}

  {#snippet audit()}
    <Panel>
      <EmptyState
        title="No audit entries."
        description="Audit entries appear here after the first change."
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

  <SummaryBand
    items={[
      { label: "Students", value: String(adviser.studentCount) },

      { label: "Active placements", value: String(adviser.activePlacements) },

      { label: "Section courses", value: String(adviser.sectionCourses.length) },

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
