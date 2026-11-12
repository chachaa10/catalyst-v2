<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import * as Form from "$lib/components/ui/form/index.js"
  import { Input } from "$lib/components/ui/input/index.js"

  import Button from "#lib/ui/button.svelte"
  import { selectClass } from "#lib/ui/controls.ts"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  import { createSectionSchema } from "@catalyst-v2/core/academics/contract"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = superForm(data.form, { validators: zod4Client(createSectionSchema) })
  const { form: formData, enhance, message } = superform
</script>

<div class="space-y-8">
  <PageHeader
    icon="layers"
    accent="green"
    title="Create section"
    description="Open one section inside a program and a term."
  />

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <form method="post" use:enhance class="grid max-w-[1040px] gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,280px)]">
    <Panel class="space-y-8">
      <fieldset>
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Section
        </legend>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <Form.Field form={superform} name="code">
            {#snippet children({ constraints })}
              <Form.Label>Section code</Form.Label>

              <Form.Control>
                {#snippet children({ props })}
                  <Input
                    {...props}
                    {...constraints}
                    bind:value={$formData.code}
                    autocomplete="off"
                    placeholder="BSIT 4-A"
                  />
                {/snippet}
              </Form.Control>

              <Form.Description>
                Use the same code as the student record.
              </Form.Description>

              <Form.FieldErrors />
            {/snippet}
          </Form.Field>

          <Form.Field form={superform} name="termCode">
            {#snippet children({ constraints })}
              <Form.Label>Term</Form.Label>

              <Form.Control>
                {#snippet children({ props })}
                  <select
                    {...props}
                    bind:value={$formData.termCode}
                    class={selectClass}
                  >
                    <option value="">Select a term</option>

                    {#each data.terms as term (term.id)}
                      <option value={term.code}>
                        {term.code} · {term.name}{term.state === "active" ? " (active)" : ""}
                      </option>
                    {/each}
                  </select>
                {/snippet}
              </Form.Control>

              <Form.FieldErrors />
            {/snippet}
          </Form.Field>
        </div>
      </fieldset>

      <fieldset class="border-t border-border pt-6">
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Program
        </legend>

        <div class="mt-4">
          <Form.Field form={superform} name="programCode">
            {#snippet children({ constraints })}
              <Form.Label>Program</Form.Label>

              <Form.Control>
                {#snippet children({ props })}
                  <select
                    {...props}
                    bind:value={$formData.programCode}
                    class={selectClass}
                  >
                    <option value="">Select a program</option>

                    {#each data.programs as program (program.code)}
                      <option value={program.code}>
                        {program.code.toUpperCase()} · {program.name}
                      </option>
                    {/each}
                  </select>
                {/snippet}
              </Form.Control>

              <Form.Description>
                The section belongs to one program.
              </Form.Description>

              <Form.FieldErrors />
            {/snippet}
          </Form.Field>
        </div>
      </fieldset>

      <div class="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <p class="text-sm text-muted-foreground">
          Add courses after the section exists.
        </p>

        <div class="flex gap-3">
          <Button href="/admin/sections" variant="secondary">
            Cancel
          </Button>

          <Button type="submit">Create section</Button>
        </div>
      </div>
    </Panel>

    <aside class="space-y-6">
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>

        <ul class="mt-4 space-y-4 text-sm leading-6 text-muted-foreground">
          <li>
            Confirm the active term. One term is active at a time.
          </li>

          <li>Use the program code from the catalog.</li>

          <li>
            The section appears in placement filters after creation.
          </li>
        </ul>
      </Panel>
    </aside>
  </form>
</div>
