<script lang="ts">
  import { invalidateAll } from "$app/navigation"

  import { formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Field from "#lib/ui/field.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import RecordChain from "#lib/ui/record-chain.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import Tabs from "#lib/ui/tabs.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const student = $derived(data.student)
  const programs = $derived(data.options.programs)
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

  const placementState = $derived.by(() => {
    if (student.placementStatus === "completed") {
      return "done"
    }
    if (student.placementStatus === "active") {
      return "current"
    }
    return "pending"
  })

  const placementDescription = (status: string) => {
    if (status === "active") {
      return "Placement is active."
    }
    if (status === "completed") {
      return "Placement is complete."
    }
    if (status === "ended") {
      return "Placement ended."
    }
    return "No company assigned yet."
  }

  const steps = $derived.by(() => {
    const list: {
      description: string
      label: string
      state: "done" | "current" | "pending"
    }[] = [
    {
      description: "Identity record is present.",
      label: "Student record",
      state: "done",
    },
    {
      description: placementDescription(student.placementStatus),
      label: "Placement",
      state: placementState,
    },
    {
      description: "Weekly report tracking is not connected yet.",
      label: "Weekly reports",
      state: "pending",
    },
    {
      description:
        student.placementStatus === "completed"
          ? "Placement requirements are complete."
          : "Completion stays open until the placement finishes.",
      label: "Completion",
      state: student.placementStatus === "completed" ? "done" : "pending",
    },
    ]
    return list
  })

  const accountRows = $derived([
    { label: "Student ID", value: student.studentId },
    { label: "Email", value: student.email || "No email" },
    { label: "Year level", value: student.yearLevel },
    { label: "Term", value: student.term },
  ])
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
          <RecordChain {steps} />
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
            {#each accountRows as row (row.label)}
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
          <form method="post" action="?/update" class="mt-4 space-y-3">
            <div class="grid gap-3 sm:grid-cols-2">
              <Field for="edit-first" label="First name">
                <input id="edit-first" name="firstName" class={inputClass} value={student.firstName} required />
              </Field>
              <Field for="edit-middle" label="Middle name" optional>
                <input id="edit-middle" name="middleName" class={inputClass} value={student.middleName} />
              </Field>
              <Field for="edit-last" label="Last name">
                <input id="edit-last" name="lastName" class={inputClass} value={student.surname} required />
              </Field>
              <Field for="edit-extension" label="Extension" optional>
                <input id="edit-extension" name="extensionName" class={inputClass} value={student.extensionName} />
              </Field>
            </div>
            <Field for="edit-email" label="Email">
              <input id="edit-email" name="email" type="email" class={inputClass} value={student.email} required />
            </Field>
            <div class="grid gap-3 sm:grid-cols-2">
              <Field for="edit-program" label="Program">
                <select id="edit-program" name="program" class={selectClass} required>
                  {#each programs as program (program.code)}
                    <option value={program.code} selected={program.code.toUpperCase() === student.program}>
                      {program.code.toUpperCase()}
                    </option>
                  {/each}
                </select>
              </Field>
              <Field for="edit-year" label="Year level" helper="Only 3rd and 4th year can start OJT.">
                <select id="edit-year" name="yearLevel" class={selectClass} required>
                  {#each [3, 4] as year (year)}
                    <option value={year} selected={student.yearLevel.startsWith(String(year))}>{year}</option>
                  {/each}
                </select>
              </Field>
            </div>
            <Button type="submit" size="sm">Save record</Button>
          </form>
        </Panel>

        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Account access</h2>
          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            {student.accountStatus === "active"
              ? "Deactivation blocks sign-in and ends active sessions."
              : "This account cannot sign in until it is reactivated."}
          </p>
          {#if student.accountStatus === "active"}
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
  {/snippet}

  {#snippet placement()}
    {#if student.placementStatus === "none"}
      <Panel>
        <EmptyState
          title="No placement yet."
          description="This student is not assigned to a company."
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
        description="Document uploads are not connected yet."
      />
    </Panel>
  {/snippet}

  {#snippet audit()}
    <Panel>
      <EmptyState
        title="No audit entries."
        description="Student audit history is not connected yet."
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

  {#if message}
    <Notice tone="error">{message}</Notice>
  {/if}
  {#if saved}
    <Notice tone="success">The account is up to date.</Notice>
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
