<script lang="ts">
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

  import { createTermSchema } from "@catalyst-v2/core/academics/contract"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = superForm(data.form, { validators: zod4Client(createTermSchema) })
  const { form: formData, enhance, message, errors, constraints } = superform
</script>

<PageHeader
  eyebrow="Admin"
  title="Start a term"
  lede="Terms group sections, schedules, and placements."
/>

{#if $message}
  <Notice tone="error">{$message}</Notice>
{/if}

<Panel title="Term details">
  <form method="post" use:enhance class="grid gap-6">
    <div class="grid gap-4 sm:grid-cols-2">
      <Field.Field data-invalid={$errors.code ? true : undefined}>
        <Field.Label for="code">Code</Field.Label>
        <Input
          id="code"
          name="code"
          aria-invalid={$errors.code ? true : undefined}
          {...$constraints.code}
          bind:value={$formData.code}
          autocomplete="off"
          placeholder="For example, 2024-1T1"
        />

        <Field.Description>
          Terms use one code per school year.
        </Field.Description>

        <Field.Error errors={fieldErrors($errors.code)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.name ? true : undefined}>
        <Field.Label for="name">Name</Field.Label>
        <Input
          id="name"
          name="name"
          aria-invalid={$errors.name ? true : undefined}
          {...$constraints.name}
          bind:value={$formData.name}
          autocomplete="off"
        />

        <Field.Error errors={fieldErrors($errors.name)} />
      </Field.Field>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <Field.Field data-invalid={$errors.startsAt ? true : undefined}>
        <Field.Label for="startsAt">Start date</Field.Label>
        <Input
          id="startsAt"
          name="startsAt"
          aria-invalid={$errors.startsAt ? true : undefined}
          {...$constraints.startsAt}
          bind:value={$formData.startsAt}
          type="date"
        />

        <Field.Error errors={fieldErrors($errors.startsAt)} />
      </Field.Field>

      <Field.Field data-invalid={$errors.endsAt ? true : undefined}>
        <Field.Label for="endsAt">End date</Field.Label>
        <Input
          id="endsAt"
          name="endsAt"
          aria-invalid={$errors.endsAt ? true : undefined}
          {...$constraints.endsAt}
          bind:value={$formData.endsAt}
          type="date"
        />

        <Field.Error errors={fieldErrors($errors.endsAt)} />
      </Field.Field>
    </div>

    <Field.Field data-invalid={$errors.state ? true : undefined}>
      <Field.Label for="state">State</Field.Label>
      <select
        id="state"
        name="state"
        aria-invalid={$errors.state ? true : undefined}
        bind:value={$formData.state}
        class={selectClass}
      >
        <option value="planned">Planned</option>
        <option value="active">Active</option>
        <option value="closed">Closed</option>
      </select>

      <Field.Description>
        Only one term stays active at a time.
      </Field.Description>

      <Field.Error errors={fieldErrors($errors.state)} />
    </Field.Field>

    <div class="flex flex-wrap gap-3">
      <Button type="submit">Create term</Button>

      <Button variant="secondary" href="/admin/terms">
        Cancel
      </Button>
    </div>
  </form>
</Panel>
