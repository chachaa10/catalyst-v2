<script lang="ts">
  import { studentFormSchema, studentYearLevels } from "@catalyst-v2/core/students/contract"
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import { fieldErrors } from "#lib/form-errors.ts"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, {
      validationMethod: "onblur",
      validators: zod4Client(studentFormSchema),
    })
  )
  const { form, enhance, message, errors, submitting } = superform

  const sections = $derived(
    data.options.sectionCourses.filter(
      (course) => course.programId === $form.programId
    )
  )

  const suffixes: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" }

  const yearLabel = (year: number) =>
    `${year}${suffixes[year] ?? "th"} Year`

  const programLabel = (programId: string) => {
    const program = data.options.programs.find((row) => row.id === programId)
    return program ? `${program.code.toUpperCase()} · ${program.name}` : programId
  }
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
      <Button href="/admin/students" variant="ghost" class="min-h-11 w-fit -ml-3">
        Back to students
      </Button>
    {/snippet}
  </PageHeader>

  <ActionFeedback message={$message} />

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="post"
    novalidate
    use:enhance
  >
    <div class="grid min-w-0 content-start gap-8">
      <fieldset class="min-w-0">
        <legend class="text-xl font-semibold text-foreground">Student</legend>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <Field.Field data-invalid={$errors.studentId ? true : undefined}>
            <Field.Label for="studentId">Student ID</Field.Label>
            <Input
              aria-invalid={$errors.studentId ? true : undefined}
              autocomplete="off"
              bind:value={$form.studentId}
              id="studentId"
              inputmode="numeric"
              name="studentId"
            />
            <Field.Description>Eight digits from the registrar list.</Field.Description>
            <Field.Error errors={fieldErrors($errors.studentId)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.email ? true : undefined}>
            <Field.Label for="email">Email</Field.Label>
            <Input
              aria-invalid={$errors.email ? true : undefined}
              autocomplete="email"
              bind:value={$form.email}
              id="email"
              name="email"
              type="email"
            />
            <Field.Error errors={fieldErrors($errors.email)} />
          </Field.Field>
        </div>
      </fieldset>

      <fieldset class="min-w-0">
        <legend class="text-xl font-semibold text-foreground">Name</legend>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <Field.Field data-invalid={$errors.firstName ? true : undefined}>
            <Field.Label for="firstName">First name</Field.Label>
            <Input
              aria-invalid={$errors.firstName ? true : undefined}
              autocomplete="given-name"
              bind:value={$form.firstName}
              id="firstName"
              name="firstName"
            />
            <Field.Error errors={fieldErrors($errors.firstName)} />
          </Field.Field>

          <Field.Field>
            <Field.Label for="middleName">Middle name (optional)</Field.Label>
            <Input
              autocomplete="additional-name"
              bind:value={$form.middleName}
              id="middleName"
              name="middleName"
            />
            <Field.Error errors={fieldErrors($errors.middleName)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.surname ? true : undefined}>
            <Field.Label for="surname">Surname</Field.Label>
            <Input
              aria-invalid={$errors.surname ? true : undefined}
              autocomplete="family-name"
              bind:value={$form.surname}
              id="surname"
              name="surname"
            />
            <Field.Error errors={fieldErrors($errors.surname)} />
          </Field.Field>

          <Field.Field>
            <Field.Label for="extensionName">Name extension (optional)</Field.Label>
            <Input
              autocomplete="honorific-suffix"
              bind:value={$form.extensionName}
              id="extensionName"
              name="extensionName"
            />
            <Field.Description>For example Jr., or III.</Field.Description>
            <Field.Error errors={fieldErrors($errors.extensionName)} />
          </Field.Field>
        </div>
      </fieldset>

      <fieldset class="min-w-0">
        <legend class="text-xl font-semibold text-foreground">Enrollment</legend>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <Field.Field data-invalid={$errors.yearLevel ? true : undefined}>
            <Field.Label for="yearLevel">Year level</Field.Label>
            <NativeSelect
              aria-invalid={$errors.yearLevel ? true : undefined}
              bind:value={$form.yearLevel}
              id="yearLevel"
              name="yearLevel"
            >
              {#each studentYearLevels as year (year)}
                <option value={year}>{yearLabel(year)}</option>
              {/each}
            </NativeSelect>
            <Field.Description>
              The year must match the program OJT year.
            </Field.Description>
            <Field.Error errors={fieldErrors($errors.yearLevel)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.programId ? true : undefined}>
            <Field.Label for="programId">Program</Field.Label>
            <NativeSelect
              aria-invalid={$errors.programId ? true : undefined}
              bind:value={$form.programId}
              id="programId"
              name="programId"
            >
              <option value="">Choose the program</option>
              {#each data.options.programs as program (program.id)}
                <option value={program.id}>{programLabel(program.id)}</option>
              {/each}
            </NativeSelect>
            <Field.Error errors={fieldErrors($errors.programId)} />
          </Field.Field>

          <Field.Field
            class="sm:col-span-2"
            data-invalid={$errors.sectionCourseId ? true : undefined}
          >
            <Field.Label for="sectionCourseId">Section course</Field.Label>
            <NativeSelect
              aria-invalid={$errors.sectionCourseId ? true : undefined}
              bind:value={$form.sectionCourseId}
              id="sectionCourseId"
              name="sectionCourseId"
            >
              <option value="">Choose the section course</option>
              {#each sections as course (course.id)}
                <option value={course.id}>
                  {course.sectionCode} {course.courseCode} · {yearLabel(
                    course.yearLevel
                  )}
                </option>
              {/each}
            </NativeSelect>
            <Field.Description>
              The save writes the enrollment for this section course.
            </Field.Description>
            <Field.Error errors={fieldErrors($errors.sectionCourseId)} />
          </Field.Field>
        </div>
      </fieldset>

      <FormActions>
        <Button href="/admin/students" variant="secondary">Cancel</Button>
        <LoadingButton
          loading={$submitting}
          loadingLabel="Creating student"
          type="submit"
        >
          Create student
        </LoadingButton>
      </FormActions>
    </div>

    <aside class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
      <h2 class="text-xl font-semibold text-foreground">Before you start</h2>
      <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li>The student ID comes from the registrar list.</li>
        <li>The email is the school email that the student checks.</li>
        <li>The section course sets the program, year, and OJT course.</li>
        <li>The sign-in account is created from the student list.</li>
      </ul>
    </aside>
  </form>
</div>
