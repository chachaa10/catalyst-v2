<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";

  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { formatHoursTarget } from "#lib/ojt/format.js";
  import type { ProgramTargetRow } from "#lib/ojt/views.js";

  import { postAdviserAction } from "@/routes/(adviser)/adviser/adviser-action.js";
  import { programTargetSchema } from "@/routes/(adviser)/adviser/adviser-schemas.js";

  let { program, scope }: {
    program: ProgramTargetRow;
    scope: { assignmentId: string; role: string; userId: string };
  } = $props();

  const hoursOf = (minutes: number | null) =>
    minutes === null ? "" : String(Math.round(minutes / 60));

  let failure = $state("");

  const form = createForm(() => ({
    defaultValues: {
      assignment: scope.assignmentId,
      hours: hoursOf(program.targetMinutes),
      programId: program.id,
    },
    onSubmit: async ({ value, formApi }) => {
      const parsed = programTargetSchema.safeParse(value);

      if (!parsed.success) {
        return;
      }

      const answer = await postAdviserAction("save", value, scope.assignmentId);

      if (!answer.ok) {
        failure = answer.message ?? "";

        return;
      }

      failure = "";
      formApi.setFieldValue("hours", value.hours);
    },
    validators: {
      onChange: programTargetSchema,
      onSubmit: programTargetSchema,
    },
  }));

  const meta = form.useSelector((state) => state.fieldMeta);
  const busy = form.useSelector((state) => state.isSubmitting);

  const error =
    (meta.current.hours?.errors ?? [])
      .map((entry) => entry?.message ?? "")
      .find((message) => message.length > 0) ?? "";
</script>

<form
  action="?/save"
  class="flex flex-wrap items-end gap-3"
  method="POST"
  novalidate
  onsubmit={(event) => {
    event.preventDefault();
    if (!busy.current) {
      void form.handleSubmit();
    }
  }}
>
  <form.Field name="programId">
    {#snippet children(field)}
      <input name={field.name} type="hidden" value={field.state.value} />
    {/snippet}
  </form.Field>
  <form.Field name="assignment">
    {#snippet children(field)}
      <input name={field.name} type="hidden" value={field.state.value} />
    {/snippet}
  </form.Field>
  <form.Field name="hours">
    {#snippet children(field)}
      <Field.Field data-invalid={error ? true : undefined}>
        <Field.Label for={`hours-${program.id}`}>Target hours</Field.Label>
        <Input
          aria-describedby={error ? `hours-${program.id}-error` : undefined}
          aria-invalid={error ? "true" : undefined}
          class="w-28"
          id={`hours-${program.id}`}
          max={2000}
          min={1}
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          type="number"
          value={field.state.value}
        />
        {#if error}
          <Field.Error id={`hours-${program.id}-error`} errors={[{ message: error }]} />
        {/if}
      </Field.Field>
    {/snippet}
  </form.Field>
  <Button disabled={busy.current} type="submit" variant="outline">Save the target</Button>
</form>

{#if failure}
  <p class="mt-2 text-[13px] font-medium text-destructive" role="alert">{failure}</p>
{:else if program.targetMinutes === null}
  <p class="mt-2 text-[13px] text-muted-foreground">
    The PEF download and the final report acceptance stay closed until the target is set.
  </p>
{:else}
  <p class="mt-2 text-[13px] text-muted-foreground">
    Recorded hours compare with {formatHoursTarget(program.targetMinutes)}.
  </p>
{/if}
