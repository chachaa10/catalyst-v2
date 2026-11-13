<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import * as Form from "#lib/components/ui/form/index.js"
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
  const { form: formData, enhance, message } = superform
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
            <Form.Field form={superform} name="firstName">
              {#snippet children({ constraints })}
                <Form.Control>
                  {#snippet children({ props })}
                    <Form.Label>First name</Form.Label>

                    <Input
                      {...props}
                      {...constraints}
                      bind:value={$formData.firstName}
                      autocomplete="given-name"
                    />

                    <Form.FieldErrors />
                  {/snippet}
                </Form.Control>
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="middleName">
              {#snippet children({ constraints })}
                <Form.Control>
                  {#snippet children({ props })}
                    <div class="flex items-baseline gap-2">
                      <Form.Label>Middle name</Form.Label>

                      <span class="text-xs text-muted-foreground">Optional</span>
                    </div>

                    <Input
                      {...props}
                      {...constraints}
                      bind:value={$formData.middleName}
                      autocomplete="additional-name"
                    />

                    <Form.FieldErrors />
                  {/snippet}
                </Form.Control>
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="lastName">
              {#snippet children({ constraints })}
                <Form.Control>
                  {#snippet children({ props })}
                    <Form.Label>Last name</Form.Label>

                    <Input
                      {...props}
                      {...constraints}
                      bind:value={$formData.lastName}
                      autocomplete="family-name"
                    />

                    <Form.FieldErrors />
                  {/snippet}
                </Form.Control>
              {/snippet}
            </Form.Field>
          </div>

          <Form.Field form={superform} name="extensionName">
            {#snippet children({ constraints })}
              <Form.Control>
                {#snippet children({ props })}
                  <div class="flex items-baseline gap-2">
                    <Form.Label>Name extension</Form.Label>

                    <span class="text-xs text-muted-foreground">Optional</span>
                  </div>

                  <Input
                    {...props}
                    {...constraints}
                    bind:value={$formData.extensionName}
                    placeholder="Jr, Sr, III"
                  />

                  <Form.FieldErrors />
                {/snippet}
              </Form.Control>
            {/snippet}
          </Form.Field>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Academic record
          </legend>

          <Form.Field form={superform} name="studentId">
            {#snippet children({ constraints })}
              <Form.Control>
                {#snippet children({ props })}
                  <Form.Label>Student ID</Form.Label>

                  <Input
                    {...props}
                    {...constraints}
                    bind:value={$formData.studentId}
                    placeholder="12341234"
                    inputmode="numeric"
                    maxlength={8}
                  />

                  <Form.Description>
                    Use exactly 8 digits. For example, 12341234.
                  </Form.Description>

                  <Form.FieldErrors />
                {/snippet}
              </Form.Control>
            {/snippet}
          </Form.Field>

          <div class="grid gap-4 sm:grid-cols-2">
            <Form.Field form={superform} name="program">
              {#snippet children()}
                <Form.Control>
                  {#snippet children({ props })}
                    <Form.Label>Program</Form.Label>

                    <select
                      {...props}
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

                    <Form.FieldErrors />
                  {/snippet}
                </Form.Control>
              {/snippet}
            </Form.Field>

            <Form.Field form={superform} name="yearLevel">
              {#snippet children()}
                <Form.Control>
                  {#snippet children({ props })}
                    <Form.Label>Year level</Form.Label>

                    <select
                      {...props}
                      bind:value={$formData.yearLevel}
                      class={selectClass}
                      required
                    >
                      <option value="">Select a year</option>

                      <option value="3">3rd Year</option>

                      <option value="4">4th Year</option>
                    </select>

                    <Form.Description>
                      Only 3rd and 4th year can start OJT.
                    </Form.Description>

                    <Form.FieldErrors />
                  {/snippet}
                </Form.Control>
              {/snippet}
            </Form.Field>
          </div>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-border pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Account
          </legend>

          <Form.Field form={superform} name="email">
            {#snippet children({ constraints })}
              <Form.Control>
                {#snippet children({ props })}
                  <Form.Label>Email address</Form.Label>

                  <Input
                    {...props}
                    {...constraints}
                    bind:value={$formData.email}
                    type="email"
                    autocomplete="email"
                  />

                  <Form.FieldErrors />
                {/snippet}
              </Form.Control>
            {/snippet}
          </Form.Field>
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
