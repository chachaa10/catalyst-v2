<script lang="ts">
  import { formatDate, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { selectClass, textareaClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  let decision = $state("approve")

  const moa = $derived(data.moa)

  const actionMessage = $derived(
    form && "message" in form && typeof form.message === "string"
      ? form.message
      : null
  )
  const actionSuccess = $derived(
    Boolean(form && "success" in form && form.success)
  )
</script>

<div class="space-y-8">
  <PageHeader
    icon="file-text"
    accent="blue"
    title={moa.companyName}
    description="Memorandum of agreement"
  >
    <Button href="/admin/moas" variant="secondary">Back to MOAs</Button>
  </PageHeader>

  <SummaryBand
    items={[
      { label: "Status", tone: statusTone(moa.status), value: formatStatus(moa.status) },
      { label: "Start", value: formatDate(moa.startsAt) },
      { label: "End", value: formatDate(moa.endsAt) },
    ]}
  />

  {#if actionSuccess}
    <Notice tone="success">The MOA record is updated.</Notice>
  {/if}
  {#if actionMessage}
    <Notice tone="error">{actionMessage}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      <Panel>
        <h2 class="text-xl font-semibold tracking-[-0.01em]">Agreement</h2>
        <dl class="mt-4 divide-y divide-lcc-line">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Company</dt>
            <dd class="text-right font-medium">{moa.companyName}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Start</dt>
            <dd class="text-right font-medium">{formatDate(moa.startsAt)}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">End</dt>
            <dd class="text-right font-medium">{formatDate(moa.endsAt)}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Uploaded by</dt>
            <dd class="text-right font-mono text-xs">{moa.uploadedBy}</dd>
          </div>
        </dl>
      </Panel>

      {#if moa.rejectionReason}
        <Panel>
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Rejection reason</h2>
          <p class="mt-3 text-sm leading-6">{moa.rejectionReason}</p>
        </Panel>
      {/if}
    </div>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Decision</h2>
        {#if moa.status === "pending"}
          <form method="post" action="?/decide" class="mt-4 space-y-4">
            <label class="block">
              <span class="text-sm font-semibold">Decision</span>
              <select class={selectClass} name="decision" required bind:value={decision}>
                <option value="approve">Approve MOA</option>
                <option value="reject">Reject MOA</option>
              </select>
            </label>
            <label class="block">
              <span class="text-sm font-semibold">Reason</span>
              <textarea
                class={`${textareaClass} mt-2`}
                name="reason"
                rows="3"
                maxlength="500"
                required={decision === "reject"}
              ></textarea>
              <span class="mt-2 block text-xs leading-5 text-lcc-stone">
                A reason is needed to reject a MOA.
              </span>
            </label>
            <Button type="submit" size="sm">
              {decision === "reject" ? "Reject MOA" : "Approve MOA"}
            </Button>
          </form>
        {:else}
          <p class="mt-3 text-sm leading-6 text-lcc-stone">
            No decision is available for an MOA with this status.
          </p>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>
        <a
          class="mt-4 block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
          href={`/admin/companies/${moa.companyId}`}
        >
          Open company
        </a>
      </Panel>
    </aside>
  </div>
</div>
