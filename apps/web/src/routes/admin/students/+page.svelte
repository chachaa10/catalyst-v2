<script lang="ts">
  import type { StudentRow } from "#lib/admin/people.ts"

  // Placeholder list.
  let { data }: { data: { rows: StudentRow[] } } = $props()
</script>

<!-- Student list page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
        Students
      </h1>

      <p class="mt-1 text-[16px] text-lcc-stone">
        Manage student accounts and imports.
      </p>
    </div>

    <!-- Primary actions. -->
    <div class="flex flex-wrap gap-3">
      <a
        href="/admin/students/new"
        class="inline-flex h-12 items-center rounded-lg bg-lcc-cobalt px-5 font-semibold text-white"
      >
        Create student
      </a>

      <a
        href="/admin/students/import"
        class="inline-flex h-12 items-center rounded-lg border border-lcc-line bg-lcc-paper px-5 font-semibold"
      >
        Import students
      </a>
    </div>
  </div>

  <!-- Filter bar. -->
  <form class="bg-lcc-paper mt-6 rounded-xl border border-lcc-line p-4">
    <div class="grid gap-4 md:grid-cols-4">
      <div>
        <label for="q" class="mb-1 block text-[14px] font-semibold">
          Search
        </label>

        <input
          id="q"
          name="q"
          type="search"
          placeholder="Name or student ID"
          class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
        />
      </div>

      <div>
        <label for="term" class="mb-1 block text-[14px] font-semibold">
          Term
        </label>

        <input
          id="term"
          name="term"
          type="text"
          placeholder="Active term"
          class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
        />
      </div>

      <div>
        <label for="program" class="mb-1 block text-[14px] font-semibold">
          Program
        </label>

        <input
          id="program"
          name="program"
          type="text"
          placeholder="Program code"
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
          placeholder="Placement status"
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
          <th class="px-4 py-3">Student ID</th>
          <th class="px-4 py-3">Name</th>
          <th class="px-4 py-3">Program</th>
          <!-- Head middle. -->
          <th class="px-4 py-3">Section</th>
          <th class="px-4 py-3">Placement</th>
          <th class="px-4 py-3">Account</th>
          <!-- Head end. -->
          <th class="px-4 py-3">Action</th>
        </tr>
      </thead>

      <!-- Table body. -->
      <tbody>
        {#each data.rows as row (row.id)}
          <!-- Student row. -->
          <tr class="border-b border-lcc-line last:border-b-0">
            <td class="px-4 py-3">{row.studentId}</td>
            <td class="px-4 py-3">{row.fullName}</td>
            <td class="px-4 py-3">{row.program}</td>
            <!-- Row middle. -->
            <td class="px-4 py-3">{row.section}</td>
            <td class="px-4 py-3">{row.placementStatus}</td>
            <td class="px-4 py-3">{row.accountStatus}</td>
            <!-- Row end. -->
            <td class="px-4 py-3">
              <a
                href="/admin/students/{row.id}"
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
      <!-- Student card. -->
      <article class="bg-lcc-paper rounded-xl border border-lcc-line p-4">
        <p class="font-semibold">{row.fullName}</p>

        <p class="mt-1 text-[14px] text-lcc-stone">
          {row.studentId} / {row.program}
        </p>

        <p class="mt-1 text-[14px] text-lcc-stone">
          {row.section} / {row.sectionCourse}
        </p>

        <div class="mt-3 flex items-center justify-between">
          <span class="text-[14px]">{row.placementStatus}</span>

          <a
            href="/admin/students/{row.id}"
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
    Placeholder rows. Detail and edit actions follow core wiring.
  </p>
</div>
