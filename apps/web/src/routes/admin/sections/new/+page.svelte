<script lang="ts">
  import { untrack } from "svelte"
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

  import { createSectionSchema } from "@catalyst-v2/core/academics/contract"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = untrack(() => superForm(data.form, { validators: zod4Client(createSectionSchema) }))
  const { form: formData, enhance, message, errors } = superform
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

  <form novalidate method="post" use:enhance class="grid max-w-[1040px] gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,280px)]">
    <Panel class="space-y-8">
      <fieldset>
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Section
        </legend>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <Field.Field data-invalid={$errors.code ? true : undefined}>
            <Field.Label for="code">Section code</Field.Label>
            <Input
              id="code"
              name="code"
              aria-invalid={$errors.code ? true : undefined}
              bind:value={$formData.code}
              autocomplete="off"
              class="uppercase"
              placeholder="BSIS4A"
            />

            <Field.Description>
              Use the program code, year level, and section letter. Example: BSIS4A.
            </Field.Description>

            <Field.Error errors={fieldErrors($errors.code)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.termCode ? true : undefined}>
            <Field.Label for="termCode">Term</Field.Label>
            <select
              id="termCode"
              name="termCode"
              aria-invalid={$errors.termCode ? true : undefined}
              bind:value={$formData.termCode}
              class={selectClass}
            >
              <option value="">Select a term</option>

              {#each data.terms as term (term.id)}
                <option value={term.code}>
                {term.code.toUpperCase()} · {term.name}{term.state === "active" ? " (active)" : ""}
                </option>
              {/each}
            </select>

            <Field.Error errors={fieldErrors($errors.termCode)} />
          </Field.Field>
        </div>
      </fieldset>

      <fieldset class="border-t border-border pt-6">
        <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Program
        </legend>

        <div class="mt-4">
          <Field.Field data-invalid={$errors.programCode ? true : undefined}>
            <Field.Label for="programCode">Program</Field.Label>
            <select
              id="programCode"
              name="programCode"
              aria-invalid={$errors.programCode ? true : undefined}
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

            <Field.Description>
              The section belongs to one program.
            </Field.Description>

            <Field.Error errors={fieldErrors($errors.programCode)} />
          </Field.Field>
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
