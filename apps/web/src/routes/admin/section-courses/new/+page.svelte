<script lang="ts">
  import { createSectionCourseSchema } from "@catalyst-v2/core/academics/contract";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import {
    Banner,
    FormActions,
    LiveRegion,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const superform = untrack(() =>
    superForm(data.form, {
      validators: zod4Client(createSectionCourseSchema),
    })
  );
  const { form: formData, enhance, message, errors, submitting } = superform;

  const blocked = $derived(
    data.sections.length === 0 || data.advisers.length === 0
  );
</script>

<div class="space-y-6">
  <PageHeader
    description="Connect one catalog course to a section and an adviser."
    title="Add section course"
  />

  <LiveRegion message={$message ?? ""} />

  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  {#if data.sections.length === 0}
    <Banner description="No sections are open in the active term." tone="warning" />
  {/if}

  {#if data.advisers.length === 0}
    <Banner description="No adviser accounts are active." tone="warning" />
  {/if}

  <form
    class="grid max-w-[1040px] gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,280px)]"
    method="post"
    novalidate
    use:enhance
  >
    <Card>
      <CardContent class="grid gap-8">
        <fieldset>
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Placement
          </legend>

          <div class="mt-4 grid gap-5 sm:grid-cols-2">
            <Field.Field data-invalid={$errors.sectionId ? true : undefined}>
              <Field.Label for="sectionId">Section</Field.Label>
              <NativeSelect
                aria-invalid={$errors.sectionId ? true : undefined}
                bind:value={$formData.sectionId}
                class="w-full"
                id="sectionId"
                name="sectionId"
              >
                <option value="">Select a section</option>
                {#each data.sections as section (section.id)}
                  <option value={section.id}>
                    {section.code.toUpperCase()} · {section.programCode.toUpperCase()}
                    · {section.termCode.toUpperCase()}
                  </option>
                {/each}
              </NativeSelect>
              <Field.Description>
                Sections come from the active term.
              </Field.Description>
              <Field.Error errors={fieldErrors($errors.sectionId)} />
            </Field.Field>

            <Field.Field data-invalid={$errors.courseCode ? true : undefined}>
              <Field.Label for="courseCode">Course</Field.Label>
              <NativeSelect
                aria-invalid={$errors.courseCode ? true : undefined}
                bind:value={$formData.courseCode}
                class="w-full"
                id="courseCode"
                name="courseCode"
              >
                <option value="">Select a course</option>
                {#each data.catalog.programs as program (program.code)}
                  <optgroup label={`${program.code.toUpperCase()} · ${program.name}`}>
                    {#each data.catalog.courses.filter(
                      (course) => course.programCode === program.code
                    ) as course (course.code)}
                      <option value={course.code}>
                        {course.code} · {course.name}
                      </option>
                    {/each}
                  </optgroup>
                {/each}
              </NativeSelect>
              <Field.Error errors={fieldErrors($errors.courseCode)} />
            </Field.Field>
          </div>
        </fieldset>

        <fieldset class="border-t border-border pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Adviser
          </legend>

          <div class="mt-4">
            <Field.Field data-invalid={$errors.adviserId ? true : undefined}>
              <Field.Label for="adviserId">Adviser</Field.Label>
              <NativeSelect
                aria-invalid={$errors.adviserId ? true : undefined}
                bind:value={$formData.adviserId}
                class="w-full"
                id="adviserId"
                name="adviserId"
              >
                <option value="">Select an adviser</option>
                {#each data.advisers as adviser (adviser.id)}
                  <option value={adviser.id}>
                    {adviser.name} · {adviser.email}
                  </option>
                {/each}
              </NativeSelect>
              <Field.Description>
                Assignment changes are audited.
              </Field.Description>
              <Field.Error errors={fieldErrors($errors.adviserId)} />
            </Field.Field>
          </div>
        </fieldset>

        <p class="text-sm text-muted-foreground">
          The course appears on the section after you save.
        </p>

        <FormActions>
          <Button href="/admin/section-courses" variant="secondary">Cancel</Button>
          <LoadingButton
            disabled={blocked}
            loading={$submitting}
            loadingLabel="Adding section course"
            type="submit"
          >
            Add section course
          </LoadingButton>
        </FormActions>
      </CardContent>
    </Card>

    <Card class="h-fit">
      <CardHeader>
        <CardTitle class="text-base font-semibold">Before you start</CardTitle>
      </CardHeader>
      <CardContent>
        <ol class="grid gap-4 text-sm leading-6 text-muted-foreground">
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
      </CardContent>
    </Card>
  </form>
</div>
