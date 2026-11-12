<script lang="ts">
  import Button from "#lib/ui/button.svelte";
  import { inputClass, selectClass } from "#lib/ui/controls.ts";
  import EmptyState from "#lib/ui/empty-state.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
  import StatusDot from "#lib/ui/status-dot.svelte";
  import { formatCount, formatDateTime, formatStatus, statusTone } from "#lib/admin/format.ts";

  const { data } = $props();

  const targetLabels: Record<string, string> = {
    section: "Section",
    "section-course": "Section course",
    term: "Term",
  };

  const loaded = $derived(data.targetId !== "" && data.targetType !== "");
</script>

<div class="space-y-8">
  <PageHeader
    icon="history"
    accent="amber"
    title="Audit log"
    description="Review recorded changes for an academic record."
  />

  <Panel padding="sm">
    <form method="get" class="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto]">
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Target type</span>
        <select class={selectClass} name="target" value={data.targetType}>
          <option value="">Choose a target</option>
          {#each data.targets as target (target)}
            <option value={target}>{targetLabels[target] ?? formatStatus(target)}</option>
          {/each}
        </select>
        <span class="mt-1.5 block text-xs text-lcc-stone">Term, section, or section course.</span>
      </label>
      <label class="block">
        <span class="mb-1.5 block text-sm font-semibold">Target ID</span>
        <input
          class={inputClass}
          type="text"
          name="id"
          value={data.targetId}
          placeholder="Paste the record ID"
        />
        <span class="mt-1.5 block text-xs text-lcc-stone">The ID is on the record page.</span>
      </label>
      <div class="flex gap-3 md:pt-[26px]">
        <Button type="submit">Load audit</Button>
        <Button href="/admin/audit" variant="secondary">Reset</Button>
      </div>
    </form>
  </Panel>

  {#if !loaded}
    <Panel>
      <EmptyState
        title="Choose a record to inspect."
        description="Select a target type and enter its record ID. The log loads events for that record only."
      />
    </Panel>
  {:else if data.rows.length === 0}
    <Panel>
      <EmptyState
        title="No audit events for this record."
        description="Changes appear here after an admin changes the record."
      />
    </Panel>
  {:else}
    <Panel padding="none">
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full min-w-[780px] text-left">
          <thead class="bg-lcc-blue-soft/30">
            <tr class="border-b border-lcc-line bg-lcc-chalk/70">
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">When</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Action</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Outcome</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Actor</th>
              <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Reason</th>
            </tr>
          </thead>
          <tbody>
            {#each data.rows as row (row.id)}
              <tr class="border-b border-lcc-line/70 last:border-0">
                <td class="px-5 py-4 text-sm text-lcc-stone">{formatDateTime(row.createdAt)}</td>
                <td class="px-5 py-4 text-sm font-semibold">{formatStatus(row.action)}</td>
                <td class="px-5 py-4">
                  <StatusDot label={formatStatus(row.outcome)} tone={statusTone(row.outcome)} />
                </td>
                <td class="px-5 py-4 text-xs">
                  <span class="font-semibold">{row.actorRole ?? "Unknown role"}</span>
                  <span class="mt-1 block font-mono text-lcc-stone">{row.actorId ?? "No actor"}</span>
                </td>
                <td class="px-5 py-4 text-sm text-lcc-stone">{row.reason ?? "None"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <ul class="divide-y divide-lcc-line md:hidden">
        {#each data.rows as row (row.id)}
          <li class="space-y-2 p-4">
            <div class="flex items-start justify-between gap-3">
              <p class="text-sm font-semibold">{formatStatus(row.action)}</p>
              <StatusDot label={formatStatus(row.outcome)} tone={statusTone(row.outcome)} />
            </div>
            <p class="text-xs text-lcc-stone">{formatDateTime(row.createdAt)}</p>
            <p class="font-mono text-xs text-lcc-stone">{row.actorRole ?? "Unknown role"} / {row.actorId ?? "No actor"}</p>
            <p class="text-sm text-lcc-stone">Reason: {row.reason ?? "None"}</p>
          </li>
        {/each}
      </ul>
    </Panel>

    <p class="text-sm text-lcc-stone">
      {formatCount(data.rows.length, "event")} for {targetLabels[data.targetType] ?? data.targetType} {data.targetId}.
    </p>
  {/if}
</div>
