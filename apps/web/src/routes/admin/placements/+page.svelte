<!-- List. -->
<script lang="ts">
  // Data ready.
  interface PlacementRow {
    id: string
    studentCode: string
    companyName: string
    status: string
  }
  // Props set.
  interface Props {
    data: {
      placements: PlacementRow[]
      search: string
      status: string
    }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">Placements</h1>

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

      <option value="active">Active</option>

      <option value="completed">Completed</option>

      <option value="ended">Ended</option>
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
      <th class="px-3 py-2">Student</th>

      <th class="px-3 py-2">Company</th>

      <th class="px-3 py-2">Status</th>

      <th class="px-3 py-2">Open</th>
    </tr>
  </thead>

  <!-- Body. -->
  <tbody>
    {#each data.placements as placement (placement.id)}
      <!-- Row. -->
      <tr class="border-t border-lcc-line">
        <td class="px-3 py-2">{placement.studentCode}</td>

        <!-- Company cell. -->
        <td class="px-3 py-2">{placement.companyName}</td>

        <!-- Status cell. -->
        <td class="px-3 py-2">
          <span aria-hidden="true">●</span>

          {placement.status}
        </td>

        <!-- Link cell. -->
        <td class="px-3 py-2">
          <a
            class="text-lcc-cobalt-deep underline"
            href="/admin/placements/{placement.id}"
          >
            View
          </a>
        </td>
      </tr>
    {/each}
  </tbody>
</table>
