<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"

  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import { createAdviserSchema } from "./schema.js"
  import type { PageProps } from "./$types"

  import Button from "#lib/ui/button.svelte"
  import Field from "#lib/ui/field.svelte"
  import Notice from "#lib/ui/notice.svelte"

  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  let { data }: PageProps = $props()
  const superform = superForm(data.form, { validators: zod4Client(createAdviserSchema) })

  const { form: formData, enhance, message } = superform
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
            <Form.Field form={superform} name="firstName">
              {#snippet children({ constraints })}
                <Form.Label>First name</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <input
                      {...props}
                      {...constraints}
                      bind:value={$formData.firstName}
                      class={inputClass}
                      autocomplete="given-name"
                    />
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="middleName">
              {#snippet children({ constraints })}
                <Form.Label>Middle name</Form.Label>

                <span class="text-xs text-muted-foreground">Optional</span>

                <Form.Control>
                  {#snippet children({ props })}
                    <input
                      {...props}
                      {...constraints}
                      bind:value={$formData.middleName}
                      class={inputClass}
                      autocomplete="additional-name"
                    />
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="lastName">
              {#snippet children({ constraints })}
                <Form.Label>Last name</Form.Label>

                <Form.Control>
                  {#snippet children({ props })}
                    <input
                      {...props}
                      {...constraints}
                      bind:value={$formData.lastName}
                      class={inputClass}
                      autocomplete="family-name"
                    />
                  {/snippet}
                </Form.Control>

                <Form.FieldErrors />
              {/snippet}
            </Form.Field>
          </div>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Assignment
          </legend>

          <Form.Field form={superform} name="section">
            {#snippet children({ constraints })}
              <Form.Label>Section</Form.Label>

              <p class="text-sm leading-6 text-muted-foreground">
                This section scopes the adviser role.
              </p>

              <Form.Control>
                {#snippet children({ props })}
                  <select
                    {...props}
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
                {/snippet}
              </Form.Control>

              <Form.FieldErrors />
            {/snippet}
          </Form.Field>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Account
          </legend>

          <Form.Field form={superform} name="email">
            {#snippet children({ constraints })}
              <Form.Label>Email address</Form.Label>

              <Form.Control>
                {#snippet children({ props })}
                  <input
                    {...props}
                    {...constraints}
                    bind:value={$formData.email}
                    class={inputClass}
                    autocomplete="email"
                    inputmode="email"
                  />
                {/snippet}
              </Form.Control>

              <Form.FieldErrors />
            {/snippet}
          </Form.Field>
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
