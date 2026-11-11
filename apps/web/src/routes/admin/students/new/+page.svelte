<script lang="ts">
  // Placeholder create form.
  const heading = "Create student"
</script>

<!-- Student create page. -->
<div class="bg-lcc-chalk text-lcc-ink">
  <div>
    <h1 class="text-[28px] font-semibold text-lcc-cobalt-deep">
      {heading}
    </h1>

    <p class="mt-1 text-[16px] text-lcc-stone">
      Add one student record. The ID sets the initial password.
    </p>
  </div>

  <!-- Create form. -->
  <form class="bg-lcc-paper mt-6 max-w-[420px] rounded-xl border border-lcc-line p-4">
    <!-- Field: student ID. -->
    <div class="mt-4 first:mt-0">
      <label for="studentId" class="mb-1 block text-[14px] font-semibold">
        Student ID
      </label>

      <input
        id="studentId"
        name="studentId"
        type="text"
        placeholder="2024-0001"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: first name. -->
    <div class="mt-4">
      <label for="firstName" class="mb-1 block text-[14px] font-semibold">
        First name
      </label>

      <input
        id="firstName"
        name="firstName"
        type="text"
        placeholder="Maria"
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
        placeholder="Clara"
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
        placeholder="Santos"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: extension. -->
    <div class="mt-4">
      <label for="extensionName" class="mb-1 block text-[14px] font-semibold">
        Extension name
      </label>

      <input
        id="extensionName"
        name="extensionName"
        type="text"
        placeholder="Jr or III"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: year level. -->
    <div class="mt-4">
      <label for="yearLevel" class="mb-1 block text-[14px] font-semibold">
        Year level
      </label>

      <input
        id="yearLevel"
        name="yearLevel"
        type="text"
        placeholder="3rd Year"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: program. -->
    <div class="mt-4">
      <label for="program" class="mb-1 block text-[14px] font-semibold">
        Program
      </label>

      <input
        id="program"
        name="program"
        type="text"
        placeholder="BS Information Systems"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: term. -->
    <div class="mt-4">
      <label for="term" class="mb-1 block text-[14px] font-semibold">
        Term
      </label>

      <input
        id="term"
        name="term"
        type="text"
        placeholder="Active term code"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: section. -->
    <div class="mt-4">
      <label for="section" class="mb-1 block text-[14px] font-semibold">
        Section
      </label>

      <input
        id="section"
        name="section"
        type="text"
        placeholder="BSIS 3-A"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Field: course. -->
    <div class="mt-4">
      <label for="sectionCourse" class="mb-1 block text-[14px] font-semibold">
        Section course
      </label>

      <input
        id="sectionCourse"
        name="sectionCourse"
        type="text"
        placeholder="OJT1"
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
        placeholder="Optional email"
        class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[16px]"
      />
    </div>

    <!-- Form actions. -->
    <div class="mt-6 flex flex-wrap gap-3">
      <a
        href="/admin/students"
        class="inline-flex h-12 items-center rounded-lg border border-lcc-line px-5 font-semibold"
      >
        Cancel
      </a>

      <button
        type="submit"
        class="inline-flex h-12 items-center rounded-lg bg-lcc-cobalt px-5 font-semibold text-white"
      >
        Save student
      </button>
    </div>

    <p class="mt-3 text-[14px] text-lcc-stone">
      Placeholder form. Submit wiring follows the identity facade.
    </p>
  </form>
</div>
