<script lang="ts">
  import type { CourseRow } from "@catalyst-v2/core/academics";
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod";

  import { LoadingButton } from "#lib/components/app/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";

  import { courseHoursDraftSchema } from "./schema.js";

  let {
    course,
    disabled = false,
    error = "",
    mobile = false,
    onSave,
    saved = false,
  }: {
    course: CourseRow;
    disabled?: boolean;
    error?: string;
    mobile?: boolean;
    onSave: (values: { hours: string; id: string }) => Promise<void>;
    saved?: boolean;
  } = $props();

  const hoursForm = createForm(() => ({
    defaultValues: { hours: String(course.defaultHours), id: course.id },
    onSubmit: async ({ value }) => {
      await onSave(value);
    },
    validators: {
      onBlur: courseHoursDraftSchema,
      onSubmit: courseHoursDraftSchema,
    },
  }));

  const isSubmitting = hoursForm.useSelector((state) => state.isSubmitting);
  const inputId = $derived(`hours-${mobile ? "mobile-" : ""}${course.id}`);
  const errorId = $derived(`${inputId}-error`);

  const textSchema = z.string();
  const messageSchema = z.object({ message: z.string() });

  const errorMessages = (errors: readonly unknown[]) =>
    errors.flatMap((entry) => {
      const text = textSchema.safeParse(entry);

      if (text.success) {
        return [text.data];
      }

      const message = messageSchema.safeParse(entry);

      return message.success ? [message.data.message] : [];
    });

  
  
  $effect(() => {
    const next = String(course.defaultHours);

    if (next !== hoursForm.state.values.hours && !isSubmitting.current) {
      hoursForm.setFieldValue("hours", next);
    }
  });
</script>

<form
  action="?/saveHours"
  class={mobile ? "grid gap-2" : "grid gap-1.5"}
  id={`${mobile ? "mobile-" : ""}hours-form-${course.id}`}
  method="post"
  novalidate
  onsubmit={(event) => {
    event.preventDefault();
    if (!disabled && !isSubmitting.current) {
      void hoursForm.handleSubmit();
    }
  }}
>
  <hoursForm.Field name="hours">
    {#snippet children(field)}
      {@const messages = errorMessages(field.state.meta.errors)}
      <div class="grid gap-1.5">
        {#if mobile}
          <Field.Label class="text-[13px] font-semibold text-foreground" for={inputId}>
            Default hours
          </Field.Label>
        {/if}
        <div class="flex flex-wrap items-center gap-2">
          <Input
            aria-describedby={messages.length || error ? errorId : undefined}
            aria-invalid={messages.length || error ? true : undefined}
            aria-label={mobile ? undefined : `Default hours for ${course.code}`}
            class="w-28"
            disabled={disabled || isSubmitting.current}
            id={inputId}
            max={1000}
            min={1}
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            required
            step={1}
            type="number"
            value={field.state.value}
          />
          {#if saved}
            <span class="text-[13px] font-medium text-success-ink" role="status">Saved</span>
          {/if}
        </div>
        {#if messages.length}
          <Field.Error errors={messages.map((message) => ({ message }))} id={errorId} />
        {:else if error}
          <p class="text-sm font-medium text-danger-ink" id={errorId} role="alert">{error}</p>
        {/if}
      </div>
    {/snippet}
  </hoursForm.Field>

  <input name="id" type="hidden" value={course.id} />

  {#if mobile}
    <div class="flex items-end justify-between gap-3">
      <span></span>
      <LoadingButton
        disabled={disabled || isSubmitting.current}
        loading={isSubmitting.current}
        loadingLabel="Saving"
        size="sm"
        type="submit"
        variant="outline"
      >
        Save
      </LoadingButton>
    </div>
  {/if}
</form>
