<!-- List. -->
<script lang="ts">
  // Data ready.
  interface MembershipRow {
    id: string
    companyName: string
    userId: string
    status: string
  }
  // Props set.
  interface Props {
    data: {
      memberships: MembershipRow[]
      search: string
      status: string
    }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">Memberships</h1>

<!-- Filters. -->
<form method="get" class="mt-4 flex flex-wrap items-end gap-4">
  <!-- Search field. -->
  <div>
    <label for="search" class="block text-sm">Search</label>

    <input
      id="search"
      name="search"
      value={data.search}
      class="mt-1 h-12 border border-lcc-line bg-lcc-paper px-3"
    />
  </div>

  <!-- Status field. -->
  <div>
    <label for="status" class="block text-sm">Status</label>

    <select
      id="status"
      name="status"
      value={data.status}
      class="mt-1 h-12 border border-lcc-line bg-lcc-paper px-3"
    >
      <option value="">All</option>

      <option value="pending">Pending</option>

      <option value="active">Active</option>

      <option value="revoked">Revoked</option>
    </select>
  </div>

  <!-- Submit. -->
  <button type="submit" class="h-12 bg-lcc-cobalt px-4 text-white">
    Filter
  </button>
</form>

<!-- Table. -->
<table class="mt-6 w-full border border-lcc-line text-sm">
  <!-- Head. -->
  <thead>
    <tr class="bg-lcc-cobalt-soft text-left">
      <th class="px-3 py-2">Company</th>

      <th class="px-3 py-2">User</th>

      <th class="px-3 py-2">Status</th>

      <th class="px-3 py-2">Decide</th>
    </tr>
  </thead>

  <!-- Body. -->
  <tbody>
    {#each data.memberships as membership (membership.id)}
      <!-- Row. -->
      <tr class="border-t border-lcc-line">
        <td class="px-3 py-2">{membership.companyName}</td>

        <!-- User cell. -->
        <td class="px-3 py-2">{membership.userId}</td>

        <!-- Status cell. -->
        <td class="px-3 py-2">
          <span aria-hidden="true">●</span>

          {membership.status}
        </td>

        <!-- Decide cell. -->
        <td class="px-3 py-2">
          <form method="post" action="?/decide" class="flex gap-2">
            <input type="hidden" name="membershipId" value={membership.id} />

            <input
              name="reason"
              placeholder="Reason"
              aria-label="Reason"
              class="h-12 border border-lcc-line bg-lcc-paper px-3"
            />

            <button
              type="submit"
              name="decision"
              value="approve"
              class="h-12 bg-lcc-cobalt px-3 text-white"
            >
              Approve
            </button>

            <button
              type="submit"
              name="decision"
              value="revoke"
              class="h-12 bg-lcc-terracotta px-3 text-white"
            >
              Revoke
            </button>
          </form>
        </td>
      </tr>
    {/each}
  </tbody>
</table>
