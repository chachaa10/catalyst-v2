<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Input } from "#lib/components/ui/input/index.js"

  import { selectClass } from "#lib/ui/controls.ts"
  import { createAdviserSchema } from "./schema.js"
  import type { PageProps } from "./$types"

  import Button from "#lib/ui/button.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  let { data }: PageProps = $props()
  const superform = superForm(data.form, { validators: zod4Client(createAdviserSchema) })

  const { form: formData, enhance, message, errors, constraints } = superform
</script>

<div class="space-y-6">
  <PageHeader
    icon="users"
    accent="plum"
    title="Create adviser"
    description="Add one adviser and sign-in account."
  />

  {#if $message}
    <Notice tone="error" class="max-w-[1040px]">{$message}</Notice>
  {/if}

  <Notice tone="info" class="max-w-[1040px]">
    The system generates a temporary password.
  </Notice>

  <Notice tone="info" class="max-w-[1040px]">
    The system emails the details to the new user.
  </Notice>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,720px)_280px]">
    <Panel padding="lg">
      <form method="post" use:enhance>
        <fieldset class="space-y-4">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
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

              <span class="text-xs text-muted-foreground">Optional</span>

              <Field.Label for="middleName">Middle name</Field.Label>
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
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Assignment
          </legend>

          <Field.Field data-invalid={$errors.section ? true : undefined}>

            <Field.Description>
              This section scopes the adviser role.
            </Field.Description>

            <Field.Label for="section">Section</Field.Label>
            <select
              id="section"
              name="section"
              aria-invalid={$errors.section ? true : undefined}
              bind:value={$formData.section}
              class={selectClass}
            >
              <option value="">Select a section</option>

              {#each data.options.sections as section (section.id)}
                <option value={section.id}>
                {section.code} · {section.program}
                </option>
              {/each}
            </select>

            <Field.Error errors={fieldErrors($errors.section)} />
          </Field.Field>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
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
              autocomplete="email"
              inputmode="email"
            />

            <Field.Error errors={fieldErrors($errors.email)} />
          </Field.Field>
        </fieldset>

        <div class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          <p class="text-sm text-muted-foreground">
            The new user signs in with the temporary password.
          </p>

          <div class="flex flex-wrap items-center gap-3">
            <Button href="/admin/advisers" variant="secondary">Cancel</Button>

            <Button type="submit">Create adviser</Button>
          </div>
        </div>
      </form>
    </Panel>

    <aside>
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>

        <ul class="mt-4 space-y-4 text-sm leading-6 text-muted-foreground">
          <li class="border-t border-border pt-4 first:border-0 first:pt-0">
            The section must exist in the active term.
          </li>

          <li class="border-t border-border pt-4">
            An adviser can hold more than one section course.
          </li>

          <li class="border-t border-border pt-4">
            The system generates the password and emails it.
          </li>

          <li class="border-t border-border pt-4">
            The admin never sees the password.
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</div>
