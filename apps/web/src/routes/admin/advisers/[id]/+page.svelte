<script lang="ts">
  import type { AdviserRow } from "#lib/admin/people.ts"

  // Placeholder detail.
  let { data }: { data: { adviser: AdviserRow } } = $props()
</script>

<!-- Adviser detail page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div>
    <p class="text-[12px] text-lcc-stone">
      Advisers / Detail.
    </p>

    <div class="mt-1 flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
        {data.adviser.fullName}
      </h1>

      <span class="text-[14px]">{data.adviser.status}</span>
    </div>

    <p class="mt-1 text-[16px] text-lcc-stone">
      {data.adviser.email}.
    </p>
  </div>

  <!-- Detail actions. -->
  <div class="mt-4 flex flex-wrap gap-3">
    <a
      href="/admin/advisers"
      class="inline-flex h-12 items-center rounded-lg border border-lcc-line bg-lcc-paper px-5 font-semibold"
    >
      Back to list
    </a>

    <button
      type="button"
      class="inline-flex h-12 items-center rounded-lg border border-lcc-line bg-lcc-paper px-5 font-semibold"
    >
      Edit
    </button>

    <button
      type="button"
      class="inline-flex h-12 items-center rounded-lg border border-lcc-line bg-lcc-paper px-5 font-semibold"
    >
      Reset password
    </button>
  </div>

  <!-- Tab set. -->
  <nav aria-label="Adviser sections" class="mt-6 flex flex-wrap gap-3">
    <a
      href="#overview"
      class="rounded-lg bg-lcc-cobalt-soft px-4 py-3 font-semibold"
    >
      Overview
    </a>

    <a
      href="#courses"
      class="rounded-lg border border-lcc-line bg-lcc-paper px-4 py-3"
    >
      Section courses
    </a>

    <a
      href="#workload"
      class="rounded-lg border border-lcc-line bg-lcc-paper px-4 py-3"
    >
      Workload
    </a>

    <a
      href="#audit"
      class="rounded-lg border border-lcc-line bg-lcc-paper px-4 py-3"
    >
      Audit
    </a>
  </nav>

  <!-- Overview tab. -->
  <section id="overview" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Overview.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      {data.adviser.studentCount} students. {data.adviser.activePlacements} active placements.
    </p>
  </section>

  <!-- Courses tab. -->
  <section id="courses" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Section courses.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      {data.adviser.sectionCourses}.
    </p>
  </section>

  <!-- Workload tab. -->
  <section id="workload" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Workload.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      Pending reports follow placement wiring.
    </p>
  </section>

  <!-- Audit tab. -->
  <section id="audit" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Audit.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      Placeholder trail. Events follow audit wiring.
    </p>
  </section>
</div>
