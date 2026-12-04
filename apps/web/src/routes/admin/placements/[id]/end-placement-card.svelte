<script lang="ts">
  import { deserialize } from "$app/forms"
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert"
  import { createForm } from "@tanstack/svelte-form"
  import { z } from "zod"

  import { DatePicker } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
  } from "#lib/components/ui/card/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Textarea } from "#lib/components/ui/textarea/index.js"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"
  import type { AdminFailureData } from "@/routes/admin/admin-action-transport.js"

  import type { PageProps } from "./$types"
  import type { EndPlacementForm } from "./schema.js"
  import { endPlacementSchema } from "./schema.js"

  let {
    failure = "",
    values,
    onResult,
  }: {
    failure?: string;
    values: EndPlacementForm;
    onResult: (data: EndPlacementResult) => void;
  } = $props()

  interface EndPlacementResult extends Record<string, unknown> {
    announce?: string;
    notice?: { text: string; tone: "error" | "success" };
    placement?: PageProps["data"]["placement"];
  }

  const failureSchema = z.object({ error: z.string() })
  const formErrorSchema = z.object({ message: z.string() })

  let localFailure = $state("")

  const endForm = createForm(() => ({
    defaultValues: values,
    onSubmit: async ({ value }) => {
      localFailure = ""

      const response = await fetch(`?/end`, {
        body: new URLSearchParams({
          effectiveDate: value.effectiveDate,
          placementId: value.placementId,
          reason: value.reason,
        }),
        headers: { accept: "application/json", "x-sveltekit-action": "true" },
        method: "POST",
      })

      const result = deserialize<EndPlacementResult, AdminFailureData>(
        await response.text()
      )

      if (result.type === "success" && result.data !== undefined) {
        onResult(result.data)

        return
      }

      const failureMessage =
        result.type === "failure" && result.data !== undefined
          ? failureSchema.safeParse(result.data).data?.error
          : undefined

      localFailure = withoutBracketHint(
        failureMessage ?? "The placement was not ended. Try again."
      )
    },
    validators: { onBlur: endPlacementSchema, onSubmit: endPlacementSchema },
  }))

  const submitting = endForm.useSelector((state) => state.isSubmitting)

  const messages = (errors: unknown[]) =>
    errors.flatMap((entry) => {
      const text = z.string().safeParse(entry)

      if (text.success) {
        return text.data.length > 0 ? [text.data] : []
      }

      const object = formErrorSchema.safeParse(entry)

      return object.success && object.data.message.length > 0
        ? [object.data.message]
        : []
    })

  const shownFailure = $derived(failure || localFailure)
</script>

<Card class="gap-3 py-4">
  <CardHeader class="px-4">
    <h2 class="text-xl leading-snug font-semibold">End the placement</h2>
    <CardDescription>
      Ending stops the placement on the effective date. The hours and the
      reports stay readable.
    </CardDescription>
  </CardHeader>

  <CardContent class="px-4">
    <form
      action="?/end"
      class="grid gap-3"
      method="post"
      novalidate
      onsubmit={(event) => {
        event.preventDefault()
        void endForm.handleSubmit()
      }}
    >
      <input name="placementId" type="hidden" value={values.placementId} />

      <endForm.Field name="effectiveDate">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="end-effective-date">Effective date</Field.Label>
            <DatePicker
              bind:value={() => field.state.value, (next) => field.handleChange(next)}
              class="h-10 w-full"
              id="end-effective-date"
              invalid={errors.length > 0}
              name={field.name}
            />
            {#if errors.length}
              <Field.Error errors={errors.map((message) => ({ message }))} />
            {/if}
          </Field.Field>
        {/snippet}
      </endForm.Field>

      <endForm.Field name="reason">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors)}
          <Field.Field data-invalid={errors.length || shownFailure ? true : undefined}>
            <Field.Label for="end-reason">Reason</Field.Label>
            <Textarea
              aria-describedby={errors.length || shownFailure
                ? "end-reason-hint end-reason-error end-failure"
                : "end-reason-hint"}
              aria-invalid={errors.length || shownFailure ? "true" : undefined}
              aria-required="true"
              id="end-reason"
              maxlength={500}
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              placeholder="Why does the placement end?"
              value={field.state.value}
            />
            <Field.Description id="end-reason-hint">
              Required. Use 10 characters or more.
            </Field.Description>
            {#if errors.length}
              <Field.Error errors={errors.map((message) => ({ message }))} id="end-reason-error" />
            {/if}
            {#if shownFailure}
              <p
                class="flex items-start gap-2 text-sm font-medium text-danger-ink"
                id="end-failure"
                role="alert"
              >
                <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {shownFailure}
              </p>
            {/if}
          </Field.Field>
        {/snippet}
      </endForm.Field>

      <div class="grid gap-2">
        <p class="text-[13px] leading-5 text-muted-foreground">
          Ending is final. The student and the employer are told.
        </p>
        <Button
          class="h-10 w-fit"
          disabled={submitting.current}
          type="submit"
          variant="destructive"
        >
          End placement
        </Button>
      </div>
    </form>
  </CardContent>
</Card>
