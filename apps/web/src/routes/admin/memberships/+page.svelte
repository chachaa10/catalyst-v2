<script lang="ts">
  import { formatCount, formatDate, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"

  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"

  import MembershipDecideForm from "./membership-decide-form.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import { applyFilters } from "#lib/filter-form.ts"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()
</script>

<div class="space-y-8">
  <PageHeader
    icon="users"
    accent="blue"
    title="Memberships"
    description="Review company account requests and access."
  />

  {#if form?.success}
    <Notice tone="success">Saved. The membership shows the new decision.</Notice>
  {/if}

  <Panel padding="sm">
    <form novalidate method="get" onsubmit={applyFilters} class="flex flex-wrap items-end gap-3">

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
              <h2 class="text-lg font-semibold tracking-[-0.01em]">
                {membership.companyName}
              </h2>
              <p class="mt-1 font-mono text-xs text-muted-foreground">
                {membership.userId}
              </p>
            </div>
            <StatusDot
              label={formatStatus(membership.status)}
              tone={statusTone(membership.status)}
            />
          </div>

          <dl class="mt-4 space-y-2 text-sm">
            <div class="flex justify-between gap-4">
              <dt class="text-muted-foreground">Requested</dt>
              <dd>{formatDate(membership.requestedAt)}</dd>
            </div>

            <div class="flex justify-between gap-4">
              <dt class="text-muted-foreground">Decided</dt>
              <dd>{formatDate(membership.decidedAt)}</dd>
            </div>

            {#if membership.reason}
              <div class="pt-2">
                <dt class="text-muted-foreground">Reason</dt>
                <dd class="mt-1 leading-6">{membership.reason}</dd>
              </div>
            {/if}
          </dl>

          {#if membership.status !== "revoked"}
            <details class="mt-5 border-t border-border pt-4">
              <summary
                class="cursor-pointer text-sm font-semibold text-cobalt-deep"
              >
                Review membership
              </summary>
              <MembershipDecideForm
                initial={data.decideForms[membership.id]}
                memberStatus={membership.status}
              />
            </details>
          {/if}
        </Panel>
      {/each}
    </div>

    <p class="text-sm text-muted-foreground">
      {formatCount(data.memberships.length, "membership")}
    </p>
  {/if}
</div>
