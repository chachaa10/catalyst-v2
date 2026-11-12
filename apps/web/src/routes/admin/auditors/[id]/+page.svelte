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

  const auditor = $derived(data.auditor)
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
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Case load</h2>
        <div class="mt-4 grid gap-px overflow-hidden rounded-control border border-lcc-line bg-lcc-line sm:grid-cols-2">
          <div class="bg-lcc-paper p-5">
            <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
              Open cases
            </p>
            <p class="mt-2 text-2xl font-semibold tabular-nums">
              {formatCount(auditor.openCases, "case")}
            </p>
          </div>
          <div class="bg-lcc-paper p-5">
            <p class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
              Decided cases
            </p>
            <p class="mt-2 text-2xl font-semibold tabular-nums">
              {formatCount(auditor.decidedCases, "case")}
            </p>
          </div>
        </div>
        <p class="mt-4 text-sm leading-6 text-lcc-stone">
          Counts come from verification cases assigned to this auditor.
        </p>
      </Panel>

      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Account</h2>
        <div class="mt-4 flex items-center gap-2">
          <StatusDot
            label={formatStatus(auditor.status)}
            tone={statusTone(auditor.status)}
          />
        </div>
        <dl class="mt-4 divide-y divide-lcc-line border-t border-lcc-line">
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Email</dt>
            <dd class="max-w-[60%] break-all text-right text-sm font-medium">
              {auditor.email}
            </dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-sm text-lcc-stone">Role</dt>
            <dd class="text-right text-sm font-medium">Auditor</dd>
          </div>
        </dl>
      </Panel>

      <div class="space-y-6">
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Edit record</h2>
          <form method="post" action="?/update" class="mt-4 space-y-3">
            <Field for="edit-name" label="Full name">
              <input id="edit-name" name="firstName" class={inputClass} value={auditor.fullName} required />
            </Field>
            <Field for="edit-email" label="Email">
              <input id="edit-email" name="email" type="email" class={inputClass} value={auditor.email} required />
            </Field>
            <Button type="submit" size="sm">Save record</Button>
          </form>
        </Panel>

        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Account access</h2>
          <p class="mt-2 text-sm leading-6 text-lcc-stone">
            {auditor.status === "active"
              ? "Deactivation blocks sign-in and ends active sessions."
              : "This account cannot sign in until it is reactivated."}
          </p>
          {#if auditor.status === "active"}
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

  {#snippet cases()}
    <Panel>
      <EmptyState
        title="No cases shown."
        description="Case assignment is managed in verification cases."
      />
    </Panel>
  {/snippet}

  {#snippet audit()}
    <Panel>
      <EmptyState
        title="No audit entries."
        description="Auditor audit history is not connected yet."
      />
    </Panel>
  {/snippet}

  <PageHeader icon="shield" accent="plum" title={auditor.fullName} description={auditor.email}>
    <StatusDot
      label={formatStatus(auditor.status)}
      tone={statusTone(auditor.status)}
    />
    <Button href="/admin/auditors" variant="secondary">Back to auditors</Button>
  </PageHeader>

  {#if message}
    <Notice tone="error">{message}</Notice>
  {/if}
  {#if saved}
    <Notice tone="success">The account is up to date.</Notice>
  {/if}

  <SummaryBand
    items={[
      { label: "Open cases", value: formatCount(auditor.openCases, "case") },
      { label: "Decided cases", value: formatCount(auditor.decidedCases, "case") },
      { label: "Status", value: formatStatus(auditor.status) },
    ]}
  />

  <Tabs
    label="Auditor record"
    name="auditor"
    tabs={[
      { id: "overview", label: "Overview", accent: "plum", icon: "shield", panel: overview },
      { id: "cases", label: "Cases", accent: "amber", icon: "folder", panel: cases },
      { id: "audit", label: "Audit", accent: "stone", icon: "history", panel: audit },
    ]}
  />
</div>
