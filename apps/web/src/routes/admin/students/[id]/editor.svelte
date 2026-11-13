<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Input } from "#lib/components/ui/input/index.js"
  import Notice from "#lib/ui/notice.svelte"

  import Button from "#lib/ui/button.svelte"
  import { selectClass } from "#lib/ui/controls.ts"
  import { updateStudentSchema } from "./schema.js"
  import type { PageData } from "./$types"

  interface EditorProps {
    student: PageData["student"]
    programs: PageData["options"]["programs"]
    updateForm: PageData["updateForm"]
  }
  let { student, programs, updateForm }: EditorProps = $props()
  const updateSuper = superForm(updateForm, { validators: zod4Client(updateStudentSchema) })

  const { form: updateData, enhance: updateEnhance, message: updateMessage, errors, constraints } = updateSuper
</script>

{#if $updateMessage}
    <Notice tone="error">{$updateMessage}</Notice>
  {/if}

  <form method="post" action="?/update" use:updateEnhance class="mt-4 space-y-3">
    <div class="grid gap-3 sm:grid-cols-2">
      <Field.Field data-invalid={$errors.firstName ? true : undefined}>
        <Field.Label for="firstName">First name</Field.Label>
        <Input
          id="firstName"
          name="firstName"
          aria-invalid={$errors.firstName ? true : undefined}
          {...$constraints.firstName}
          bind:value={$updateData.firstName}

          autocomplete="off"
        />

        <Field.Error errors={fieldErrors($errors.firstName)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.middleName ? true : undefined}>
        <Field.Label for="middleName">Middle name</Field.Label>
        <Input
          id="middleName"
          name="middleName"
          aria-invalid={$errors.middleName ? true : undefined}
          {...$constraints.middleName}
          bind:value={$updateData.middleName}

          autocomplete="off"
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
          bind:value={$updateData.lastName}

          autocomplete="off"
        />

        <Field.Error errors={fieldErrors($errors.lastName)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.extensionName ? true : undefined}>
        <Field.Label for="extensionName">Extension</Field.Label>
        <Input
          id="extensionName"
          name="extensionName"
          aria-invalid={$errors.extensionName ? true : undefined}
          {...$constraints.extensionName}
          bind:value={$updateData.extensionName}

          autocomplete="off"
        />

        <Field.Error errors={fieldErrors($errors.extensionName)} />
      </Field.Field>
    </div>

    <Field.Field data-invalid={$errors.email ? true : undefined}>
      <Field.Label for="email">Email</Field.Label>
      <Input
        id="email"
        name="email"
        aria-invalid={$errors.email ? true : undefined}
        {...$constraints.email}
        type="email"
        bind:value={$updateData.email}

        autocomplete="off"
      />

      <Field.Error errors={fieldErrors($errors.email)} />
    </Field.Field>

    <div class="grid gap-3 sm:grid-cols-2">
      <Field.Field data-invalid={$errors.program ? true : undefined}>
        <Field.Label for="program">Program</Field.Label>
        <select
          id="program"
          name="program"
          aria-invalid={$errors.program ? true : undefined}

          {...$constraints.program}

          bind:value={$updateData.program}

          class={selectClass}
        >
          <option value="">Select a program</option>

          {#each programs as program (program.code)}
            <option value={program.code}>
            {program.code.toUpperCase()}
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

          {...$constraints.yearLevel}

          bind:value={$updateData.yearLevel}

          class={selectClass}
        >
          {#each [3, 4] as year (year)}
            <option value={year}>{year}</option>
          {/each}
        </select>

        <Field.Description>
          Only 3rd and 4th year can start OJT.
        </Field.Description>

        <Field.Error errors={fieldErrors($errors.yearLevel)} />
      </Field.Field>
    </div>

    <Button type="submit" size="sm">Save record</Button>
  </form>
