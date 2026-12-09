<script lang="ts">
  import type {
    FormAsyncValidateOrFn,
    FormValidateOrFn,
    SvelteFormApi,
  } from "@tanstack/svelte-form";

  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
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

<div class="space-y-3">
  <div class="flex flex-wrap items-baseline justify-between gap-2">
    <h2 class="text-lg font-semibold text-foreground">Daily work</h2>
    <p class="text-sm text-muted-foreground">
      Weekly total: <span class="font-semibold text-foreground">{formatDuration(totalMinutes)}</span>
    </p>
  </div>

  {#each values.days.keys() as index (index)}
    <Card>
      <CardHeader class="gap-1">
        <CardTitle class="text-base font-semibold">
          {days[index]?.label ?? "Day"} · {formatDate(days[index]?.date ?? "")}
        </CardTitle>
        <CardDescription>
          Add the time ranges, then the net time after breaks. Catalyst adds the
          weekly total.
        </CardDescription>
      </CardHeader>
      <CardContent class="grid gap-5">
        <editor.Field name={`days[${index}].timeRanges`} mode="array">
          {#snippet children(rangesField)}
            {@const errors = messages(rangesField.state.meta.errors, `days[${index}].timeRanges`)}
            <div class="grid gap-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-semibold text-foreground">Time worked</p>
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

              <ul class="grid gap-3">
                {#each rangesField.state.value as _range, rangeIndex (`${index}-${rangeIndex}`)}
                  <li class="rounded-lg border border-border bg-muted/40 p-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-[13px] font-semibold text-foreground">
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

                    <div class="mt-2 grid gap-3 sm:grid-cols-2">
                      <editor.Field name={`days[${index}].timeRanges[${rangeIndex}].start`}>
                        {#snippet children(field)}
                          <div class="grid gap-1.5">
                            <Field.Label for={field.name}>
                              Range {rangeIndex + 1} time in
                            </Field.Label>
                            <Input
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
                            <Field.Label for={field.name}>
                              Range {rangeIndex + 1} time out
                            </Field.Label>
                            <Input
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

              <p class="text-[13px] leading-5 text-muted-foreground">
                Add one range for a split shift. Leave a range empty when you did not
                work it. The ranges never set the net time below.
              </p>
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </div>
          {/snippet}
        </editor.Field>

        <div class="grid gap-3">
          <p class="text-sm font-semibold text-foreground">Net time after breaks</p>
          <div class="grid gap-3 sm:grid-cols-2">
            <editor.Field name={`days[${index}].hours`}>
              {#snippet children(field)}
                {@const errors = messages(field.state.meta.errors, field.name)}
                <div class="grid gap-1.5">
                  <Field.Field data-invalid={errors.length ? true : undefined}>
                    <Field.Label for={field.name}>Net hours</Field.Label>
                    <Input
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
                    <Field.Label for={field.name}>Net minutes</Field.Label>
                    <Input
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
                <Field.Label for={field.name}>Accomplishments</Field.Label>
                <Textarea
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
              <p class="text-[13px] leading-5 text-muted-foreground">
                Use the past tense and add the quantity. Example: “Cleaned 1 computer.”
              </p>
            </div>
          {/snippet}
        </editor.Field>
      </CardContent>
    </Card>
  {/each}

  {#if failure?.errors?.["days"]}
    <Field.Error errors={failure.errors["days"].map((message) => ({ message }))} />
  {/if}
</div>
