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

  const { form: formData, enhance, message, errors, submitting } = superform
</script>

<div class="space-y-6">
  <PageHeader
    icon="users"
    accent="plum"
    title="Create adviser"
    description="Add an adviser and their sign-in account."
  />

  {#if $message}
    <Notice tone="error" class="max-w-[760px]">{$message}</Notice>
  {/if}

  <div class="grid items-start gap-8 lg:grid-cols-[minmax(0,760px)_minmax(0,280px)]">
    <Panel padding="lg">
      <form novalidate method="post" use:enhance>
        <section>
          <h2 class="text-sm font-semibold tracking-[0.01em] text-lcc-ink">
            Identity
          </h2>

          <div class="mt-4 grid gap-4 sm:grid-cols-3">
            <Field.Field data-invalid={$errors.firstName ? true : undefined}>
              <Field.Label for="firstName">First name</Field.Label>
              <Input
                id="firstName"
                name="firstName"
                aria-invalid={$errors.firstName ? true : undefined}
                bind:value={$formData.firstName}
                autocomplete="given-name"
              />

              <Field.Error errors={fieldErrors($errors.firstName)} />
            </Field.Field>

            <Field.Field data-invalid={$errors.middleName ? true : undefined}>
              <Field.Label for="middleName">
                Middle name
                <span class="font-normal text-muted-foreground">optional</span>
              </Field.Label>
              <Input
                id="middleName"
                name="middleName"
                aria-invalid={$errors.middleName ? true : undefined}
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
                bind:value={$formData.lastName}
                autocomplete="family-name"
              />

              <Field.Error errors={fieldErrors($errors.lastName)} />
            </Field.Field>
          </div>
        </section>

        <section class="mt-8 border-t border-lcc-line pt-6">
          <h2 class="text-sm font-semibold tracking-[0.01em] text-lcc-ink">
            Assignment
          </h2>

          <Field.Field class="mt-4" data-invalid={$errors.section ? true : undefined}>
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
                  {section.code.toUpperCase()} · {section.program.toUpperCase()}
                </option>
              {/each}
            </select>

            {#if fieldErrors($errors.section).length > 0}
              <Field.Error errors={fieldErrors($errors.section)} />
            {:else}
              <Field.Description>
                This section sets the scope of the adviser role.
              </Field.Description>
            {/if}
          </Field.Field>
        </section>

        <section class="mt-8 border-t border-lcc-line pt-6">
          <h2 class="text-sm font-semibold tracking-[0.01em] text-lcc-ink">
            Account
          </h2>

          <Field.Field class="mt-4" data-invalid={$errors.email ? true : undefined}>
            <Field.Label for="email">Email address</Field.Label>
            <Input
              id="email"
              name="email"
              aria-invalid={$errors.email ? true : undefined}
              bind:value={$formData.email}
              autocomplete="email"
              inputmode="email"
            />

            {#if fieldErrors($errors.email).length > 0}
              <Field.Error errors={fieldErrors($errors.email)} />
            {:else}
              <Field.Description>
                The system emails a temporary password to this address.
              </Field.Description>
            {/if}
          </Field.Field>
        </section>

        <div class="mt-8 flex flex-wrap items-center justify-end gap-3 border-t border-lcc-line pt-6">
          <Button href="/admin/advisers" variant="secondary">Cancel</Button>

          <Button type="submit" disabled={$submitting}>Create adviser</Button>
        </div>
      </form>
    </Panel>

    <aside>
      <Panel padding="md">
        <span class="block h-0.5 w-6 rounded-full bg-lcc-terracotta" aria-hidden="true"></span>

        <h2 class="mt-4 text-sm font-semibold tracking-[0.01em] text-lcc-ink">
          What happens next
        </h2>

        <ol class="mt-4 space-y-4 text-sm leading-6 text-muted-foreground">
          <li class="border-t border-lcc-line pt-4 first:border-0 first:pt-0">
            The system creates the account and a temporary password.
          </li>

          <li class="border-t border-lcc-line pt-4">
            The password goes to the email address you enter.
          </li>

          <li class="border-t border-lcc-line pt-4">
            The user signs in and changes the password.
          </li>
        </ol>
      </Panel>
    </aside>
  </div>
</div>
