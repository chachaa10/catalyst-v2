<script lang="ts">
  // Placeholder create form.
  const heading = "Create auditor"
</script>

<!-- Auditor create page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div>
    <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
      {heading}
    </h1>

    <p class="mt-1 text-[16px] text-lcc-stone">
      Add one auditor. Share the password once.
    </p>
  </div>

  <!-- Create form. -->
  <form class="bg-lcc-paper mt-6 max-w-[420px] rounded-xl border border-lcc-line p-4">
    <!-- Field: first name. -->
    <div class="mt-4 first:mt-0">
      <label for="firstName" class="mb-1 block text-[14px] font-semibold">
        First name
      </label>

      <input
        id="firstName"
        name="firstName"
        type="text"
        placeholder="Carmen"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: middle name. -->
    <div class="mt-4">
      <label for="middleName" class="mb-1 block text-[14px] font-semibold">
        Middle name
      </label>

      <input
        id="middleName"
        name="middleName"
        type="text"
        placeholder="Diaz"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: surname. -->
    <div class="mt-4">
      <label for="surname" class="mb-1 block text-[14px] font-semibold">
        Surname
      </label>

      <input
        id="surname"
        name="surname"
        type="text"
        placeholder="Aquino"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: email. -->
    <div class="mt-4">
      <label for="email" class="mb-1 block text-[14px] font-semibold">
        Email
      </label>

      <input
        id="email"
        name="email"
        type="email"
        placeholder="name@example.edu"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: password. -->
    <div class="mt-4">
      <label for="password" class="mb-1 block text-[14px] font-semibold">
        Temporary password
      </label>

      <input
        id="password"
        name="password"
        type="password"
        placeholder="One-time password"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Form actions. -->
    <div class="mt-6 flex flex-wrap gap-3">
      <a
        href="/admin/auditors"
        class="inline-flex h-12 items-center rounded-lg border border-lcc-line px-5 font-semibold"
      >
        Cancel
      </a>

      <button
        type="submit"
        class="inline-flex h-12 items-center rounded-lg bg-lcc-cobalt px-5 font-semibold text-white"
      >
        Save auditor
      </button>
    </div>

    <p class="mt-3 text-[14px] text-lcc-stone">
      Placeholder form. Submit wiring follows the identity facade.
    </p>
  </form>
</div>
