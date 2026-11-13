<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"

  import Button from "#lib/ui/button.svelte"
  import { selectClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  import { createSectionCourseSchema } from "@catalyst-v2/core/academics/contract"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = superForm(data.form, { validators: zod4Client(createSectionCourseSchema) })
  const { form: formData, enhance, message, errors, constraints } = superform
</script>

<div class="space-y-8">
  <PageHeader
    icon="book-open"
    accent="green"
    title="Add section course"
    description="Connect one catalog course to a section and an adviser."
  />

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  {#if data.sections.length === 0}
    <Notice tone="warning">
      No sections are open in the active term.
    </Notice>
  {/if}

  {#if data.advisers.length === 0}
    <Notice tone="warning">
      No adviser accounts are active.
    </Notice>
  {/if}

  <form method="post" use:enhance class="grid max-w-[1040px] gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,280px)]">
    <Panel class="space-y-8">
      <fieldset>
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Placement
        </legend>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <Field.Field data-invalid={$errors.sectionId ? true : undefined}>
            <Field.Label for="sectionId">Section</Field.Label>
            <select
              id="sectionId"
              name="sectionId"
              aria-invalid={$errors.sectionId ? true : undefined}
              {...$constraints.sectionId}
              bind:value={$formData.sectionId}
              class={selectClass}
            >
              <option value="">Select a section</option>

              {#each data.sections as section (section.id)}
                <option value={section.id}>
                {section.code} · {section.programCode.toUpperCase()} · {section.termCode}
                </option>
              {/each}
            </select>

            <Field.Description>
              Sections come from the active term.
            </Field.Description>

            <Field.Error errors={fieldErrors($errors.sectionId)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.courseCode ? true : undefined}>
            <Field.Label for="courseCode">Course</Field.Label>
            <select
              id="courseCode"
              name="courseCode"
              aria-invalid={$errors.courseCode ? true : undefined}
              {...$constraints.courseCode}
              bind:value={$formData.courseCode}
              class={selectClass}
            >
              <option value="">Select a course</option>

              {#each data.catalog.programs as program (program.code)}
                <optgroup label={`${program.code.toUpperCase()} · ${program.name}`}>
                {#each data.catalog.courses.filter((course) => course.programCode === program.code) as course (course.code)}
                  <option value={course.code}>
                  {course.code} · {course.name}
                  </option>
                {/each}
                </optgroup>
              {/each}
            </select>

            <Field.Error errors={fieldErrors($errors.courseCode)} />
          </Field.Field>
        </div>
      </fieldset>

      <fieldset class="border-t border-border pt-6">
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Adviser
        </legend>

        <div class="mt-4">
          <Field.Field data-invalid={$errors.adviserId ? true : undefined}>
            <Field.Label for="adviserId">Adviser</Field.Label>
            <select
              id="adviserId"
              name="adviserId"
              aria-invalid={$errors.adviserId ? true : undefined}
              {...$constraints.adviserId}
              bind:value={$formData.adviserId}
              class={selectClass}
            >
              <option value="">Select an adviser</option>

              {#each data.advisers as adviser (adviser.id)}
                <option value={adviser.id}>
                {adviser.name} · {adviser.email}
                </option>
              {/each}
            </select>

            <Field.Description>
              Assignment changes are audited.
            </Field.Description>

            <Field.Error errors={fieldErrors($errors.adviserId)} />
          </Field.Field>
        </div>
      </fieldset>

      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <p class="text-sm text-muted-foreground">
          The course appears on the section after you save.
        </p>

        <div class="flex gap-3">
          <Button href="/admin/section-courses" variant="secondary">
            Cancel
          </Button>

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

        <ol class="mt-4 space-y-4 text-sm leading-6 text-muted-foreground">
          <li>
            <span class="font-semibold text-foreground">1.</span>
            Open the section in the active term.
          </li>

          <li>
            <span class="font-semibold text-foreground">2.</span>
            Pick the OJT course from the catalog.
          </li>

          <li>
            <span class="font-semibold text-foreground">3.</span>
            Pick the adviser from the active list.
          </li>
        </ol>
      </Panel>
    </aside>
  </form>
</div>
