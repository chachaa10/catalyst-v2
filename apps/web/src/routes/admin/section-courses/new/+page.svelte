<script lang="ts">
  import { createSectionCourseSchema } from "@catalyst-v2/core/academics/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";

  import { fieldMessages, postAction } from "@/routes/admin/terms/form-action.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  type Values = typeof data.values;

  interface FormError<V> {
    error: string | null;
    errors?: Partial<Record<keyof V, string[]>>;
    values?: V;
  }

  const submitFailureSchema = z.object({
    error: z.string().optional(),
    message: z.string().optional(),
  });

  const submitValues = async (action: string, values: Values) => {
    const result = await postAction(action, values, true);

    if (!result) {
      return "Could not save. Reopen the page and try again.";
    }

    if (result.type === "failure" || result.type === "error") {
      const failureData = result.type === "failure" ? result.data : undefined;
      const parsed = submitFailureSchema.safeParse(failureData);

      if (parsed.success) {
        if (parsed.data.error !== undefined && parsed.data.error !== "") {
          return parsed.data.error;
        }

        if (parsed.data.message !== undefined && parsed.data.message !== "") {
          return parsed.data.message;
        }
      }

      return "Could not save. Try again.";
    }

    return null;
  };

  const isFormError = (value: unknown): value is FormError<Values> =>
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    (typeof value.error === "string" || value.error === null) &&
    "values" in value &&
    value.values !== undefined;

  const initial = untrack(() => (isFormError(form) ? form : null));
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

  const runtimeValueSchema = z.union([
    z.string(),
    z.number(),
    z.bigint(),
    z.boolean(),
    z.null(),
    z.undefined(),
    z.array(z.union([z.string(), z.number(), z.bigint(), z.boolean()])),
  ]);

  type MessageInput = Parameters<typeof runtimeValueSchema.safeParse>[0];

  const messages = (name: keyof Values, errors: MessageInput) => {
    const server = initial?.errors?.[name];

    if (server && server.length > 0) {
      return server;
    }

    const parsed = runtimeValueSchema.safeParse(errors);

    return parsed.success ? fieldMessages(parsed.data) : [];
  };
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
              {@const errors = messages("sectionId", field.state.meta.errors)}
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
              {@const errors = messages("courseCode", field.state.meta.errors)}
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
              {@const errors = messages("adviserId", field.state.meta.errors)}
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
