<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"
  import Notice from "#lib/ui/notice.svelte"

  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import { updateStudentSchema } from "./schema.js"
  import type { PageData } from "./$types"

  interface EditorProps {
    student: PageData["student"]
    programs: PageData["options"]["programs"]
    updateForm: PageData["updateForm"]
  }
  let { student, programs, updateForm }: EditorProps = $props()
  const updateSuper = superForm(updateForm, { validators: zod4Client(updateStudentSchema) })

  const { form: updateData, enhance: updateEnhance, message: updateMessage } = updateSuper
</script>

{#if $updateMessage}
    <Notice tone="error">{$updateMessage}</Notice>
  {/if}

  <form method="post" action="?/update" use:updateEnhance class="mt-4 space-y-3">
    <div class="grid gap-3 sm:grid-cols-2">
      <Form.Field form={updateSuper} name="firstName">
        {#snippet children({ constraints })}
          <Form.Label>First name</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <input
                {...props}

                {...constraints}

                bind:value={$updateData.firstName}

                class={inputClass}

                autocomplete="off"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      <Form.Field form={updateSuper} name="middleName">
        {#snippet children({ constraints })}
          <Form.Label>Middle name</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <input
                {...props}

                {...constraints}

                bind:value={$updateData.middleName}

                class={inputClass}

                autocomplete="off"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      <Form.Field form={updateSuper} name="lastName">
        {#snippet children({ constraints })}
          <Form.Label>Last name</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <input
                {...props}

                {...constraints}

                bind:value={$updateData.lastName}

                class={inputClass}

                autocomplete="off"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      <Form.Field form={updateSuper} name="extensionName">
        {#snippet children({ constraints })}
          <Form.Label>Extension</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <input
                {...props}

                {...constraints}

                bind:value={$updateData.extensionName}

                class={inputClass}

                autocomplete="off"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>
    </div>

    <Form.Field form={updateSuper} name="email">
      {#snippet children({ constraints })}
        <Form.Label>Email</Form.Label>

        <Form.Control>
          {#snippet children({ props })}
            <input
              {...props}

              {...constraints}

              type="email"

              bind:value={$updateData.email}

              class={inputClass}

              autocomplete="off"
            />
          {/snippet}
        </Form.Control>

        <Form.FieldErrors />
      {/snippet}
    </Form.Field>

    <div class="grid gap-3 sm:grid-cols-2">
      <Form.Field form={updateSuper} name="program">
        {#snippet children({ constraints })}
          <Form.Label>Program</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <select
                {...props}

                {...constraints}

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
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      <Form.Field form={updateSuper} name="yearLevel">
        {#snippet children({ constraints })}
          <Form.Label>Year level</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <select
                {...props}

                {...constraints}

                bind:value={$updateData.yearLevel}

                class={selectClass}
              >
                {#each [3, 4] as year (year)}
                  <option value={year}>{year}</option>
                {/each}
              </select>
            {/snippet}
          </Form.Control>

          <Form.Description>
            Only 3rd and 4th year can start OJT.
          </Form.Description>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>
    </div>

    <Button type="submit" size="sm">Save record</Button>
  </form>
