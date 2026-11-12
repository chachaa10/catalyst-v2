<script lang="ts">
  import { formatCount, formatDate, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass, textareaClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
    import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const count = $derived(formatCount(data.memberships.length, "membership"))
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
    icon="users"
    accent="blue"
    title="Memberships"
    description="Review company account requests and access."
  />

  {#if actionSuccess}
    <Notice tone="success">The membership record is updated.</Notice>
  {/if}
  {#if actionMessage}
    <Notice tone="error">{actionMessage}</Notice>
  {/if}

  <Panel padding="sm">
    <form method="get" class="flex flex-wrap items-end gap-3">
      <label class="min-w-56 flex-1">
        <span class="text-sm font-semibold">Search</span>
        <input
          class={`${inputClass} mt-2`}
          name="search"
          value={data.search}
          placeholder="Company or account ID"
        />
      </label>
      <label class="w-full sm:w-56">
        <span class="text-sm font-semibold">Status</span>
        <select class={`${selectClass} mt-2`} name="status" value={data.status}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="active">Active</option>
          <option value="revoked">Revoked</option>
        </select>
      </label>
      <Button type="submit" variant="secondary" size="sm">Apply</Button>
      <Button href="/admin/memberships" variant="ghost" size="sm">Reset</Button>
    </form>
  </Panel>

  {#if data.memberships.length === 0}
    <EmptyState
      title="No memberships found"
      description={data.search || data.status
        ? "No membership matches these filters. Reset the filters to see all memberships."
        : "Memberships appear here after an employer requests company access."}
    />
  {:else}
    <div class="grid gap-6 md:grid-cols-2">
      {#each data.memberships as membership (membership.id)}
        <Panel class="flex flex-col">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="text-lg font-semibold tracking-[-0.01em]">{membership.companyName}</h2>
              <p class="mt-1 font-mono text-xs text-lcc-stone">{membership.userId}</p>
            </div>
            <StatusDot label={formatStatus(membership.status)} tone={statusTone(membership.status)} />
          </div>

          <dl class="mt-4 space-y-2 text-sm">
            <div class="flex justify-between gap-4">
              <dt class="text-lcc-stone">Requested</dt>
              <dd>{formatDate(membership.requestedAt)}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt class="text-lcc-stone">Decided</dt>
              <dd>{formatDate(membership.decidedAt)}</dd>
            </div>
            {#if membership.reason}
              <div class="pt-2">
                <dt class="text-lcc-stone">Reason</dt>
                <dd class="mt-1 leading-6">{membership.reason}</dd>
              </div>
            {/if}
          </dl>

          {#if membership.status !== "revoked"}
            <details class="mt-5 border-t border-lcc-line pt-4">
              <summary class="cursor-pointer text-sm font-semibold text-lcc-cobalt-deep">
                Review membership
              </summary>
              <form method="post" action="?/decide" class="mt-4 space-y-4">
                <input type="hidden" name="membershipId" value={membership.id} />
                <label class="block">
                  <span class="text-sm font-semibold">Decision</span>
                  <select class={selectClass} name="decision" required>
                    {#if membership.status === "pending"}
                      <option value="approve">Approve access</option>
                    {/if}
                    <option value="revoke">Revoke access</option>
                  </select>
                </label>
                <label class="block">
                  <span class="text-sm font-semibold">Reason</span>
                  <textarea
                    class={`${textareaClass} mt-2`}
                    name="reason"
                    rows="2"
                    maxlength="500"
                  ></textarea>
                  <span class="mt-1 block text-xs leading-5 text-lcc-stone">
                    A reason is needed to revoke access.
                  </span>
                </label>
                <Button type="submit" size="sm">Apply decision</Button>
              </form>
            </details>
          {/if}
        </Panel>
      {/each}
    </div>

    <p class="text-sm text-lcc-stone">{count}</p>
  {/if}
</div>
