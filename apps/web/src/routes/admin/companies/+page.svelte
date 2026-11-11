<!-- List. -->
<script lang="ts">
  // Data ready.
  interface CompanyRow {
    id: string
    name: string
    status: string
  }
  // Props set.
  interface Props {
    data: {
      companies: CompanyRow[]
      search: string
      status: string
    }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">Companies</h1>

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

      <!-- More options. -->
      <option value="approved">Approved</option>

      <option value="rejected">Rejected</option>

      <option value="suspended">Suspended</option>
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
      <th class="px-3 py-2">Name</th>

      <th class="px-3 py-2">Status</th>

      <th class="px-3 py-2">Open</th>
    </tr>
  </thead>

  <!-- Body. -->
  <tbody>
    {#each data.companies as company (company.id)}
      <!-- Row. -->
      <tr class="border-t border-lcc-line">
        <td class="px-3 py-2">{company.name}</td>

        <!-- Status cell. -->
        <td class="px-3 py-2">
          <span aria-hidden="true">●</span>

          {company.status}
        </td>

        <!-- Link cell. -->
        <td class="px-3 py-2">
          <a
            class="text-lcc-cobalt-deep underline"
            href="/admin/companies/{company.id}"
          >
            View
          </a>
        </td>
      </tr>
    {/each}
  </tbody>
</table>
