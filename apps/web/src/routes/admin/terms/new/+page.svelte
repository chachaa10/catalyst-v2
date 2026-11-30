<script lang="ts">
  import { createTermSchema } from "@catalyst-v2/core/academics/contract"
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"

  import {
    DatePicker,
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import { fieldErrors } from "#lib/form-errors.ts"

  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = untrack(() =>
    superForm(data.form, {
      validationMethod: "onblur",
      validators: zod4Client(createTermSchema),
    })
  )
  const { form: formData, enhance, message, errors, submitting } = superform
</script>

<svelte:head>
  <title>Create a term · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    title="Create a term"
    description="A term holds the sections, the holidays, and the placements of one period. All fields are required."
  >
    {#snippet breadcrumb()}
      <Button href="/admin/terms" variant="ghost" class="min-h-11 w-fit -ml-3">
        Back to terms
      </Button>
    {/snippet}
  </PageHeader>

  <ActionFeedback message={$message} />

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="POST"
    use:enhance
  >
    <div class="grid min-w-0 content-start gap-8">
      <fieldset class="min-w-0">
        <legend class="text-xl font-semibold text-foreground">Term details</legend>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <Field.Field data-invalid={$errors.code ? true : undefined}>
            <Field.Label for="code">Term code</Field.Label>
            <Input
              aria-invalid={$errors.code ? true : undefined}
              autocomplete="off"
              bind:value={$formData.code}
              class="uppercase"
              id="code"
              name="code"
              placeholder="2026-2027-1"
            />
            <Field.Description>
              Use the registrar term code, up to 32 characters. The code is
              unique.
            </Field.Description>
            <Field.Error errors={fieldErrors($errors.code)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.name ? true : undefined}>
            <Field.Label for="name">Term name</Field.Label>
            <Input
              aria-invalid={$errors.name ? true : undefined}
              autocomplete="off"
              bind:value={$formData.name}
              id="name"
              name="name"
              placeholder="First Semester"
            />
            <Field.Error errors={fieldErrors($errors.name)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.startsAt ? true : undefined}>
            <Field.Label for="startsAt">Start date</Field.Label>
            <DatePicker
              bind:value={$formData.startsAt}
              id="startsAt"
              invalid={Boolean($errors.startsAt)}
              name="startsAt"
            />
            <Field.Error errors={fieldErrors($errors.startsAt)} />
          </Field.Field>

          <Field.Field data-invalid={$errors.endsAt ? true : undefined}>
            <Field.Label for="endsAt">End date</Field.Label>
            <DatePicker
              bind:value={$formData.endsAt}
              id="endsAt"
              invalid={Boolean($errors.endsAt)}
              name="endsAt"
            />
            <Field.Error errors={fieldErrors($errors.endsAt)} />
          </Field.Field>
        </div>
      </fieldset>

      <FormActions>
        <Button href="/admin/terms" variant="secondary">Cancel</Button>
        <LoadingButton
          loading={$submitting}
          loadingLabel="Creating term"
          type="submit"
        >
          Create term
        </LoadingButton>
      </FormActions>
    </div>

    <aside class="grid min-w-0 content-start gap-4 border-t border-border pt-4">
      <h2 class="text-xl font-semibold text-foreground">Before you start</h2>
      <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li>Only one term is active at a time.</li>
        <li>The start and end dates set the school-day count.</li>
        <li>The term starts as planned. Activate it when the setup is ready.</li>
        <li>Add the sections and the holidays after the term exists.</li>
      </ul>
    </aside>
  </form>

</div>
