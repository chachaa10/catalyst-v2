<script lang="ts">
  import { formatCount, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Icon from "#lib/ui/icon.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import { applyFilters } from "#lib/filter-form.ts"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const count = $derived(formatCount(data.companies.length, "company", "companies"))
</script>

<div class="space-y-8">
  <PageHeader
    icon="building"
    accent="blue"
    title="Companies"
    description="Review partner companies and their accounts."
  >
    <Button href="/admin/approvals" variant="secondary">
      <Icon name="check-square" class="size-4" />
      Review approvals
    </Button>
  </PageHeader>

  <Panel padding="sm">
    <form novalidate method="get" onsubmit={applyFilters} class="flex flex-wrap items-end gap-3">
      <label class="min-w-56 flex-1">
        <span class="text-sm font-semibold">Search</span>
        <input
          class={`${inputClass} mt-2`}
          name="search"
          value={data.search}
          placeholder="Company or industry"
        />
      </label>
      <label class="w-full sm:w-56">
        <span class="text-sm font-semibold">Status</span>
        <select class={`${selectClass} mt-2`} name="status" value={data.status}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
      </label>
      <Button type="submit" variant="secondary" size="sm">Apply</Button>
      <Button href="/admin/companies" variant="ghost" size="sm">Reset</Button>
    </form>
  </Panel>

  {#if data.companies.length === 0}
    <EmptyState
      title="No companies found"
      description={data.search || data.status
        ? "No company matches these filters. Reset the filters to see all companies."
        : "Companies appear here after an employer creates an account."}
    />
  {:else}
    <Panel padding="none">
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full border-collapse text-left tabular-nums">
          <thead class="bg-lcc-chalk">
            <tr class="border-b border-lcc-line text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-ink/70">
              <th class="px-5 py-3">Company</th>
              <th class="px-5 py-3">Accreditation</th>
              <th class="px-5 py-3">Members</th>
              <th class="px-5 py-3">Placements</th>
              <th class="px-5 py-3">MOA</th>
              <th class="px-5 py-3">Status</th>
              <th class="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {#each data.companies as company (company.id)}
              <tr class="border-b border-lcc-line/60 last:border-0 transition-colors hover:bg-lcc-chalk/50">
                <td class="px-5 py-4">
                  <p class="text-sm font-semibold">{company.name}</p>
                  <p class="mt-0.5 text-xs text-lcc-stone">{company.industry}</p>
                </td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{company.accreditation ?? "Not set"}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{company.members}</td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{company.activePlacements}</td>
                <td class="px-5 py-4 text-sm">
                  {company.moaStatus ? formatStatus(company.moaStatus) : "No MOA"}
                </td>
                <td class="px-5 py-4">
                  <StatusDot label={formatStatus(company.status)} tone={statusTone(company.status)} />
                </td>
                <td class="px-5 py-4 text-right">
                  <a
                    class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
                    href={`/admin/companies/${company.id}`}
                  >
                    View
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <ul class="divide-y divide-lcc-line md:hidden">
        {#each data.companies as company (company.id)}
          <li class="p-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="font-semibold">{company.name}</p>
                <p class="mt-1 text-sm text-lcc-stone">{company.industry}</p>
              </div>
              <a
                class="text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
                href={`/admin/companies/${company.id}`}
              >
                View
              </a>
            </div>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
              <StatusDot label={formatStatus(company.status)} tone={statusTone(company.status)} />
              <p class="text-xs text-lcc-stone">
                {formatCount(company.members, "member")} · {formatCount(company.activePlacements, "placement")}
              </p>
            </div>
          </li>
        {/each}
      </ul>

      <p class="border-t border-lcc-line px-5 py-4 text-sm text-lcc-stone">{count}</p>
    </Panel>
  {/if}
</div>
