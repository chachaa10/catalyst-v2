<script lang="ts">
  import { studentYearLevels } from "@catalyst-v2/core/students/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { Schema } from "effect";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import {
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js";

  import { fieldMessages, postAction } from "@/routes/admin/terms/form-action.js";
  import { studentDraftSchema } from "./schema.js";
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

  const isText = (value: unknown): value is string =>
    Schema.is(Schema.String)(value);

  const isTextRecord = (value: unknown): value is Record<string, string> =>
    Schema.is(Schema.Record(Schema.String, Schema.String))(value);

  const isFormError = (value: unknown): value is FormError<Values> =>
    Schema.is(Schema.Record(Schema.String, Schema.Unknown))(value) &&
    "values" in value &&
    isTextRecord(value["values"]) &&
    (!("error" in value) || value["error"] === null || isText(value["error"]));

  const initial = untrack(() =>
    form && isFormError(form) ? form : null
  );

  let failure = $state(initial?.error ?? "");
  let formElement: HTMLFormElement | undefined;

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const studentForm = createForm(() => ({
    defaultValues: initial?.values ?? data.values,
    onSubmit: async ({ value }) => {
      failure = (await submitValues("", value)) ?? "";
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
    validators: { onBlur: studentDraftSchema, onSubmit: studentDraftSchema },
  }));

  const isSubmitting = studentForm.useSelector((state) => state.isSubmitting);
  const studentValues = studentForm.useSelector((state) => state.values);

  const sections = $derived(
    data.options.sectionCourses.filter(
      (course) =>
        course.programId === studentValues.current.programId &&
        course.yearLevel === Number(studentValues.current.yearLevel)
    )
  );

  const clearSectionCourse = () => {
    studentForm.setFieldValue("sectionCourseId", "");
  };

  const suffixes = {
    1: "st",
    2: "nd",
    3: "rd",
  } as const satisfies Partial<Record<number, string>>;

  const suffixOf = (year: number) => {
    if (year === 1) {
      return suffixes[1];
    }

    if (year === 2) {
      return suffixes[2];
    }

    if (year === 3) {
      return suffixes[3];
    }

    return null;
  };

  const yearLabel = (year: number) => `${year}${suffixOf(year) ?? "th"} Year`;

  const programLabel = (programId: string) => {
    const program = data.options.programs.find((row) => row.id === programId);

    return program ? `${program.code.toUpperCase()} · ${program.name}` : programId;
  };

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
  <title>Create a student · Catalyst</title>
</svelte:head>

<div class="grid gap-6">
  <PageHeader
    description="Write the student record and the enrollment. All fields are required unless marked optional."
    title="Create a student"
  >
    {#snippet breadcrumb()}
      <Button href="/admin/students" variant="ghost" class="min-h-11 w-fit -ml-3">Back to students</Button>
    {/snippet}
  </PageHeader>

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="post"
    novalidate
    {@attach rememberForm}
    onsubmit={(event) => {
      event.preventDefault();
      if (!isSubmitting.current) {
        void studentForm.handleSubmit();
      }
    }}
  >
    <div class="grid min-w-0 content-start gap-8">
      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Student</h2></header>
        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <studentForm.Field name="studentId">
            {#snippet children(field)}
              {@const errors = messages("studentId", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="studentId">Student ID</Field.Label>
                <Input aria-invalid={errors.length ? true : undefined} autocomplete="off" id="studentId" inputmode="numeric" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value} />
                {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
              </Field.Field>
            {/snippet}
          </studentForm.Field>
          <studentForm.Field name="email">
            {#snippet children(field)}
              {@const errors = messages("email", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="email">Email</Field.Label>
                <Input aria-invalid={errors.length ? true : undefined} autocomplete="email" id="email" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} type="email" value={field.state.value} />
                {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
              </Field.Field>
            {/snippet}
          </studentForm.Field>
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Name</h2></header>
        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <studentForm.Field name="firstName">
            {#snippet children(field)}
              {@const errors = messages("firstName", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="firstName">First name</Field.Label>
                <Input aria-invalid={errors.length ? true : undefined} autocomplete="given-name" id="firstName" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value} />
                {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
              </Field.Field>
            {/snippet}
          </studentForm.Field>
          <studentForm.Field name="middleName">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="middleName">Middle name (optional)</Field.Label>
                <Input autocomplete="additional-name" id="middleName" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value} />
              </Field.Field>
            {/snippet}
          </studentForm.Field>
          <studentForm.Field name="surname">
            {#snippet children(field)}
              {@const errors = messages("surname", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="surname">Surname</Field.Label>
                <Input aria-invalid={errors.length ? true : undefined} autocomplete="family-name" id="surname" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value} />
                {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
              </Field.Field>
            {/snippet}
          </studentForm.Field>
          <studentForm.Field name="extensionName">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="extensionName">Name extension (optional)</Field.Label>
                <Input autocomplete="honorific-suffix" id="extensionName" name={field.name} onblur={field.handleBlur} oninput={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value} />
                <Field.Description>For example Jr., or III.</Field.Description>
              </Field.Field>
            {/snippet}
          </studentForm.Field>
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Enrollment</h2></header>
        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <studentForm.Field name="yearLevel">
            {#snippet children(field)}
              {@const errors = messages("yearLevel", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="yearLevel">Year level</Field.Label>
                <NativeSelect aria-invalid={errors.length ? true : undefined} id="yearLevel" name={field.name} onblur={field.handleBlur} onchange={(event) => {
                    field.handleChange(event.currentTarget.value);
                    clearSectionCourse();
                  }} value={field.state.value}>
                  <option value="">Choose the year</option>
                  {#each studentYearLevels as year (year)}
                    <option value={String(year)}>{yearLabel(year)}</option>
                  {/each}
                </NativeSelect>
                {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
              </Field.Field>
            {/snippet}
          </studentForm.Field>
          <studentForm.Field name="programId">
            {#snippet children(field)}
              {@const errors = messages("programId", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="programId">Program</Field.Label>
                <NativeSelect aria-invalid={errors.length ? true : undefined} id="programId" name={field.name} onblur={field.handleBlur} onchange={(event) => {
                    field.handleChange(event.currentTarget.value);
                    clearSectionCourse();
                  }} value={field.state.value}>
                  <option value="">Choose the program</option>
                  {#each data.options.programs as program (program.id)}
                    <option value={program.id}>{programLabel(program.id)}</option>
                  {/each}
                </NativeSelect>
                {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
              </Field.Field>
            {/snippet}
          </studentForm.Field>
          <studentForm.Field name="sectionCourseId">
            {#snippet children(field)}
              {@const errors = messages("sectionCourseId", field.state.meta.errors)}
              <Field.Field class="sm:col-span-2" data-invalid={errors.length ? true : undefined}>
                <Field.Label for="sectionCourseId">Section course</Field.Label>
                <NativeSelect aria-invalid={errors.length ? true : undefined} id="sectionCourseId" name={field.name} onblur={field.handleBlur} onchange={(event) => field.handleChange(event.currentTarget.value)} value={field.state.value}>
                  
                  <NativeSelectOption value="">Choose the section course</NativeSelectOption>
                  {#each sections as course (course.id)}
                    <NativeSelectOption value={course.id}>
                      {course.sectionCode} {course.courseCode} · {yearLabel(course.yearLevel)}
                    </NativeSelectOption>
                  {/each}
                </NativeSelect>
                {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
              </Field.Field>
            {/snippet}
          </studentForm.Field>
        </div>
      </section>

      <FormActions>
        <Button href="/admin/students" variant="secondary">Cancel</Button>
        <LoadingButton disabled={isSubmitting.current} loading={isSubmitting.current} loadingLabel="Creating student" type="submit">
          Create student
        </LoadingButton>
      </FormActions>
    </div>

    <aside class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <h2 class="text-xl font-semibold">Before you start</h2>
      <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li>The student ID comes from the registrar list.</li>
        <li>The email is the school email that the student checks.</li>
        <li>The section course sets the program, year, and OJT course.</li>
        <li>The sign-in account is created from the student list.</li>
      </ul>
    </aside>
  </form>

  {#if failure}
    <p class="text-sm text-destructive" role="alert">{failure}</p>
  {/if}
</div>
