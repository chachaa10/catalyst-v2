<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import { studentYearLevels } from "@catalyst-v2/core/students/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import { formatStatus } from "#lib/admin/format.ts";
  import {
    Banner,
    FormActions,
    LoadingButton,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js";
  import { studentDraftSchema } from "@/routes/admin/students/new/schema.js";

  import { postAction } from "@/routes/admin/terms/form-action.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const student = $derived(data.student);

  type Values = typeof data.values;

  interface FormError<V> {
    readonly error?: string | null;
    readonly errors?: Record<string, string[] | undefined>;
    readonly message?: string;
    readonly values: V;
  }

  const valuesSchema = z.object({
    email: z.string(),
    extensionName: z.string(),
    firstName: z.string(),
    middleName: z.string(),
    programId: z.string(),
    sectionCourseId: z.string(),
    studentId: z.string(),
    surname: z.string(),
    yearLevel: z.string(),
  });

  const formErrorSchema = z.looseObject({
    error: z.string().nullish().optional(),
    errors: z.record(z.string(), z.array(z.string()).optional()).optional(),
    message: z.string().optional(),
    values: valuesSchema,
  });

  const isFormWithValues = (value: unknown): value is FormError<Values> =>
    formErrorSchema.safeParse(value).success;

  const actionFeedbackSchema = z.looseObject({
    error: z.string().min(1).optional(),
    message: z.string().min(1).optional(),
  });

  const submitValues = async (action: string, values: Values) => {
    const result = await postAction(action, values, true);

    if (!result) {
      return "Could not save. Reopen the page and try again.";
    }

    if (result.type === "failure" || result.type === "error") {
      const sent = result.type === "failure" ? result.data : undefined;
      const parsed = actionFeedbackSchema.safeParse(sent ?? {});

      if (parsed.success) {
        if (parsed.data.error) {
          return parsed.data.error;
        }

        if (parsed.data.message) {
          return parsed.data.message;
        }
      }

      return "Could not save. Try again.";
    }

    return null;
  };

  const initial = untrack(() => (isFormWithValues(form) ? form : null));
  let updateError = $state(initial?.error ?? "");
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
      updateError = (await submitValues("", value)) ?? "";
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
    validators: { onBlur: studentDraftSchema, onSubmit: studentDraftSchema },
  }));

  const isSubmitting = studentForm.useSelector((state) => state.isSubmitting);

  let saved = $state(false);

  const clearSaved = () => {
    saved = false;
  };

  $effect(() => {
    if (!saved) {
      return;
    }

    const timer = setTimeout(() => {
      saved = false;
    }, 3000);

    return () => {
      clearTimeout(timer);
    };
  });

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

  const currentSection = $derived(
    data.options.sectionCourses.find(
      (course) => course.id === studentValues.current.sectionCourseId
    )
  );

  const suffixes = new Map([
    [1, "st"],
    [2, "nd"],
    [3, "rd"],
  ]);

  const yearLabel = (year: number) => `${year}${suffixes.get(year) ?? "th"} Year`;

  const programLabel = (programId: string) => {
    const program = data.options.programs.find((row) => row.id === programId);

    return program ? `${program.code.toUpperCase()} · ${program.name}` : programId;
  };

  const accountTone = (state: string) => {
    if (state === "active") {
      return "success";
    }

    if (state === "deactivated") {
      return "danger";
    }

    return "attention";
  };

  const accountLabel = $derived(
    student.accountState === "none" ? "No account" : formatStatus(student.accountState)
  );

  const accountNote = $derived.by(() => {
    if (student.accountState === "active") {
      return "The account can sign in.";
    }

    if (student.accountState === "deactivated") {
      return "The account cannot sign in. Restore it from the staff list.";
    }

    return "The student has no sign-in account. Create it from the student list.";
  });

  const messageTextSchema = z.string();
  const messageObjectSchema = z.looseObject({ message: z.string() });

  const messages = (name: keyof Values, current: readonly unknown[]) => {
    const server = initial?.errors?.[name];

    if (server && server.length > 0) {
      return server;
    }

    return current.flatMap((entry) => {
      const text = messageTextSchema.safeParse(entry);

      if (text.success) {
        return [text.data];
      }

      const structured = messageObjectSchema.safeParse(entry);

      return structured.success ? [structured.data.message] : [];
    });
  };
</script>

<svelte:head>
  <title>{student.name} · Catalyst</title>
</svelte:head>

<div class="grid gap-6">
  <PageHeader
    title={student.name}
    description={`${student.studentId} / ${student.programCode}. Update the student record and the enrollment. All fields are required unless marked optional.`}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/students" variant="ghost" class="min-h-11 w-fit -ml-3">
        <ArrowLeft class="size-4" aria-hidden="true" /> Back to students
      </Button>
    {/snippet}
    {#snippet actions()}
      <StatusBadge label={accountLabel} tone={accountTone(student.accountState)} />
    {/snippet}
  </PageHeader>

  <ActionFeedback
    message={updateError}
    notice={form && "notice" in form ? form.notice : null}
  />

  {#if !data.canUpdate}
    <Banner description="You cannot change this record. Ask an admin for the student update grant." tone="info" />
  {:else}
    <form
      class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
      method="post"
      novalidate
      onchange={clearSaved}
      oninput={clearSaved}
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
                      <NativeSelectOption value={course.id}>{course.sectionCode} {course.courseCode} · {yearLabel(course.yearLevel)}</NativeSelectOption>
                    {/each}
                  </NativeSelect>
                  {#if errors.length}<Field.Error errors={errors.map((message) => ({ message }))} />{/if}
                </Field.Field>
              {/snippet}
            </studentForm.Field>
          </div>
        </section>

        <FormActions>
          <Button class="h-10" href="/admin/students" variant="secondary">Cancel</Button>
          <LoadingButton class="h-10" disabled={isSubmitting.current} loading={isSubmitting.current} loadingLabel="Saving changes" type="submit">
            Save changes
          </LoadingButton>
          {#if saved}<p class="text-sm font-medium text-success-ink" role="status">Saved.</p>{/if}
        </FormActions>
      </div>

      <aside class="grid min-w-0 content-start gap-6">
        <section class="grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
          <h2 class="text-xl font-semibold">Account</h2>
          <p class="text-sm leading-6 text-muted-foreground">{accountNote}</p>
        </section>
        <section class="grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
          <h2 class="text-xl font-semibold">Record</h2>
          <dl class="grid gap-3 text-sm">
            <div class="flex items-start justify-between gap-4">
              <dt class="text-muted-foreground">Student ID</dt>
              <dd class="text-right font-medium">{studentValues.current.studentId || "Not set"}</dd>
            </div>
            <div class="flex items-start justify-between gap-4">
              <dt class="text-muted-foreground">Program</dt>
              <dd class="text-right font-medium">
                {studentValues.current.programId ? programLabel(studentValues.current.programId) : "Not set"}
              </dd>
            </div>
            <div class="flex items-start justify-between gap-4">
              <dt class="text-muted-foreground">Section course</dt>
              <dd class="text-right font-medium">
                {currentSection ? `${currentSection.sectionCode} ${currentSection.courseCode}` : "Not set"}
              </dd>
            </div>
          </dl>
        </section>
      </aside>
    </form>
  {/if}
</div>
