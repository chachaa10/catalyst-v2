<script lang="ts">
  import { createTermSchema } from "@catalyst-v2/core/academics/contract";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import * as Field from "#lib/components/ui/field/index.js";
  import { Banner, FormActions, LoadingButton, PageHeader } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const superform = untrack(() =>
    superForm(data.form, { validators: zod4Client(createTermSchema) })
  );
  const { form: formData, enhance, message, errors, submitting } = superform;
</script>

{#snippet actions()}
  <Button href="/admin/terms" variant="ghost">Back to terms</Button>
{/snippet}

<div class="grid gap-4">
  <PageHeader
    title="Create a term"
    description="A term holds the sections, the holidays, and the placements of one period."
    {actions}
  />

  {#if $message}
    <Banner tone="error" description={$message} />
  {/if}

  <form method="POST" use:enhance class="grid max-w-[720px] gap-6">
    <div class="grid gap-4 sm:grid-cols-2">
      <Field.Field data-invalid={$errors.code ? true : undefined}>
        <Field.Label for="code">Code *</Field.Label>
        <Input
          id="code"
          name="code"
          aria-invalid={$errors.code ? true : undefined}
          bind:value={$formData.code}
          autocomplete="off"
          autofocus
          class="uppercase"
          placeholder="2026-2027-1"
        />
        <Field.Description>
          Use two to twenty characters. The code is unique.
        </Field.Description>
        <Field.Error errors={fieldErrors($errors.code)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.name ? true : undefined}>
        <Field.Label for="name">Name *</Field.Label>
        <Input
          id="name"
          name="name"
          aria-invalid={$errors.name ? true : undefined}
          bind:value={$formData.name}
          autocomplete="off"
          placeholder="First Semester"
        />
        <Field.Error errors={fieldErrors($errors.name)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.startsAt ? true : undefined}>
        <Field.Label for="startsAt">Start date *</Field.Label>
        <Input
          id="startsAt"
          name="startsAt"
          aria-invalid={$errors.startsAt ? true : undefined}
          bind:value={$formData.startsAt}
          type="date"
        />
        <Field.Error errors={fieldErrors($errors.startsAt)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.endsAt ? true : undefined}>
        <Field.Label for="endsAt">End date *</Field.Label>
        <Input
          id="endsAt"
          name="endsAt"
          aria-invalid={$errors.endsAt ? true : undefined}
          bind:value={$formData.endsAt}
          type="date"
        />
        <Field.Error errors={fieldErrors($errors.endsAt)} />
      </Field.Field>
    </div>

    <FormActions>
      <Button href="/admin/terms" variant="secondary">Cancel</Button>
      <LoadingButton type="submit" loading={$submitting} loadingLabel="Saving changes">
        Save changes
      </LoadingButton>
    </FormActions>
  </form>

  <p role="status" class="sr-only">{$message ?? ""}</p>
</div>
