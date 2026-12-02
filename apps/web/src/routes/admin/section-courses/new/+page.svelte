<script lang="ts">
  import { createSectionCourseSchema } from "@catalyst-v2/core/academics/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { tick, untrack } from "svelte";

  import {
    Banner,
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";

  import type { FormError } from "../../terms/form-action.js";
  import { fieldMessages, submitValues } from "../../terms/form-action.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  type Values = typeof data.values;
  const initial = untrack(
    () => (form && "values" in form && form.values ? form : null) as FormError<Values> | null
  );
  let failure = $state(initial?.error ?? "");
  let formElement: HTMLFormElement | undefined;
  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;
    return () => {
      formElement = undefined;
    };
  };

  const courseForm = createForm(() => ({
    defaultValues: initial?.values ?? data.values,
    onSubmit: async ({ value }) => {
      failure = (await submitValues("", value)) ?? "";
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
    validators: {
      onBlur: createSectionCourseSchema,
      onSubmit: createSectionCourseSchema,
    },
  }));
  const isSubmitting = courseForm.useSelector((state) => state.isSubmitting);

  const blocked = $derived(data.sections.length === 0 || data.advisers.length === 0);
</script>

<svelte:head>
  <title>Add section course · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Connect one catalog course to a section and an adviser. All fields are required."
    title="Add section course"
  >
    {#snippet breadcrumb()}
      <Button href="/admin/section-courses" variant="ghost" class="min-h-11 w-fit -ml-3">Back to section courses</Button>
    {/snippet}
  </PageHeader>

  {#if data.sections.length === 0}
    <Banner description="No sections are open in the active term." tone="warning" />
  {/if}
  {#if data.advisers.length === 0}
    <Banner description="No adviser accounts are active." tone="warning" />
  {/if}

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="post"
    novalidate
    {@attach rememberForm}
    onsubmit={(event) => {
      event.preventDefault();
      if (!isSubmitting.current) {
        void courseForm.handleSubmit();
      }
    }}
  >
    <div class="grid min-w-0 max-w-[40rem] content-start gap-8">
      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Placement</h2></header>
        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <courseForm.Field name="sectionId">
            {#snippet children(field)}
              {@const errors = initial?.errors?.sectionId ?? fieldMessages(field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="sectionId">Section</Field.Label>
                <NativeSelect
                  aria-describedby={errors.length ? "sectionId-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="w-full"
                  id="sectionId"
                  name={field.name}
                  onblur={field.handleBlur}
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <option value="">Select a section</option>
                  {#each data.sections as section (section.id)}
                    <option value={section.id}>
                      {section.code.toUpperCase()} · {section.programCode.toUpperCase()} · {section.termCode.toUpperCase()}
                    </option>
                  {/each}
                </NativeSelect>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="sectionId-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </courseForm.Field>

          <courseForm.Field name="courseCode">
            {#snippet children(field)}
              {@const errors = initial?.errors?.courseCode ?? fieldMessages(field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="courseCode">Course</Field.Label>
                <NativeSelect
                  aria-describedby={errors.length ? "courseCode-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="w-full"
                  id="courseCode"
                  name={field.name}
                  onblur={field.handleBlur}
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <option value="">Select a course</option>
                  {#each data.catalog.programs as program (program.code)}
                    <optgroup label={`${program.code.toUpperCase()} · ${program.name}`}>
                      {#each data.catalog.courses.filter((course) => course.programCode === program.code) as course (course.code)}
                        <option value={course.code}>{course.code} · {course.name}</option>
                      {/each}
                    </optgroup>
                  {/each}
                </NativeSelect>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="courseCode-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </courseForm.Field>
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Adviser</h2></header>
        <div class="mt-4">
          <courseForm.Field name="adviserId">
            {#snippet children(field)}
              {@const errors = initial?.errors?.adviserId ?? fieldMessages(field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="adviserId">Adviser</Field.Label>
                <NativeSelect
                  aria-describedby={errors.length ? "adviserId-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="w-full"
                  id="adviserId"
                  name={field.name}
                  onblur={field.handleBlur}
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <option value="">Select an adviser</option>
                  {#each data.advisers as adviser (adviser.id)}
                    <option value={adviser.id}>{adviser.name} · {adviser.email}</option>
                  {/each}
                </NativeSelect>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="adviserId-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </courseForm.Field>
        </div>
      </section>

      <p class="text-sm text-muted-foreground">The course appears on the section after you save.</p>

      <FormActions>
        <Button href="/admin/section-courses" variant="secondary">Cancel</Button>
        <LoadingButton disabled={blocked || isSubmitting.current} loading={isSubmitting.current} loadingLabel="Adding section course" type="submit">
          Add section course
        </LoadingButton>
      </FormActions>
    </div>

    <aside class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <h2 class="text-xl font-semibold">Before you start</h2>
      <ol class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li><span class="font-semibold text-foreground">1.</span> Open the section in the active term.</li>
        <li><span class="font-semibold text-foreground">2.</span> Pick the OJT course from the catalog.</li>
        <li><span class="font-semibold text-foreground">3.</span> Pick the adviser from the active list.</li>
      </ol>
    </aside>
  </form>

  {#if failure}
    <p class="text-sm text-destructive" role="alert">{failure}</p>
  {/if}
</div>
