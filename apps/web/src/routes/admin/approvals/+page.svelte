<script lang="ts">
  import Button from "#lib/ui/button.svelte";
  import EmptyState from "#lib/ui/empty-state.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
  import StatusDot from "#lib/ui/status-dot.svelte";
  import Tabs from "#lib/ui/tabs.svelte";
  import { formatDate } from "#lib/admin/format.ts";

  const { data } = $props();

  const countLabel = (count: number, singular: string, plural: string) =>
    `${count} ${count === 1 ? singular : plural}`;
</script>

{#snippet companyPanel()}
  {#if data.companies.length === 0}
    <Panel>
      <EmptyState
        title="No company accounts are waiting."
        description="New employer registrations appear here for review."
      />
    </Panel>
  {:else}
    <Panel padding="none">
      <table class="hidden w-full min-w-[680px] text-left md:table">
        <thead class="bg-lcc-blue-soft/30">
          <tr class="border-b border-lcc-line bg-lcc-chalk/70">
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Company</th>
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Industry</th>
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Members</th>
            <th class="px-5 py-3 text-right text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Action</th>
          </tr>
        </thead>
        <tbody>
          {#each data.companies as company (company.id)}
            <tr class="border-b border-lcc-line/70 last:border-0">
              <td class="px-5 py-4 text-sm font-semibold">{company.name}</td>
              <td class="px-5 py-4 text-sm text-lcc-stone">{company.industry}</td>
              <td class="px-5 py-4 text-sm">{company.members}</td>
              <td class="px-5 py-4 text-right">
                <a
                  class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4"
                  href="/admin/companies/{company.id}"
                  aria-label="Review {company.name}"
                >
                  Review
                </a>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <ul class="divide-y divide-lcc-line md:hidden">
        {#each data.companies as company (company.id)}
          <li class="space-y-2 p-4">
            <p class="text-sm font-semibold">{company.name}</p>
            <p class="text-xs text-lcc-stone">{company.industry} / {countLabel(company.members, "member", "members")}</p>
            <a class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4" href="/admin/companies/{company.id}">Review</a>
          </li>
        {/each}
      </ul>
    </Panel>
  {/if}
{/snippet}

{#snippet membershipPanel()}
  {#if data.memberships.length === 0}
    <Panel>
      <EmptyState
        title="No memberships are waiting."
        description="Employer membership requests appear here for review."
      />
    </Panel>
  {:else}
    <Panel padding="none">
      <table class="hidden w-full min-w-[680px] text-left md:table">
        <thead class="bg-lcc-blue-soft/30">
          <tr class="border-b border-lcc-line bg-lcc-chalk/70">
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Company</th>
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Member account</th>
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Requested</th>
            <th class="px-5 py-3 text-right text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Action</th>
          </tr>
        </thead>
        <tbody>
          {#each data.memberships as membership (membership.id)}
            <tr class="border-b border-lcc-line/70 last:border-0">
              <td class="px-5 py-4 text-sm font-semibold">{membership.companyName}</td>
              <td class="px-5 py-4 font-mono text-xs text-lcc-stone">{membership.userId}</td>
              <td class="px-5 py-4 text-sm text-lcc-stone">{formatDate(membership.requestedAt)}</td>
              <td class="px-5 py-4 text-right">
                <a class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4" href="/admin/memberships?status=pending">Review</a>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <ul class="divide-y divide-lcc-line md:hidden">
        {#each data.memberships as membership (membership.id)}
          <li class="space-y-2 p-4">
            <p class="text-sm font-semibold">{membership.companyName}</p>
            <p class="font-mono text-xs text-lcc-stone">{membership.userId}</p>
            <p class="text-xs text-lcc-stone">Requested {formatDate(membership.requestedAt)}</p>
            <a class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4" href="/admin/memberships?status=pending">Review</a>
          </li>
        {/each}
      </ul>
    </Panel>
  {/if}
{/snippet}

{#snippet moaPanel()}
  {#if data.moas.length === 0}
    <Panel>
      <EmptyState
        title="No MOAs are waiting."
        description="Uploaded agreements appear here for review."
      />
    </Panel>
  {:else}
    <Panel padding="none">
      <table class="hidden w-full min-w-[680px] text-left md:table">
        <thead class="bg-lcc-blue-soft/30">
          <tr class="border-b border-lcc-line bg-lcc-chalk/70">
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Company</th>
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Period</th>
            <th class="px-5 py-3 text-right text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Action</th>
          </tr>
        </thead>
        <tbody>
          {#each data.moas as moa (moa.id)}
            <tr class="border-b border-lcc-line/70 last:border-0">
              <td class="px-5 py-4 text-sm font-semibold">{moa.companyName}</td>
              <td class="px-5 py-4 text-sm text-lcc-stone">
                {formatDate(moa.startsAt)} to {formatDate(moa.endsAt)}
              </td>
              <td class="px-5 py-4 text-right">
                <a
                  class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4"
                  href="/admin/moas/{moa.id}"
                  aria-label="Review {moa.companyName} MOA"
                >
                  Review
                </a>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <ul class="divide-y divide-lcc-line md:hidden">
        {#each data.moas as moa (moa.id)}
          <li class="space-y-2 p-4">
            <p class="text-sm font-semibold">{moa.companyName}</p>
            <p class="text-xs text-lcc-stone">{formatDate(moa.startsAt)} to {formatDate(moa.endsAt)}</p>
            <a class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4" href="/admin/moas/{moa.id}">Review</a>
          </li>
        {/each}
      </ul>
    </Panel>
  {/if}
{/snippet}

{#snippet casePanel()}
  {#if data.cases.length === 0}
    <Panel>
      <EmptyState
        title="No rejected cases are waiting."
        description="Rejected verification cases appear here for another review."
      />
    </Panel>
  {:else}
    <Panel padding="none">
      <table class="hidden w-full min-w-[680px] text-left md:table">
        <thead class="bg-lcc-blue-soft/30">
          <tr class="border-b border-lcc-line bg-lcc-chalk/70">
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Company</th>
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Program</th>
            <th class="px-5 py-3 text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Term</th>
            <th class="px-5 py-3 text-right text-[11px] font-semibold tracking-[0.08em] text-lcc-stone uppercase">Action</th>
          </tr>
        </thead>
        <tbody>
          {#each data.cases as verificationCase (verificationCase.id)}
            <tr class="border-b border-lcc-line/70 last:border-0">
              <td class="px-5 py-4 text-sm font-semibold">{verificationCase.companyName}</td>
              <td class="px-5 py-4 text-sm">{verificationCase.programCode.toUpperCase()}</td>
              <td class="px-5 py-4 text-sm">{verificationCase.termCode}</td>
              <td class="px-5 py-4 text-right">
                <a
                  class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4"
                  href="/admin/verification/{verificationCase.id}"
                  aria-label="Review {verificationCase.companyName} case"
                >
                  Review
                </a>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <ul class="divide-y divide-lcc-line md:hidden">
        {#each data.cases as verificationCase (verificationCase.id)}
          <li class="space-y-2 p-4">
            <p class="text-sm font-semibold">{verificationCase.companyName}</p>
            <p class="text-xs text-lcc-stone">{verificationCase.programCode.toUpperCase()} / {verificationCase.termCode}</p>
            <a class="text-sm font-semibold text-lcc-cobalt-deep underline underline-offset-4" href="/admin/verification/{verificationCase.id}">Review</a>
          </li>
        {/each}
      </ul>
    </Panel>
  {/if}
{/snippet}

<div class="space-y-8">
  <PageHeader
    icon="check-square"
    accent="green"
    title="Approvals"
    description="Review company, membership, MOA, and verification decisions."
  />

  <div class="flex items-center gap-3">
    <StatusDot label="{data.companies.length + data.memberships.length + data.moas.length + data.cases.length} open decisions" tone="pending" />
  </div>

  <Tabs
    label="Approval queues"
    name="approvals"
    tabs={[
      {
        id: "companies",
        label: "Companies",
        accent: "blue",
        icon: "building",
        count: data.companies.length,
        panel: companyPanel,
      },
      {
        id: "memberships",
        label: "Memberships",
        accent: "plum",
        icon: "users",
        count: data.memberships.length,
        panel: membershipPanel,
      },
      {
        id: "moas",
        label: "MOAs",
        accent: "amber",
        icon: "file-text",
        count: data.moas.length,
        panel: moaPanel,
      },
      {
        id: "cases",
        label: "Cases",
        accent: "green",
        icon: "badge-check",
        count: data.cases.length,
        panel: casePanel,
      },
    ]}
  />
</div>
