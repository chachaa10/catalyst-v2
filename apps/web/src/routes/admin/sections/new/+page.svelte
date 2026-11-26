<script lang="ts">
  import { createSectionSchema } from "@catalyst-v2/core/academics/contract";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import {
    Banner,
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const superform = untrack(() =>
    superForm(data.form, { validators: zod4Client(createSectionSchema) })
  );
  const { form: formData, enhance, message, errors, submitting } = superform;
</script>

<div class="space-y-6">
  <PageHeader
    description="Open one section inside a program and a term."
    title="Create section"
  />

  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  <p role="status" class="sr-only">{$message ?? ""}</p>

  <form
    class="grid max-w-[1040px] gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,280px)]"
    method="post"
    novalidate
    use:enhance
  >
    <Card>
      <CardContent class="grid gap-8">
        <fieldset>
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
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

        <fieldset class="border-t border-border pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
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
      </CardContent>
    </Card>

    <Card class="h-fit">
      <CardHeader>
        <CardTitle class="text-base font-semibold">Before you start</CardTitle>
      </CardHeader>
      <CardContent>
        <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
          <li>Confirm the active term. One term is active at a time.</li>
          <li>Use the program code from the catalog.</li>
          <li>The section appears in placement filters after creation.</li>
        </ul>
      </CardContent>
    </Card>
  </form>
</div>
