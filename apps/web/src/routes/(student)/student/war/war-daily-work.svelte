<script lang="ts">
  import type {
    FormAsyncValidateOrFn,
    FormValidateOrFn,
    SvelteFormApi,
  } from "@tanstack/svelte-form";

  import * as Field from "#lib/components/ui/field/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { formatDate, formatDuration } from "#lib/ojt/format.js";
  import { maxRangesPerDay } from "#lib/ojt/war-ranges.js";
  import type { WarDraftInput } from "#lib/server/ojt/war-draft.server.js";
  import type { DraftFailure } from "./draft-action.js";
  import { weekDays } from "#lib/ojt/week.js";

  type Form = SvelteFormApi<
    WarDraftInput,
    FormValidateOrFn<WarDraftInput> | undefined,
    FormValidateOrFn<WarDraftInput> | undefined,
    FormAsyncValidateOrFn<WarDraftInput> | undefined,
    FormValidateOrFn<WarDraftInput> | undefined,
    FormAsyncValidateOrFn<WarDraftInput> | undefined,
    FormValidateOrFn<WarDraftInput> | undefined,
    FormAsyncValidateOrFn<WarDraftInput> | undefined,
    FormValidateOrFn<WarDraftInput> | undefined,
    FormAsyncValidateOrFn<WarDraftInput> | undefined,
    FormAsyncValidateOrFn<WarDraftInput> | undefined,
    unknown
  >;

  interface Props {
    days: ReturnType<typeof weekDays>;
    editor: Form;
    failure: DraftFailure | null;
    messages: (errors: readonly unknown[], name: string) => string[];
    values: WarDraftInput;
  }

  let { days, editor, failure, messages, values }: Props = $props();

  const totalMinutes = $derived(
    values.days.reduce(
      (total, day) => total + Number(day.hours) * 60 + Number(day.minutes),
      0
    )
  );
</script>

<div class="space-y-8">
  <div class="flex flex-wrap items-baseline justify-between gap-2">
    <h2 class="text-base font-semibold text-wallet-deep">Daily work</h2>
    <p class="text-sm text-muted-foreground">
      Weekly total: <span class="font-semibold tabular-nums text-foreground">{formatDuration(totalMinutes)}</span>
    </p>
  </div>

  {#each values.days.keys() as index (index)}
    <section aria-labelledby={`day-heading-${index}`} class="space-y-4">
      <div class="space-y-1">
        <h3
          id={`day-heading-${index}`}
          class="text-base font-semibold text-wallet-deep"
        >
          {days[index]?.label ?? "Day"} · {formatDate(days[index]?.date ?? "")}
        </h3>
        <p class="text-sm text-muted-foreground">
          Add the time ranges, then the net time after breaks. Catalyst adds the
          weekly total.
        </p>
      </div>
      <div class="space-y-4">
        <editor.Field name={`days[${index}].timeRanges`} mode="array">
          {#snippet children(rangesField)}
            {@const errors = messages(rangesField.state.meta.errors, `days[${index}].timeRanges`)}
            <div class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h4 class="text-sm font-semibold text-foreground">Time worked</h4>
                <Button
                  disabled={rangesField.state.value.length >= maxRangesPerDay}
                  onclick={() => rangesField.pushValue({ end: "", start: "" })}
                  size="lg"
                  type="button"
                  variant="outline"
                >
                  Add a time range
                </Button>
              </div>

              <ul class="grid gap-4">
                {#each rangesField.state.value as _range, rangeIndex (`${index}-${rangeIndex}`)}
                  <li class="grid gap-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-sm font-semibold text-foreground">
                        Range {rangeIndex + 1}
                      </p>
                      {#if rangesField.state.value.length > 1}
                        <Button
                          aria-label={`Remove range ${rangeIndex + 1} of ${days[index]?.label ?? "this day"}`}
                          onclick={() => rangesField.removeValue(rangeIndex)}
                          size="lg"
                          type="button"
                          variant="ghost"
                        >
                          Remove
                        </Button>
                      {/if}
                    </div>

                    <div class="grid gap-4 sm:grid-cols-2">
                      <editor.Field name={`days[${index}].timeRanges[${rangeIndex}].start`}>
                        {#snippet children(field)}
                          <div class="grid gap-1.5">
                            <Field.Label class="text-sm font-normal text-foreground" for={field.name}>
                              Range {rangeIndex + 1} time in
                            </Field.Label>
                            <Input class="w-full"
                              id={field.name}
                              name={field.name}
                              type="time"
                              value={field.state.value}
                              onblur={field.handleBlur}
                              oninput={(event) => field.handleChange(event.currentTarget.value)}
                            />
                          </div>
                        {/snippet}
                      </editor.Field>
                      <editor.Field name={`days[${index}].timeRanges[${rangeIndex}].end`}>
                        {#snippet children(field)}
                          <div class="grid gap-1.5">
                            <Field.Label class="text-sm font-normal text-foreground" for={field.name}>
                              Range {rangeIndex + 1} time out
                            </Field.Label>
                            <Input class="w-full"
                              id={field.name}
                              name={field.name}
                              type="time"
                              value={field.state.value}
                              onblur={field.handleBlur}
                              oninput={(event) => field.handleChange(event.currentTarget.value)}
                            />
                          </div>
                        {/snippet}
                      </editor.Field>
                    </div>
                  </li>
                {/each}
              </ul>

              <p class="text-sm leading-6 text-muted-foreground">
                Add one range for a split shift. Leave a range empty when you did not
                work it. The ranges never set the net time below.
              </p>
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </div>
          {/snippet}
        </editor.Field>

        <div class="space-y-4">
          <h4 class="text-sm font-semibold text-foreground">Net time after breaks</h4>
          <div class="grid gap-4 sm:grid-cols-2">
            <editor.Field name={`days[${index}].hours`}>
              {#snippet children(field)}
                {@const errors = messages(field.state.meta.errors, field.name)}
                <div class="grid gap-1.5">
                  <Field.Field data-invalid={errors.length ? true : undefined}>
                    <Field.Label class="text-sm font-normal text-foreground" for={field.name}>Net hours</Field.Label>
                    <Input class="w-full"
                      aria-invalid={errors.length ? true : undefined}
                      id={field.name}
                      max={24}
                      min={0}
                      name={field.name}
                      type="number"
                      value={field.state.value}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(Number(event.currentTarget.value))}
                    />
                    {#if errors.length}
                      <Field.Error errors={errors.map((message) => ({ message }))} />
                    {/if}
                  </Field.Field>
                </div>
              {/snippet}
            </editor.Field>
            <editor.Field name={`days[${index}].minutes`}>
              {#snippet children(field)}
                {@const errors = messages(field.state.meta.errors, field.name)}
                <div class="grid gap-1.5">
                  <Field.Field data-invalid={errors.length ? true : undefined}>
                    <Field.Label class="text-sm font-normal text-foreground" for={field.name}>Net minutes</Field.Label>
                    <Input class="w-full"
                      aria-invalid={errors.length ? true : undefined}
                      id={field.name}
                      max={59}
                      min={0}
                      name={field.name}
                      type="number"
                      value={field.state.value}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(Number(event.currentTarget.value))}
                    />
                    {#if errors.length}
                      <Field.Error errors={errors.map((message) => ({ message }))} />
                    {/if}
                  </Field.Field>
                </div>
              {/snippet}
            </editor.Field>
          </div>
        </div>

        <editor.Field name={`days[${index}].accomplishments`}>
          {#snippet children(field)}
            {@const errors = messages(field.state.meta.errors, field.name)}
            <div class="grid gap-1.5">
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label class="text-sm font-normal text-foreground" for={field.name}>Accomplishments</Field.Label>
                <Textarea class="w-full"
                  aria-invalid={errors.length ? true : undefined}
                  id={field.name}
                  name={field.name}
                  placeholder="Cleaned 1 computer."
                  rows={2}
                  value={field.state.value}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} />
                {/if}
              </Field.Field>
              <p class="text-sm leading-6 text-muted-foreground">
                Use the past tense and add the quantity. Example: “Cleaned 1 computer.”
              </p>
            </div>
          {/snippet}
        </editor.Field>
      </div>
    </section>
  {/each}

  {#if failure?.errors?.["days"]}
    <Field.Error errors={failure.errors["days"].map((message) => ({ message }))} />
  {/if}
</div>
