<script lang="ts">
  import Button from "#lib/ui/button.svelte"
  import { selectClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const courseGroups = $derived(data.catalog.programs.map((program) => ({
    ...program,
    courses: data.catalog.courses.filter(
      (course) => course.programCode === program.code
    ),
  })))
</script>

<div class="space-y-8">
  <PageHeader
    icon="book-open"
    accent="green"
    title="Add section course"
    description="Connect one catalog course to a section and an adviser."
  />

  {#if form?.message}
    <Notice tone="error">{form.message}</Notice>
  {/if}

  {#if data.sections.length === 0}
    <Notice tone="warning">
      No sections are open in the active term. Create a section before you add a course.
      <a class="ml-1 font-semibold underline underline-offset-4" href="/admin/sections/new">
        Create a section
      </a>
    </Notice>
  {/if}

  {#if data.advisers.length === 0}
    <Notice tone="warning">
      No adviser accounts are active. Add an adviser account before you assign a course.
    </Notice>
  {/if}

  <form method="post" class="grid max-w-[1040px] gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,280px)]">
    <Panel class="space-y-8">
      <fieldset>
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
          Placement
        </legend>
        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <label class="block">
            <span class="text-sm font-semibold">Section</span>
            <select
              class={selectClass}
              name="sectionId"
              required
              value={data.preselectedSection}
            >
              <option value="">Select a section</option>
              {#each data.sections as section (section.id)}
                <option value={section.id}>
                  {section.code} · {section.programCode.toUpperCase()} · {section.termCode}
                </option>
              {/each}
            </select>
            <span class="mt-2 block text-xs leading-5 text-lcc-stone">
              Sections come from the active term.
            </span>
          </label>
          <label class="block">
            <span class="text-sm font-semibold">Course</span>
            <select class={selectClass} name="courseCode" required value={form?.values?.courseCode ?? ""}>
              <option value="">Select a course</option>
              {#each courseGroups as program (program.code)}
                <optgroup label={`${program.code.toUpperCase()} · ${program.name}`}>
                  {#each program.courses as course (course.code)}
                    <option value={course.code}>{course.code} · {course.name}</option>
                  {/each}
                </optgroup>
              {/each}
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset class="border-t border-lcc-line pt-6">
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
          Adviser
        </legend>
        <div class="mt-4">
          <label class="block">
            <span class="text-sm font-semibold">Adviser</span>
            <select
              class={selectClass}
              name="adviserId"
              required
              value={form?.values?.adviserId ?? ""}
            >
              <option value="">Select an adviser</option>
              {#each data.advisers as adviser (adviser.id)}
                <option value={adviser.id}>{adviser.name} · {adviser.email}</option>
              {/each}
            </select>
            <span class="mt-2 block text-xs leading-5 text-lcc-stone">
              Active adviser accounts. Assignment changes are audited.
            </span>
          </label>
        </div>
      </fieldset>

      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-lcc-line pt-6">
        <p class="text-sm text-lcc-stone">The course appears on the section after you save.</p>
        <div class="flex gap-3">
          <Button href="/admin/section-courses" variant="secondary">Cancel</Button>
          <Button
            type="submit"
            disabled={data.sections.length === 0 || data.advisers.length === 0}
          >
            Add section course
          </Button>
        </div>
      </div>
    </Panel>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>
        <ol class="mt-4 space-y-4 text-sm leading-6 text-lcc-stone">
          <li><span class="font-semibold text-lcc-ink">1.</span> Open the section in the active term.</li>
          <li><span class="font-semibold text-lcc-ink">2.</span> Pick the OJT course from the catalog.</li>
          <li><span class="font-semibold text-lcc-ink">3.</span> Pick the adviser from the active list.</li>
        </ol>
      </Panel>
    </aside>
  </form>
</div>
