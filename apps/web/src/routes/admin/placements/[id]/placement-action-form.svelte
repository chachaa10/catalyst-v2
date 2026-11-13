<script lang="ts">
  import { untrack } from "svelte"
  import { superForm } from "sveltekit-superforms"
  import { zod4Client } from "sveltekit-superforms/adapters"
  import * as Field from "#lib/components/ui/field/index.js"
  import { fieldErrors } from "#lib/form-errors.ts"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import Notice from "#lib/ui/notice.svelte"

  import Button from "#lib/components/ui/button/button.svelte"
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
  const superform = untrack(() => superForm(form, { validators: zod4Client(schema) }))

  const { form: formData, enhance, message, errors } = superform
</script>

<form novalidate method="post" {action} use:enhance class="space-y-4">
  <h3 class="text-lg font-semibold">{title}</h3>
  <p class="text-sm leading-6 text-muted-foreground">{description}</p>

  {#if $message}
    <Notice tone="error">{$message}</Notice>
  {/if}

  <Field.Field data-invalid={$errors.reason ? true : undefined}>
    <Field.Label for="reason">Reason</Field.Label>
    <Textarea
      id="reason"
      name="reason"
      aria-invalid={$errors.reason ? true : undefined}
      bind:value={$formData.reason}
      rows={3}
    />
    <Field.Error errors={fieldErrors($errors.reason)} />
  </Field.Field>

  <Button type="submit" variant={variant === "danger" ? "destructive" : "default"}>{submitLabel}</Button>
</form>
