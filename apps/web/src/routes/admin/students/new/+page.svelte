<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Input } from "#lib/components/ui/input/index.js"

  import Button from "#lib/ui/button.svelte"
  import { selectClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  import type { PageProps } from "./$types"
  import { createStudentSchema } from "./schema.js"

  let { data }: PageProps = $props()

  const superform = superForm(data.form, { validators: zod4Client(createStudentSchema) })
  const { form: formData, enhance, message, errors, constraints } = superform
</script>

<div class="space-y-6">
  <PageHeader
    icon="graduation-cap"
    accent="plum"
    title="Create student"
    description="Add one student record and sign-in account."
  />

  {#if $message}
    <Notice tone="error" class="max-w-[1040px]">{$message}</Notice>
  {/if}

  <Notice tone="info" class="max-w-[1040px]">
    The system generates a temporary password. The system emails the details to the new user.
  </Notice>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,720px)_280px]">
    <Panel padding="lg">
      <form method="post" use:enhance>
        <fieldset class="space-y-4">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Identity
          </legend>

          <div class="grid gap-4 sm:grid-cols-3">
            <Field.Field data-invalid={$errors.firstName ? true : undefined}>
              <Field.Label for="firstName">First name</Field.Label>

              <Input
                id="firstName"
                name="firstName"
                aria-invalid={$errors.firstName ? true : undefined}
                {...$constraints.firstName}
                bind:value={$formData.firstName}
                autocomplete="given-name"
              />

              <Field.Error errors={fieldErrors($errors.firstName)} />
            </Field.Field>

            <Field.Field data-invalid={$errors.middleName ? true : undefined}>
              <div class="flex items-baseline gap-2">
                <Field.Label for="middleName">Middle name</Field.Label>

                <span class="text-xs text-muted-foreground">Optional</span>
              </div>

              <Input
                id="middleName"
                name="middleName"
                aria-invalid={$errors.middleName ? true : undefined}
                {...$constraints.middleName}
                bind:value={$formData.middleName}
                autocomplete="additional-name"
              />

              <Field.Error errors={fieldErrors($errors.middleName)} />
            </Field.Field>

            <Field.Field data-invalid={$errors.lastName ? true : undefined}>
              <Field.Label for="lastName">Last name</Field.Label>

              <Input
                id="lastName"
                name="lastName"
                aria-invalid={$errors.lastName ? true : undefined}
                {...$constraints.lastName}
                bind:value={$formData.lastName}
                autocomplete="family-name"
              />

              <Field.Error errors={fieldErrors($errors.lastName)} />
            </Field.Field>
          </div>

          <Field.Field data-invalid={$errors.extensionName ? true : undefined}>
            <div class="flex items-baseline gap-2">
              <Field.Label for="extensionName">Name extension</Field.Label>

              <span class="text-xs text-muted-foreground">Optional</span>
            </div>

            <Input
              id="extensionName"
              name="extensionName"
              aria-invalid={$errors.extensionName ? true : undefined}
              {...$constraints.extensionName}
              bind:value={$formData.extensionName}
              placeholder="Jr, Sr, III"
            />

            <Field.Error errors={fieldErrors($errors.extensionName)} />
          </Field.Field>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Academic record
          </legend>

          <Field.Field data-invalid={$errors.studentId ? true : undefined}>
            <Field.Label for="studentId">Student ID</Field.Label>

            <Input
              id="studentId"
              name="studentId"
              aria-invalid={$errors.studentId ? true : undefined}
              {...$constraints.studentId}
              bind:value={$formData.studentId}
              placeholder="12341234"
              inputmode="numeric"
              maxlength={8}
            />

            <Field.Description>
              Use exactly 8 digits. For example, 12341234.
            </Field.Description>

            <Field.Error errors={fieldErrors($errors.studentId)} />
          </Field.Field>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field.Field data-invalid={$errors.program ? true : undefined}>
              <Field.Label for="program">Program</Field.Label>

              <select
                id="program"
                name="program"
                aria-invalid={$errors.program ? true : undefined}
                bind:value={$formData.program}
                class={selectClass}
                required
              >
                <option value="">Select a program</option>

                {#each data.options.programs as program (program.code)}
                  <option value={program.code}>
                  {program.code.toUpperCase()} · {program.name}
                  </option>
                {/each}
              </select>

              <Field.Error errors={fieldErrors($errors.program)} />
            </Field.Field>

            <Field.Field data-invalid={$errors.yearLevel ? true : undefined}>
              <Field.Label for="yearLevel">Year level</Field.Label>

              <select
                id="yearLevel"
                name="yearLevel"
                aria-invalid={$errors.yearLevel ? true : undefined}
                bind:value={$formData.yearLevel}
                class={selectClass}
                required
              >
                <option value="">Select a year</option>

                <option value="3">3rd Year</option>

                <option value="4">4th Year</option>
              </select>

              <Field.Description>
                Only 3rd and 4th year can start OJT.
              </Field.Description>

              <Field.Error errors={fieldErrors($errors.yearLevel)} />
            </Field.Field>
          </div>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Account
          </legend>

          <Field.Field data-invalid={$errors.email ? true : undefined}>
            <Field.Label for="email">Email address</Field.Label>

            <Input
              id="email"
              name="email"
              aria-invalid={$errors.email ? true : undefined}
              {...$constraints.email}
              bind:value={$formData.email}
              type="email"
              autocomplete="email"
            />

            <Field.Error errors={fieldErrors($errors.email)} />
          </Field.Field>
        </fieldset>

        <div
          class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6"
        >
          <p class="text-sm text-muted-foreground">
            The new user signs in with the emailed password and must change it.
          </p>

          <div class="flex flex-wrap items-center gap-3">
            <Button href="/admin/students" variant="secondary">Cancel</Button>

            <Button type="submit">Create student</Button>
          </div>
        </div>
      </form>
    </Panel>

    <aside class="space-y-4">
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>

        <ul class="mt-4 space-y-4 text-sm leading-6 text-muted-foreground">
          <li class="border-t border-border pt-4 first:border-0 first:pt-0">
            Student IDs use 8 digits from the registrar list.
          </li>

          <li class="border-t border-border pt-4">
            The program controls the student role scope.
          </li>

          <li class="border-t border-border pt-4">
            Section enrollment is assigned after the account exists.
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</div>
