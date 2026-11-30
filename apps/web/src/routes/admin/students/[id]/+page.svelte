<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import { studentFormSchema, studentYearLevels } from "@catalyst-v2/core/students/contract"
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import { formatStatus } from "#lib/admin/format.ts"
  import {
    Banner,
    FormActions,
    LoadingButton,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { NativeSelect } from "#lib/components/ui/native-select/index.js"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import { fieldErrors } from "#lib/form-errors.ts"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const student = $derived(data.student)

  /** The page holds the saved record, so the save answers next to the form. */
  let saved = $state(false)

  const clearSaved = () => {
    saved = false
  }

  const superform = untrack(() =>
    superForm(data.form, {
      onResult: ({ result }) => {
        if (result.type === "success") {
          saved = true
        }
      },
      validationMethod: "onblur",
      validators: zod4Client(studentFormSchema),
    })
  )
  const { form: fields, enhance, message, errors, submitting } = superform

  /** The note clears after three seconds. An edit clears it sooner. */
  $effect(() => {
    if (!saved) {
      return
    }
    const timer = setTimeout(() => {
      saved = false
    }, 3000)
    return () => {
      clearTimeout(timer)
    }
  })

  const sections = $derived(
    data.options.sectionCourses.filter(
      (course) => course.programId === $fields.programId
    )
  )

  const currentSection = $derived(
    data.options.sectionCourses.find((course) => course.id === $fields.sectionCourseId)
  )

  const suffixes: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" }

  const yearLabel = (year: number) => `${year}${suffixes[year] ?? "th"} Year`

  const programLabel = (programId: string) => {
    const program = data.options.programs.find((row) => row.id === programId)
    return program ? `${program.code.toUpperCase()} · ${program.name}` : programId
  }

  const accountTone = (state: string) => {
    if (state === "active") {
      return "success" as const
    }
    if (state === "deactivated") {
      return "danger" as const
    }
    return "attention" as const
  }

  const accountLabel = $derived(
    student.accountState === "none"
      ? "No account"
      : formatStatus(student.accountState)
  )

  const accountNote = $derived.by(() => {
    if (student.accountState === "active") {
      return "The account can sign in."
    }
    if (student.accountState === "deactivated") {
      return "The account cannot sign in. Restore it from the staff list."
    }
    return "The student has no sign-in account. Create it from the student list."
  })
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
        <ArrowLeft class="size-4" aria-hidden="true" />
        Back to students
      </Button>
    {/snippet}
    {#snippet actions()}
      <StatusBadge
        label={accountLabel}
        tone={accountTone(student.accountState)}
      />
    {/snippet}
  </PageHeader>

  <ActionFeedback message={$message} />

  {#if !data.canUpdate}
    <Banner
      description="You cannot change this record. Ask an admin for the student update grant."
      tone="info"
    />
  {:else}
    <form
      class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
      method="post"
      novalidate
      onchange={clearSaved}
      oninput={clearSaved}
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
                bind:value={$fields.studentId}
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
                bind:value={$fields.email}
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
                bind:value={$fields.firstName}
                id="firstName"
                name="firstName"
              />
              <Field.Error errors={fieldErrors($errors.firstName)} />
            </Field.Field>

            <Field.Field>
              <Field.Label for="middleName">Middle name (optional)</Field.Label>
              <Input
                autocomplete="additional-name"
                bind:value={$fields.middleName}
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
                bind:value={$fields.surname}
                id="surname"
                name="surname"
              />
              <Field.Error errors={fieldErrors($errors.surname)} />
            </Field.Field>

            <Field.Field>
              <Field.Label for="extensionName">Name extension (optional)</Field.Label>
              <Input
                autocomplete="honorific-suffix"
                bind:value={$fields.extensionName}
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
                bind:value={$fields.yearLevel}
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
                bind:value={$fields.programId}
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
                bind:value={$fields.sectionCourseId}
                id="sectionCourseId"
                name="sectionCourseId"
              >
                <option value="">Choose the section course</option>
                {#each sections as course (course.id)}
                  <option value={course.id}>
                    {course.sectionCode} {course.courseCode} · {yearLabel(course.yearLevel)}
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
          <Button class="h-10" href="/admin/students" variant="secondary">Cancel</Button>
          <LoadingButton
            class="h-10"
            loading={$submitting}
            loadingLabel="Saving changes"
            type="submit"
          >
            Save changes
          </LoadingButton>
          {#if saved}
            <p class="text-sm font-medium text-success-ink" role="status">
              Saved.
            </p>
          {/if}
        </FormActions>
      </div>

      <aside class="grid min-w-0 content-start gap-6">
        <section class="grid content-start gap-3 first:border-t-0 border-t border-border pt-4">
          <h2 class="text-xl font-semibold text-foreground">Account</h2>
          <p class="text-sm leading-6 text-muted-foreground">{accountNote}</p>
        </section>

        <section class="grid content-start gap-3 first:border-t-0 border-t border-border pt-4">
          <h2 class="text-xl font-semibold text-foreground">Record</h2>
          <dl class="grid gap-3 text-sm">
            <div class="flex items-start justify-between gap-4">
              <dt class="text-muted-foreground">Student ID</dt>
              <dd class="text-right font-medium">{$fields.studentId || "Not set"}</dd>
            </div>
            <div class="flex items-start justify-between gap-4">
              <dt class="text-muted-foreground">Program</dt>
              <dd class="text-right font-medium">
                {$fields.programId ? programLabel($fields.programId) : "Not set"}
              </dd>
            </div>
            <div class="flex items-start justify-between gap-4">
              <dt class="text-muted-foreground">Section course</dt>
              <dd class="text-right font-medium">
                {currentSection
                  ? `${currentSection.sectionCode} ${currentSection.courseCode}`
                  : "Not set"}
              </dd>
            </div>
          </dl>
        </section>
      </aside>
    </form>
  {/if}
</div>
