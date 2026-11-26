<script lang="ts">
  import { studentFormSchema, studentYearLevels } from "@catalyst-v2/core/students/contract"
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { FormActions, LiveRegion, PageHeader } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { feedback } from "#lib/feedback/register.ts"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, { validators: zod4Client(studentFormSchema) })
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

<div class="space-y-6">
  <PageHeader
    title="Create a student"
    description="The nine fields write the record and the enrollment. The account comes from the batch action on the list."
  />

  {#if $message}
    <p class="text-sm text-destructive">
      {$message}
    </p>
    <LiveRegion message={$message} />
  {/if}

  <form
    novalidate
    method="post"
    use:enhance
    class="max-w-[840px] space-y-6 rounded-xl border border-border bg-card p-6"
  >
    <div class="grid gap-4 sm:grid-cols-2">
      <Field.Field data-invalid={$errors.studentId ? true : undefined}>
        <Field.Label for="studentId">Student ID</Field.Label>
        <Input
          id="studentId"
          name="studentId"
          inputmode="numeric"
          aria-invalid={$errors.studentId ? true : undefined}
          bind:value={$form.studentId}
          autocomplete="off"
        />
        <Field.Description>Eight digits from the registrar list.</Field.Description>
        <Field.Error errors={fieldErrors($errors.studentId)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.email ? true : undefined}>
        <Field.Label for="email">Email</Field.Label>
        <Input
          id="email"
          name="email"
          type="email"
          aria-invalid={$errors.email ? true : undefined}
          bind:value={$form.email}
          autocomplete="email"
        />
        <Field.Error errors={fieldErrors($errors.email)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.firstName ? true : undefined}>
        <Field.Label for="firstName">First name</Field.Label>
        <Input
          id="firstName"
          name="firstName"
          aria-invalid={$errors.firstName ? true : undefined}
          bind:value={$form.firstName}
          autocomplete="given-name"
        />
        <Field.Error errors={fieldErrors($errors.firstName)} />
      </Field.Field>

      <Field.Field>
        <Field.Label for="middleName">Middle name</Field.Label>
        <Input
          id="middleName"
          name="middleName"
          bind:value={$form.middleName}
          autocomplete="additional-name"
        />
        <Field.Error errors={fieldErrors($errors.middleName)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.surname ? true : undefined}>
        <Field.Label for="surname">Surname</Field.Label>
        <Input
          id="surname"
          name="surname"
          aria-invalid={$errors.surname ? true : undefined}
          bind:value={$form.surname}
          autocomplete="family-name"
        />
        <Field.Error errors={fieldErrors($errors.surname)} />
      </Field.Field>

      <Field.Field>
        <Field.Label for="extensionName">Name extension</Field.Label>
        <Input
          id="extensionName"
          name="extensionName"
          bind:value={$form.extensionName}
          autocomplete="honorific-suffix"
        />
        <Field.Description>For example Jr., or III.</Field.Description>
        <Field.Error errors={fieldErrors($errors.extensionName)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.yearLevel ? true : undefined}>
        <Field.Label for="yearLevel">Year level</Field.Label>
        <NativeSelect
          id="yearLevel"
          name="yearLevel"
          aria-invalid={$errors.yearLevel ? true : undefined}
          bind:value={$form.yearLevel}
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
          id="programId"
          name="programId"
          aria-invalid={$errors.programId ? true : undefined}
          bind:value={$form.programId}
        >
          <option value="">Choose the program</option>
          {#each data.options.programs as program (program.id)}
            <option value={program.id}>{programLabel(program.id)}</option>
          {/each}
        </NativeSelect>
        <Field.Error errors={fieldErrors($errors.programId)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.sectionCourseId ? true : undefined}>
        <Field.Label for="sectionCourseId">Section course</Field.Label>
        <NativeSelect
          id="sectionCourseId"
          name="sectionCourseId"
          aria-invalid={$errors.sectionCourseId ? true : undefined}
          bind:value={$form.sectionCourseId}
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

    <FormActions>
      <Button href="/admin/students" variant="secondary">Cancel</Button>
      <Button type="submit" disabled={$submitting}>
        {$submitting ? "Saving..." : feedback.saveStudent.action}
      </Button>
    </FormActions>
  </form>
</div>
