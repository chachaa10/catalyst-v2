<script lang="ts">
  import { createSectionSchema } from "@catalyst-v2/core/academics/contract";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import {
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";

  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const superform = untrack(() =>
    superForm(data.form, {
      validationMethod: "onblur",
      validators: zod4Client(createSectionSchema),
    })
  );
  const { form: formData, enhance, message, errors, submitting } = superform;
</script>

<svelte:head>
  <title>Create section · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Open one section inside a program and a term. All fields are required."
    title="Create section"
  >
    {#snippet breadcrumb()}
      <Button href="/admin/sections" variant="ghost" class="min-h-11 w-fit -ml-3">Back to sections</Button>
    {/snippet}
  </PageHeader>

  <ActionFeedback message={$message} />

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="post"
    novalidate
    use:enhance
  >
    <div class="grid min-w-0 max-w-[40rem] content-start gap-8">
        <fieldset class="min-w-0">
          <legend
            class="text-xl font-semibold text-foreground"
          >
            Section
          </legend>

          <div class="mt-4 grid gap-5 sm:grid-cols-2">
            <Field.Field data-invalid={$errors.code ? true : undefined}>
              <Field.Label for="code">Section code</Field.Label>
              <Input
                aria-invalid={$errors.code ? true : undefined}
                autocomplete="off"
                bind:value={$formData.code}
                class="uppercase"
                id="code"
                name="code"
                placeholder="BSIS4A"
              />
              <Field.Description>
                Use the program code, year level, and section letter. Example:
                BSIS4A.
              </Field.Description>
              <Field.Error errors={fieldErrors($errors.code)} />
            </Field.Field>

            <Field.Field data-invalid={$errors.termCode ? true : undefined}>
              <Field.Label for="termCode">Term</Field.Label>
              <NativeSelect
                aria-invalid={$errors.termCode ? true : undefined}
                bind:value={$formData.termCode}
                class="w-full"
                id="termCode"
                name="termCode"
              >
                <option value="">Select a term</option>
                {#each data.terms as term (term.id)}
                  <option value={term.code}>
                    {term.code.toUpperCase()} · {term.name}{term.state ===
                    "active"
                      ? " (active)"
                      : ""}
                  </option>
                {/each}
              </NativeSelect>
              <Field.Error errors={fieldErrors($errors.termCode)} />
            </Field.Field>
          </div>
        </fieldset>

        <fieldset class="min-w-0">
          <legend
            class="text-xl font-semibold text-foreground"
          >
            Program
          </legend>

          <div class="mt-4">
            <Field.Field data-invalid={$errors.programCode ? true : undefined}>
              <Field.Label for="programCode">Program</Field.Label>
              <NativeSelect
                aria-invalid={$errors.programCode ? true : undefined}
                bind:value={$formData.programCode}
                class="w-full"
                id="programCode"
                name="programCode"
              >
                <option value="">Select a program</option>
                {#each data.programs as program (program.code)}
                  <option value={program.code}>
                    {program.code.toUpperCase()} · {program.name}
                  </option>
                {/each}
              </NativeSelect>
              <Field.Description>
                The section belongs to one program.
              </Field.Description>
              <Field.Error errors={fieldErrors($errors.programCode)} />
            </Field.Field>
          </div>
        </fieldset>

        <p class="text-sm text-muted-foreground">
          Add courses after the section exists.
        </p>

        <FormActions>
          <Button href="/admin/sections" variant="secondary">Cancel</Button>
          <LoadingButton
            loading={$submitting}
            loadingLabel="Creating section"
            type="submit"
          >
            Create section
          </LoadingButton>
        </FormActions>
    </div>

    <section class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
      <header class="grid gap-1">
        <h2 class="text-xl leading-snug font-semibold">Before you start</h2>
      </header>
      <div>
        <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
          <li>Confirm the active term. One term is active at a time.</li>
          <li>Use the program code from the catalog.</li>
          <li>The section appears in placement filters after creation.</li>
        </ul>
      </div>
    </section>
  </form>
</div>
