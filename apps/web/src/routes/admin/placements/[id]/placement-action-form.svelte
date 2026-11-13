<script lang="ts">
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Form from "#lib/components/ui/form/index.js"
  import Notice from "#lib/ui/notice.svelte"

  import Button from "#lib/components/ui/button/button.svelte"
  import { textareaClass } from "#lib/ui/controls.ts"
  import type { PageData } from "./$types"
  import type { ZodType } from "zod"

  interface ActionBase {
    action: string
    description: string
    form: PageData["endForm"] | PageData["overrideForm"]
    schema: ZodType<Record<string, unknown>>
  }

  interface PlacementActionFormProps extends ActionBase {
    submitLabel: string
    title: string
    variant?: "danger" | "default"
  }

  let {
    action,
    description,
    form,
    schema,
    submitLabel,
    title,
    variant = "default",
  }: PlacementActionFormProps = $props()
  const superform = superForm(form, { validators: zod4Client(schema) })

  const { form: formData, enhance, message, constraints } = superform
</script>

<form method="post" {action} use:enhance class="space-y-4">
  <h3 class="text-lg font-semibold">{title}</h3>
  <p class="text-sm leading-6 text-muted-foreground">{description}</p>

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <Form.Field form={superform} name="reason">
    <Form.Control>
      {#snippet children({ props })}
        <Form.Label>Reason</Form.Label>
        <textarea
          {...props}
          {...$constraints.reason}
          bind:value={$formData.reason}
          class={textareaClass}
          rows="3"
        ></textarea>
      {/snippet}
    </Form.Control>
    <Form.FieldErrors />
  </Form.Field>

  <Form.Button>
    <Button variant={variant === "danger" ? "destructive" : "default"}>{submitLabel}</Button>
  </Form.Button>
</form>
