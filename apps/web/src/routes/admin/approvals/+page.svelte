<!-- Inbox. -->
<script lang="ts">
  // Data ready.
  interface InboxRow {
    id: string
    companyName: string
    status: string
  }
  // Props set.
  interface Props {
    data: {
      companies: InboxRow[]
      memberships: InboxRow[]
      moas: InboxRow[]
      cases: InboxRow[]
    }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">Approvals inbox</h1>

<!-- Companies. -->
<h2 class="mt-6 font-bold">Pending companies</h2>

<ul class="mt-2 text-sm">
  {#each data.companies as company (company.id)}
    <!-- Row. -->
    <li class="border-t border-lcc-line py-2">
      <a
        class="text-lcc-cobalt-deep underline"
        href="/admin/companies/{company.id}"
      >
        {company.companyName}
      </a>
    </li>
  {/each}
</ul>

<!-- Memberships. -->
<h2 class="mt-6 font-bold">Pending memberships</h2>

<ul class="mt-2 text-sm">
  {#each data.memberships as membership (membership.id)}
    <!-- Row. -->
    <li class="border-t border-lcc-line py-2">
      <a class="text-lcc-cobalt-deep underline" href="/admin/memberships">
        {membership.companyName}
      </a>
    </li>
  {/each}
</ul>

<!-- MOAs. -->
<h2 class="mt-6 font-bold">Pending MOAs</h2>

<ul class="mt-2 text-sm">
  {#each data.moas as moa (moa.id)}
    <!-- Row. -->
    <li class="border-t border-lcc-line py-2">
      <a
        class="text-lcc-cobalt-deep underline"
        href="/admin/moas/{moa.id}"
      >
        {moa.companyName}
      </a>
    </li>
  {/each}
</ul>

<!-- Cases. -->
<h2 class="mt-6 font-bold">Rejected cases</h2>

<ul class="mt-2 text-sm">
  {#each data.cases as row (row.id)}
    <!-- Row. -->
    <li class="border-t border-lcc-line py-2">
      <a
        class="text-lcc-cobalt-deep underline"
        href="/admin/verification/{row.id}"
      >
        {row.companyName}
      </a>
    </li>
  {/each}
</ul>
