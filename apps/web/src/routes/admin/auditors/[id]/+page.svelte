<script lang="ts">
  import type { AuditorRow } from "#lib/admin/people.ts"

  // Placeholder detail.
  let { data }: { data: { auditor: AuditorRow } } = $props()
</script>

<!-- Auditor detail page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div>
    <p class="text-[12px] text-lcc-stone">
      Auditors / Detail.
    </p>

    <div class="mt-1 flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
        {data.auditor.fullName}
      </h1>

      <span class="text-[14px]">{data.auditor.status}</span>
    </div>

    <p class="mt-1 text-[16px] text-lcc-stone">
      {data.auditor.email}.
    </p>
  </div>

  <!-- Detail actions. -->
  <div class="mt-4 flex flex-wrap gap-3">
    <a
      href="/admin/auditors"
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
  <nav aria-label="Auditor sections" class="mt-6 flex flex-wrap gap-3">
    <a
      href="#overview"
      class="rounded-lg bg-lcc-cobalt-soft px-4 py-3 font-semibold"
    >
      Overview
    </a>

    <a
      href="#cases"
      class="rounded-lg border border-lcc-line bg-lcc-paper px-4 py-3"
    >
      Cases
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
      {data.auditor.openCases} open cases. {data.auditor.decidedCases} decided cases.
    </p>
  </section>

  <!-- Cases tab. -->
  <section id="cases" class="bg-lcc-paper mt-4 rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Cases.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      Assigned cases follow verification wiring.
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
