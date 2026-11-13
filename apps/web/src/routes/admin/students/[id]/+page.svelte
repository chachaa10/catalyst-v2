<script lang="ts">
  import { enhance } from "$app/forms"
  import { formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"

  import { selectClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"

  import Panel from "#lib/ui/panel.svelte"
  import RecordChain from "#lib/ui/record-chain.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"

  import Tabs from "#lib/ui/tabs.svelte"
  import type { PageProps } from "./$types"
  import { assignmentFor, studentView } from "./helpers.js"
  import Editor from "./editor.svelte"

  let { data, form }: PageProps = $props()
  const student = $derived(data.student)
  const view = $derived(studentView(data.student, form))
  const assignment = $derived(assignmentFor(form))
</script>

<div class="space-y-6">
  {#snippet overview()}
    <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Record chain</h2>

        <p class="mt-1 text-sm leading-6 text-lcc-stone">
          The student record moves from identity to completion.
        </p>

        <div class="mt-6">
          <RecordChain steps={view.steps} />
        </div>
      </Panel>

      <div class="space-y-6">
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Account</h2>

          <div class="mt-4 flex items-center gap-2">
            <StatusDot
              label={formatStatus(student.accountStatus)}
              tone={statusTone(student.accountStatus)}
            />

            <span class="text-sm text-lcc-stone">Student account</span>
          </div>

          <dl class="mt-4 divide-y divide-lcc-line border-t border-lcc-line">
            {#each view.accountRows as row (row.label)}
              <div class="flex items-start justify-between gap-4 py-3">
                <dt class="text-sm text-lcc-stone">{row.label}</dt>

                <dd class="max-w-[60%] text-right text-sm font-medium text-lcc-ink">
                  {row.value}
                </dd>
              </div>
            {/each}
          </dl>
        </Panel>

        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Edit record</h2>

          <Editor
            programs={data.options.programs}
            updateForm={data.updateForm}
          />
        </Panel>

        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Account access</h2>

          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            {student.accountStatus === "active" ? "Deactivation blocks sign-in and ends active sessions." : "This account cannot sign in until it is reactivated."}
          </p>

          {#if student.accountStatus === "active"}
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

        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">
            Related records
          </h2>

          <ul class="mt-3 divide-y divide-lcc-line">
            <li>
              <a
                href="/admin/placements"
                class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-lcc-ink hover:text-lcc-cobalt-deep"
              >
                Placements
                <span class="text-lcc-stone">Open list</span>
              </a>
            </li>

            <li>
              <a
                href="/admin/verification"
                class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-lcc-ink hover:text-lcc-cobalt-deep"
              >
                Verification cases
                <span class="text-lcc-stone">Open list</span>
              </a>
            </li>
          </ul>
        </Panel>
      </div>
    </div>
  {/snippet}

  {#snippet enrollment()}
    <div class="space-y-6">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Enrollment</h2>

        <dl class="mt-4 grid gap-x-8 gap-y-4 border-t border-lcc-line pt-4 sm:grid-cols-2">
          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
              Program
            </dt>

            <dd class="mt-1 text-sm font-medium">{student.program}</dd>
          </div>

          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
              Section
            </dt>

            <dd class="mt-1 text-sm font-medium">{student.section}</dd>
          </div>

          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
              Section course
            </dt>

            <dd class="mt-1 text-sm font-medium">{student.sectionCourse}</dd>
          </div>

          <div>
            <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
              Year level
            </dt>

            <dd class="mt-1 text-sm font-medium">{student.yearLevel}</dd>
          </div>

          <div class="sm:col-span-2">
            <dt class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
              Term
            </dt>

            <dd class="mt-1 text-sm font-medium">{student.term}</dd>
          </div>
        </dl>
      </Panel>

      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Section assignment</h2>

        <p class="mt-1 text-sm leading-6 text-lcc-stone">
          Assign one section course in the active term. A new assignment withdraws the previous enrollment.
        </p>

        {#if assignment.saved}
          <div class="mt-4">
            <Notice tone="success">The section assignment is saved.</Notice>
          </div>
        {/if}

        {#if assignment.message}
          <div class="mt-4">
            <Notice tone="error">{assignment.message}</Notice>
          </div>
        {/if}

        {#if student.placementStatus === "active"}
          <p class="mt-4 text-sm leading-6 text-lcc-stone">
            End the active placement before you change the section.
          </p>
        {:else if data.sectionOptions.length === 0}
          <p class="mt-4 text-sm leading-6 text-lcc-stone">
            No section course for {student.yearLevel} is open in the active term for {student.program}.
          </p>
        {:else}
          <form
            method="post"
            action="?/assignSection"
            class="mt-4 space-y-4"
            use:enhance
          >
            <label class="block">
              <span class="text-sm font-medium text-lcc-ink">Section course</span>

              <select
                class="{selectClass} mt-1"
                name="sectionCourseId"
                value={student.sectionCourseId}
                required
              >
                <option value="">Select a section course</option>
                {#each data.sectionOptions as option (option.id)}
                  <option value={option.id}>
                    {option.label} ({option.adviserName})
                  </option>
                {/each}
              </select>
            </label>

            <Button type="submit" size="sm">Save section</Button>
          </form>
        {/if}
      </Panel>
    </div>
  {/snippet}

  {#snippet placement()}
    {#if student.placementStatus === "none"}
      <Panel>
        <EmptyState
          title="No placement yet."
          description="This student awaits company placement."
        >
          <Button href="/admin/placements" variant="secondary">
            Open placements
          </Button>
        </EmptyState>
      </Panel>
    {:else}
      <Panel>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-xl font-semibold tracking-[-0.01em]">Placement</h2>

            <p class="mt-1 text-sm text-lcc-stone">
              Placement records live in the placements workspace.
            </p>
          </div>

          <StatusDot
            label={formatStatus(student.placementStatus)}
            tone={statusTone(student.placementStatus)}
          />
        </div>

        <p class="mt-4 text-sm leading-6 text-lcc-stone">
          Open the placements list to review hours, evaluations, and completion.
        </p>

        <div class="mt-4">
          <Button href="/admin/placements" variant="secondary">
            Open placements
          </Button>
        </div>
      </Panel>
    {/if}
  {/snippet}

  {#snippet documents()}
    <Panel>
      <EmptyState
        title="No documents."
        description="Documents appear here after upload."
      />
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

  <PageHeader
    icon="user"
    accent="plum"
    title={student.fullName}
    description={`${student.studentId} / ${student.program}`}
  >
    <StatusDot
      label={formatStatus(student.accountStatus)}
      tone={statusTone(student.accountStatus)}
    />

    <Button href="/admin/students" variant="secondary">Back to students</Button>
  </PageHeader>

  {#if view.message}
    <Notice tone="error">{view.message}</Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Program", value: student.program },

      { label: "Section", value: student.section },

      { label: "Section course", value: student.sectionCourse },

      { label: "Year level", value: student.yearLevel },
    ]}
  />

  <Tabs
    label="Student record"
    name="student"
    tabs={[
      { id: "overview", label: "Overview", accent: "blue", icon: "layout-dashboard", panel: overview },

      { id: "enrollment", label: "Enrollment", accent: "green", icon: "book-open", panel: enrollment },

      { id: "placement", label: "Placement", accent: "amber", icon: "building", panel: placement },

      { id: "documents", label: "Documents", accent: "plum", icon: "folder", panel: documents },

      { id: "audit", label: "Audit", accent: "stone", icon: "history", panel: audit },
    ]}
  />
</div>
