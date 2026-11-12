<script lang="ts">
  import Button from "#lib/ui/button.svelte";
  import { inputClass, selectClass } from "#lib/ui/controls.ts";
  import EmptyState from "#lib/ui/empty-state.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
  import StatusDot from "#lib/ui/status-dot.svelte";
  import { formatDate, formatStatus, statusTone } from "#lib/admin/format.ts";

  const { data } = $props();

  const cases = $derived(data.cases);
  const count = $derived(`${cases.length} ${cases.length === 1 ? "case" : "cases"}`);
  const filtered = $derived(Boolean(data.search) || Boolean(data.status));
</script>

<div class="space-y-8">
  <PageHeader
    icon="badge-check"
    accent="blue"
    title="Verification cases"
    description="Audit verification records for the registrar."
  />

  <Panel padding="sm">
    <form method="get" class="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-end">
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Search</span>
        <input
          class={inputClass}
          type="search"
          name="search"
          value={data.search}
          placeholder="Company, program, or term"
        />
      </label>
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Status</span>
        <select class={selectClass} name="status" value={data.status}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </label>
      <div class="flex items-end gap-3">
        <Button type="submit" variant="secondary" size="sm">Apply</Button>
        <Button href="/admin/verification" variant="ghost" size="sm">Reset</Button>
      </div>
    </form>
  </Panel>

  {#if cases.length === 0}
    <Panel>
      <EmptyState
        title={filtered ? "No cases match these filters." : "No verification cases."}
        description={filtered
          ? "Clear the filters to see every case."
          : "Submitted and approved cases appear here when the registrar records them."}
      >
        {#if filtered}
          <Button href="/admin/verification" variant="secondary">Clear filters</Button>
        {/if}
      </EmptyState>
    </Panel>
  {:else}
    <Panel padding="none">
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full min-w-[780px] text-left">
          <thead class="bg-lcc-blue-soft/30">
            <tr class="border-b border-lcc-line bg-lcc-chalk/70">
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Company</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Program</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Term</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Auditor account</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Decision date</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Status</th>
              <th class="px-5 py-3 text-right text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Action</th>
            </tr>
          </thead>
          <tbody>
            {#each cases as verificationCase (verificationCase.id)}
              <tr class="border-b border-lcc-line/70 last:border-0">
                <td class="px-5 py-4 text-sm font-semibold">{verificationCase.companyName}</td>
                <td class="px-5 py-4 text-sm">{verificationCase.programCode.toUpperCase()}</td>
                <td class="px-5 py-4 text-sm">{verificationCase.termCode}</td>
                <td class="px-5 py-4 font-mono text-xs text-lcc-stone">
                  {verificationCase.auditorId ?? "Not assigned"}
                </td>
                <td class="px-5 py-4 text-sm text-lcc-stone">
                  {formatDate(verificationCase.decisionDate)}
                </td>
                <td class="px-5 py-4">
                  <StatusDot
                    label={formatStatus(verificationCase.status)}
                    tone={statusTone(verificationCase.status)}
                  />
                </td>
                <td class="px-5 py-4 text-right">
                  <a
                    class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4 hover:text-lcc-cobalt"
                    href="/admin/verification/{verificationCase.id}"
                    aria-label="View {verificationCase.companyName} case"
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
        {#each cases as verificationCase (verificationCase.id)}
          <li class="space-y-3 p-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-sm font-semibold">{verificationCase.companyName}</p>
                <p class="mt-1 text-xs text-lcc-stone">{verificationCase.programCode.toUpperCase()} / {verificationCase.termCode}</p>
              </div>
              <StatusDot
                label={formatStatus(verificationCase.status)}
                tone={statusTone(verificationCase.status)}
              />
            </div>
            <p class="text-xs text-lcc-stone">
              Auditor account: {verificationCase.auditorId ?? "Not assigned"}
            </p>
            <div class="flex items-center justify-between gap-3">
              <span class="text-xs text-lcc-stone">Decision: {formatDate(verificationCase.decisionDate)}</span>
              <a
                class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4"
                href="/admin/verification/{verificationCase.id}"
              >
                View
              </a>
            </div>
          </li>
        {/each}
      </ul>
    </Panel>

    <p class="text-sm text-lcc-stone">{count}</p>
  {/if}
</div>
