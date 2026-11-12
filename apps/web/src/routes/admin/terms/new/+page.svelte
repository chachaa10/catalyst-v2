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

  import { createTermSchema } from "@catalyst-v2/core/academics/contract"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const superform = superForm(data.form, { validators: zod4Client(createTermSchema) })
  const { form: formData, enhance, message } = superform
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
      <Form.Field form={superform} name="code">
        {#snippet children({ constraints })}
          <Form.Label>Code</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <Input
                {...props}
                {...constraints}
                bind:value={$formData.code}
                autocomplete="off"
                placeholder="For example, 2024-1T1"
              />
            {/snippet}
          </Form.Control>

          <Form.Description>
            Terms use one code per school year.
          </Form.Description>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      <Form.Field form={superform} name="name">
        {#snippet children({ constraints })}
          <Form.Label>Name</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <Input
                {...props}
                {...constraints}
                bind:value={$formData.name}
                autocomplete="off"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <Form.Field form={superform} name="startsAt">
        {#snippet children({ constraints })}
          <Form.Label>Start date</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <Input
                {...props}
                {...constraints}
                bind:value={$formData.startsAt}
                type="date"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>

      <Form.Field form={superform} name="endsAt">
        {#snippet children({ constraints })}
          <Form.Label>End date</Form.Label>

          <Form.Control>
            {#snippet children({ props })}
              <Input
                {...props}
                {...constraints}
                bind:value={$formData.endsAt}
                type="date"
              />
            {/snippet}
          </Form.Control>

          <Form.FieldErrors />
        {/snippet}
      </Form.Field>
    </div>

    <Form.Field form={superform} name="state">
      {#snippet children({ constraints })}
        <Form.Label>State</Form.Label>

        <Form.Control>
          {#snippet children({ props })}
            <select
              {...props}
              bind:value={$formData.state}
              class={selectClass}
            >
              <option value="planned">Planned</option>
              <option value="active">Active</option>
              <option value="closed">Closed</option>
            </select>
          {/snippet}
        </Form.Control>

        <Form.Description>
          Only one term stays active at a time.
        </Form.Description>

        <Form.FieldErrors />
      {/snippet}
    </Form.Field>

    <div class="flex flex-wrap gap-3">
      <Button type="submit">Create term</Button>

      <Button variant="secondary" href="/admin/terms">
        Cancel
      </Button>
    </div>
  </form>
</Panel>
