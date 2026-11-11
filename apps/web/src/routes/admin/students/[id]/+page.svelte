<script lang="ts">
  import type { StudentRow } from "#lib/admin/people.ts"

  // Placeholder detail.
  let { data }: { data: { student: StudentRow } } = $props()
</script>

<!-- Student detail page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div>
    <p class="text-[12px] text-lcc-stone">
      Students / Detail.
    </p>

    <div class="mt-1 flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
        {data.student.fullName}
      </h1>

      <span class="text-[14px]">{data.student.accountStatus}</span>
    </div>

    <p class="mt-1 text-[16px] text-lcc-stone">
      {data.student.studentId} / {data.student.program}.
    </p>
  </div>

  <!-- Detail actions. -->
  <div class="mt-4 flex flex-wrap gap-3">
    <a
      href="/admin/students"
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
  <nav aria-label="Student sections" class="mt-6 flex flex-wrap gap-3">
    <a
      href="#overview"
      class="rounded-lg bg-lcc-cobalt-soft px-4 py-3 font-semibold"
    >
      Overview
    </a>

    <a
      href="#enrollment"
      class="rounded-lg border border-lcc-line bg-lcc-paper px-4 py-3"
    >
      Enrollment
    </a>

    <a
      href="#placement"
      class="rounded-lg border border-lcc-line bg-lcc-paper px-4 py-3"
    >
      Placement
    </a>

    <a
      href="#documents"
      class="rounded-lg border border-lcc-line bg-lcc-paper px-4 py-3"
    >
      Documents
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

    <dl class="mt-3 grid gap-3 md:grid-cols-2">
      <div>
        <dt class="text-[12px] text-lcc-stone">Student ID.</dt>
        <dd>{data.student.studentId}</dd>
      </div>

      <div>
        <dt class="text-[12px] text-lcc-stone">Program.</dt>
        <dd>{data.student.program}</dd>
      </div>

      <div>
        <dt class="text-[12px] text-lcc-stone">Year level.</dt>
        <dd>{data.student.yearLevel}</dd>
      </div>

      <div>
        <dt class="text-[12px] text-lcc-stone">Email.</dt>
        <dd>{data.student.email}</dd>
      </div>
    </dl>
  </section>

  <!-- Enrollment tab. -->
  <section id="enrollment" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Enrollment.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      {data.student.section} / {data.student.sectionCourse} / {data.student.term}.
    </p>
  </section>

  <!-- Placement tab. -->
  <section id="placement" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Placement.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      Status is {data.student.placementStatus}. History follows core wiring.
    </p>
  </section>

  <!-- Documents tab. -->
  <section id="documents" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Documents.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      No documents yet. Uploads follow document wiring.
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
