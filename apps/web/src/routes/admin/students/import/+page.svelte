<script lang="ts">
  // Placeholder import flow.
  const heading = "Import students"
</script>

<!-- Student import page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div>
    <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
      {heading}
    </h1>

    <p class="mt-1 text-[16px] text-lcc-stone">
      Upload a file. Validate rows. Confirm the import.
    </p>
  </div>

  <!-- Step one. -->
  <section class="bg-lcc-paper mt-6 max-w-[420px] rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Step 1. Upload file.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      Accept XLSX or CSV. Offer the template link.
    </p>

    <div class="mt-4">
      <label for="file" class="mb-1 block text-[14px] font-semibold">
        Data file
      </label>

      <input
        id="file"
        name="file"
        type="file"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <div class="mt-4">
      <a
        href="/admin/students/import"
        class="text-lcc-cobalt-deep underline underline-offset-[3px]"
      >
        Download template
      </a>
    </div>
  </section>

  <!-- Step two. -->
  <section class="bg-lcc-paper mt-4 max-w-[420px] rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Step 2. Row errors.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      Placeholder report. Row rules follow the import use case.
    </p>
  </section>

  <!-- Step three. -->
  <section class="bg-lcc-paper mt-4 max-w-[420px] rounded-xl border border-lcc-line p-4">
    <h2 class="font-semibold">
      Step 3. Confirm import.
    </h2>

    <p class="mt-1 text-[14px] text-lcc-stone">
      Ready count shows here. Confirm writes the audit row.
    </p>

    <div class="mt-4 flex flex-wrap gap-3">
      <a
        href="/admin/students"
        class="inline-flex h-12 items-center rounded-lg border border-lcc-line px-5 font-semibold"
      >
        Back to list
      </a>

      <button
        type="button"
        class="inline-flex h-12 items-center rounded-lg bg-lcc-cobalt px-5 font-semibold text-white"
      >
        Confirm import
      </button>
    </div>
  </section>
</div>
