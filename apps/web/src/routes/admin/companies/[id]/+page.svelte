<script lang="ts">
  import { formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { selectClass, textareaClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const company = $derived(data.company)

  const actionMessage = $derived(
    form && "message" in form && typeof form.message === "string"
      ? form.message
      : null
  )
  const actionSuccess = $derived(
    Boolean(form && "success" in form && form.success)
  )

  let decision = $state("")

  const decisions = $derived.by(() => {
    if (company.status === "pending") {
      return [
        { label: "Approve company", value: "approve" },
        { label: "Reject company", value: "reject" },
      ]
    }
    if (company.status === "approved") {
      return [{ label: "Suspend company", value: "suspend" }]
    }
    if (company.status === "suspended") {
      return [{ label: "Reinstate company", value: "reinstate" }]
    }
    return []
  })

  const selectedDecision = $derived(decision || decisions[0]?.value || "")
  const reasonRequired = $derived(
    selectedDecision === "reject" ||
      selectedDecision === "suspend" ||
      selectedDecision === "reinstate"
  )
  const decisionLabel = $derived(
    decisions.find((entry) => entry.value === selectedDecision)?.label ??
      "Apply decision"
  )
</script>

<div class="space-y-8">
  <PageHeader
    icon="building"
    accent="blue"
    title={company.name}
    description={company.industry}
  >
    <Button href="/admin/companies" variant="secondary">Back to companies</Button>
  </PageHeader>

  <SummaryBand
    items={[
      { label: "Status", tone: statusTone(company.status), value: formatStatus(company.status) },
      { label: "Members", value: String(company.members) },
      { label: "Active placements", value: String(company.activePlacements) },
      { label: "Postings", value: String(company.postings) },
    ]}
  />

  {#if actionSuccess}
    <Notice tone="success">The company record is updated.</Notice>
  {/if}
  {#if actionMessage}
    <Notice tone="error">{actionMessage}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Company record</h2>
        {#if company.description}
          <p class="mt-3 max-w-[70ch] text-sm leading-6 text-lcc-stone">{company.description}</p>
        {/if}
        <dl class="mt-4 divide-y divide-lcc-line">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Accreditation</dt>
            <dd class="text-right font-medium">{company.accreditation ?? "Not set"}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">MOA</dt>
            <dd class="text-right font-medium">
              {company.moaStatus ? formatStatus(company.moaStatus) : "No MOA"}
            </dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Contact</dt>
            <dd class="text-right font-medium">{company.contactName}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Email</dt>
            <dd class="text-right">
              <a
                class="font-medium text-lcc-cobalt-deep underline-offset-4 hover:underline"
                href={`mailto:${company.contactEmail}`}
              >
                {company.contactEmail}
              </a>
            </dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Address</dt>
            <dd class="max-w-[40ch] text-right font-medium">{company.address}</dd>
          </div>
          {#if company.website}
            <div class="flex justify-between gap-4 py-3 text-sm">
              <dt class="text-lcc-stone">Website</dt>
              <dd class="text-right">
                <a
                  class="font-medium break-all text-lcc-cobalt-deep underline-offset-4 hover:underline"
                  href={company.website}
                  rel="noreferrer"
                  target="_blank"
                >
                  {company.website}
                </a>
              </dd>
            </div>
          {/if}
        </dl>
      </Panel>

      {#if company.rejectionReason || company.suspensionReason}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Decision notes</h2>
          <dl class="mt-4 space-y-4">
            {#if company.rejectionReason}
              <div>
                <dt class="text-xs font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                  Rejection reason
                </dt>
                <dd class="mt-1 text-sm leading-6">{company.rejectionReason}</dd>
              </div>
            {/if}
            {#if company.suspensionReason}
              <div>
                <dt class="text-xs font-semibold uppercase tracking-[0.08em] text-lcc-stone">
                  Suspension reason
                </dt>
                <dd class="mt-1 text-sm leading-6">{company.suspensionReason}</dd>
              </div>
            {/if}
          </dl>
        </Panel>
      {/if}
    </div>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Decision</h2>
        {#if decisions.length === 0}
          <p class="mt-3 text-sm leading-6 text-lcc-stone">
            No decision is available for a company with this status.
          </p>
        {:else}
          <form method="post" action="?/decide" class="mt-4 space-y-4">
            <label class="block">
              <span class="mb-1.5 block text-sm font-semibold">Action</span>
              <select class={selectClass} name="decision" required bind:value={decision}>
                {#each decisions as option (option.value)}
                  <option value={option.value}>{option.label}</option>
                {/each}
              </select>
            </label>
            <label class="block">
              <span class="text-sm font-semibold">Reason</span>
              <textarea
                class={`${textareaClass} mt-2`}
                name="reason"
                rows="3"
                maxlength="500"
                required={reasonRequired}
              ></textarea>
              <span class="mt-2 block text-xs leading-5 text-lcc-stone">
                A reason is needed to reject, suspend, or reinstate a company.
              </span>
            </label>
            <Button type="submit" size="sm">{decisionLabel}</Button>
          </form>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>
        <div class="mt-4 space-y-3">
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/memberships?search=${encodeURIComponent(company.name)}`}
          >
            Open memberships
          </a>
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/moas?search=${encodeURIComponent(company.name)}`}
          >
            Open MOAs
          </a>
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/placements?search=${encodeURIComponent(company.name)}`}
          >
            Open placements
          </a>
        </div>
      </Panel>
    </aside>
  </div>
</div>
