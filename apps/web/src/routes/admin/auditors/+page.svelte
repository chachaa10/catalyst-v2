<script lang="ts">
  import type { AuditorRow } from "#lib/admin/people.ts"

  // Placeholder list.
  let { data }: { data: { rows: AuditorRow[] } } = $props()
</script>

<!-- Auditor list page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
        Auditors
      </h1>

      <p class="mt-1 text-[16px] text-lcc-stone">
        Manage auditor accounts and case loads.
      </p>
    </div>

    <!-- Primary action. -->
    <div class="flex flex-wrap gap-3">
      <a
        href="/admin/auditors/new"
        class="inline-flex h-12 items-center rounded-lg bg-lcc-cobalt px-5 font-semibold text-white"
      >
        Create auditor
      </a>
    </div>
  </div>

  <!-- Filter bar. -->
  <form class="bg-lcc-paper mt-6 rounded-xl border border-lcc-line p-4">
    <div class="grid gap-4 md:grid-cols-2">
      <div>
        <label for="q" class="mb-1 block text-[14px] font-semibold">
          Search
        </label>

        <input
          id="q"
          name="q"
          type="search"
          placeholder="Name or email"
          class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
        />
      </div>

      <div>
        <label for="status" class="mb-1 block text-[14px] font-semibold">
          Status
        </label>

        <input
          id="status"
          name="status"
          type="text"
          placeholder="Account status"
          class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
        />
      </div>
    </div>

    <p class="mt-3 text-[14px] text-lcc-stone">
      Placeholder filters. Server filtering follows core wiring.
    </p>
  </form>

  <!-- Desktop table. -->
  <div class="bg-lcc-paper mt-6 hidden overflow-x-auto rounded-xl border border-lcc-line md:block">
    <!-- Table head. -->
    <table class="w-full text-left text-[16px]">
      <thead>
        <tr class="border-b border-lcc-line text-[12px] text-lcc-stone">
          <th class="px-4 py-3">Name</th>
          <th class="px-4 py-3">Email</th>
          <!-- Head middle. -->
          <th class="px-4 py-3">Open cases</th>
          <th class="px-4 py-3">Decided cases</th>
          <!-- Head end. -->
          <th class="px-4 py-3">Status</th>
          <th class="px-4 py-3">Action</th>
        </tr>
      </thead>

      <!-- Table body. -->
      <tbody>
        {#each data.rows as row (row.id)}
          <!-- Auditor row. -->
          <tr class="border-b border-lcc-line last:border-b-0">
            <td class="px-4 py-3">{row.fullName}</td>
            <td class="px-4 py-3">{row.email}</td>
            <!-- Row middle. -->
            <td class="px-4 py-3">{row.openCases}</td>
            <td class="px-4 py-3">{row.decidedCases}</td>
            <!-- Row end. -->
            <td class="px-4 py-3">{row.status}</td>
            <td class="px-4 py-3">
              <a
                href="/admin/auditors/{row.id}"
                class="text-lcc-cobalt-deep underline underline-offset-[3px]"
              >
                View
              </a>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <!-- Mobile cards. -->
  <div class="mt-6 grid gap-4 md:hidden">
    {#each data.rows as row (row.id)}
      <!-- Auditor card. -->
      <article class="bg-lcc-paper rounded-xl border border-lcc-line p-4">
        <p class="font-semibold">{row.fullName}</p>

        <p class="mt-1 text-[14px] text-lcc-stone">
          {row.email}
        </p>

        <p class="mt-1 text-[14px] text-lcc-stone">
          {row.openCases} open / {row.decidedCases} decided.
        </p>

        <div class="mt-3 flex items-center justify-between">
          <span class="text-[14px]">{row.status}</span>

          <a
            href="/admin/auditors/{row.id}"
            class="text-lcc-cobalt-deep underline underline-offset-[3px]"
          >
            View
          </a>
        </div>
      </article>
    {/each}
  </div>

  <!-- Result count. -->
  <p class="mt-4 text-[14px] text-lcc-stone">
    Placeholder rows. Case counts follow core wiring.
  </p>
</div>
