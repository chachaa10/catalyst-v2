<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";
  import type { Infer, SuperValidated } from "sveltekit-superforms";

  import {
    Banner,
    FormActions,
    LiveRegion
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { fieldErrors } from "#lib/form-errors.js";
  import { formatDate, formatDuration } from "#lib/ojt/format.js";
  import { maxRangesPerDay } from "#lib/ojt/war-ranges.js";
  import type { WarDraftForm } from "#lib/ojt/war-schema.js";
  import { warDraftSchema } from "#lib/ojt/war-schema.js";
  import { weekDays } from "#lib/ojt/week.js";

  import type { JournalEntry } from "#lib/ojt/views.js";

  interface Props {
    action: string;
    form: SuperValidated<Infer<WarDraftForm>>;
    journalNotes: JournalEntry[];
    showDelete: boolean;
  }

  let { action, form: initialForm, journalNotes, showDelete }: Props = $props();

  const form = untrack(() =>
    superForm(initialForm, {
      dataType: "json",
      validators: zod4Client(warDraftSchema)
    })
  );
  const { form: formData, enhance, errors, message, submitting } = form;

  const rows = $derived(weekDays($formData.weekStart));

  const totalMinutes = $derived(
    $formData.days.reduce(
      (total, day) => total + Number(day.hours) * 60 + Number(day.minutes),
      0
    )
  );

  const noteOptions = $derived(
    journalNotes.toSorted((left, right) =>
      right.entryDate.localeCompare(left.entryDate)
    )
  );

  type DayErrorKeys = "accomplishments" | "hours" | "minutes" | "timeRanges";

  const dayErrors = (index: number): Partial<Record<DayErrorKeys, unknown>> => {
    const days = $errors.days as unknown;
    if (!Array.isArray(days)) {
      return {};
    }
    return (days[index] ?? {}) as Partial<Record<DayErrorKeys, unknown>>;
  };

  /** Add one empty range after the ranges that the day already holds. */
  const addRange = (dayIndex: number) => {
    const day = $formData.days[dayIndex];
    if (!day || day.timeRanges.length >= maxRangesPerDay) {
      return;
    }
    day.timeRanges = [...day.timeRanges, { end: "", start: "" }];
  };

  /** Remove one range and keep the remaining ranges in their order. */
  const removeRange = (dayIndex: number, rangeIndex: number) => {
    const day = $formData.days[dayIndex];
    if (!day || day.timeRanges.length <= 1) {
      return;
    }
    day.timeRanges = day.timeRanges.filter(
      (_, index) => index !== rangeIndex
    );
  };

  let noteId = $state("");
  let copied = $state("");
  let canSelectNote = $state(false);

  // Do not accept a selection before the client can update noteId.
  onMount(() => {
    canSelectNote = true;
  });

  const copyNote = () => {
    const note = noteOptions.find((entry) => entry.id === noteId);
    if (!note) {
      return;
    }
    const match = rows.findIndex((row) => row.date === note.entryDate);
    const target = match === -1 ? $formData.days.length - 1 : match;
    $formData.days[target].accomplishments = note.body;
    copied = `Copied the note from ${formatDate(note.entryDate)}. The report keeps its own text.`;
  };
</script>

<form action={action} class="space-y-6" method="POST" use:enhance>
  <LiveRegion message={copied} />

  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The week</CardTitle>
      <CardDescription>
        Prefilled from your placement. Check the week number and the dates.
      </CardDescription>
    </CardHeader>
    <CardContent class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="grid gap-1.5">
        <Label for="week-number">Week number</Label>
        <Input
          id="week-number"
          max={52}
          min={1}
          type="number"
          bind:value={$formData.weekNumber}
        />
        <Field.Error errors={fieldErrors($errors.weekNumber)} />
      </div>

      <div class="grid gap-1.5">
        <Label for="week-start">Week start</Label>
        <Input id="week-start" type="date" bind:value={$formData.weekStart} />
        <Field.Error errors={fieldErrors($errors.weekStart)} />
      </div>

      <div class="grid gap-1.5">
        <Label for="week-end">Week end</Label>
        <Input id="week-end" type="date" bind:value={$formData.weekEnd} />
        <Field.Error errors={fieldErrors($errors.weekEnd)} />
      </div>

      <div class="grid gap-1.5">
        <Label for="department">Department</Label>
        <Input id="department" bind:value={$formData.department} />
        <Field.Error errors={fieldErrors($errors.department)} />
      </div>

      <div class="grid gap-1.5">
        <Label for="supervisor-name">Supervisor name</Label>
        <Input
          id="supervisor-name"
          autocomplete="off"
          bind:value={$formData.supervisorName}
        />
        <Field.Error errors={fieldErrors($errors.supervisorName)} />
      </div>

      <div class="grid gap-1.5">
        <Label for="supervisor-contact">Supervisor contact</Label>
        <Input
          id="supervisor-contact"
          autocomplete="off"
          bind:value={$formData.supervisorContact}
        />
        <Field.Error errors={fieldErrors($errors.supervisorContact)} />
      </div>
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Copy a private note</CardTitle>
      <CardDescription>
        Only you can read the journal. The copied text becomes part of this report.
      </CardDescription>
    </CardHeader>
    <CardContent class="grid gap-3">
      {#if noteOptions.length === 0}
        <p class="text-sm text-muted-foreground">
          No journal note yet. Write the tasks in the day rows below.
        </p>
      {:else}
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div class="grid flex-1 gap-1.5">
            <Label for="journal-note">Journal note</Label>
            <NativeSelect
              class="w-full"
              disabled={!canSelectNote}
              id="journal-note"
              bind:value={noteId}
            >
              <NativeSelectOption value="">Select a note</NativeSelectOption>
              {#each noteOptions as note (note.id)}
                <NativeSelectOption value={note.id}>
                  {formatDate(note.entryDate)} · {note.body.slice(0, 48)}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <Button
            class="w-full sm:w-auto"
            disabled={!noteId}
            onclick={copyNote}
            size="lg"
            type="button"
            variant="outline"
          >
            Copy into the day
          </Button>
        </div>
      {/if}
    </CardContent>
  </Card>

  <div class="space-y-3">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-lg font-semibold text-foreground">Daily work</h2>
      <p class="text-sm text-muted-foreground">
        Weekly total: <span class="font-semibold text-foreground">{formatDuration(totalMinutes)}</span>
      </p>
    </div>

    {#each $formData.days as day, index (index)}
      <Card>
        <CardHeader class="gap-1">
          <CardTitle class="text-base font-semibold">
            {rows[index]?.label ?? "Day"} · {formatDate(rows[index]?.date ?? "")}
          </CardTitle>
          <CardDescription>
            Add the time ranges, then the net time after breaks. Catalyst adds the
            weekly total.
          </CardDescription>
        </CardHeader>
        <CardContent class="grid gap-5">
          <div class="grid gap-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-semibold text-foreground">Time worked</p>
              <Button
                disabled={day.timeRanges.length >= maxRangesPerDay}
                onclick={() => addRange(index)}
                size="lg"
                type="button"
                variant="outline"
              >
                Add a time range
              </Button>
            </div>

            <ul class="grid gap-3">
              {#each day.timeRanges as range, rangeIndex (`${index}-${rangeIndex}`)}
                <li class="rounded-lg border border-border bg-muted/40 p-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-[13px] font-semibold text-foreground">
                      Range {rangeIndex + 1}
                    </p>
                    {#if day.timeRanges.length > 1}
                      <Button
                        aria-label={`Remove range ${rangeIndex + 1} of ${rows[index]?.label ?? "this day"}`}
                        onclick={() => removeRange(index, rangeIndex)}
                        size="lg"
                        type="button"
                        variant="ghost"
                      >
                        Remove
                      </Button>
                    {/if}
                  </div>

                  <div class="mt-2 grid gap-3 sm:grid-cols-2">
                    <div class="grid gap-1.5">
                      <Label for={`time-start-${index}-${rangeIndex}`}>
                        Range {rangeIndex + 1} time in
                      </Label>
                      <Input
                        id={`time-start-${index}-${rangeIndex}`}
                        type="time"
                        bind:value={range.start}
                      />
                    </div>
                    <div class="grid gap-1.5">
                      <Label for={`time-end-${index}-${rangeIndex}`}>
                        Range {rangeIndex + 1} time out
                      </Label>
                      <Input
                        id={`time-end-${index}-${rangeIndex}`}
                        type="time"
                        bind:value={range.end}
                      />
                    </div>
                  </div>
                </li>
              {/each}
            </ul>

            <p class="text-[13px] leading-5 text-muted-foreground">
              Add one range for a split shift. Leave a range empty when you did not
              work it. The ranges never set the net time below.
            </p>
            <Field.Error errors={fieldErrors(dayErrors(index).timeRanges)} />
          </div>

          <div class="grid gap-3">
            <p class="text-sm font-semibold text-foreground">
              Net time after breaks
            </p>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="grid gap-1.5">
                <Label for={`hours-${index}`}>Net hours</Label>
                <Input
                  id={`hours-${index}`}
                  max={24}
                  min={0}
                  type="number"
                  bind:value={day.hours}
                />
                <Field.Error errors={fieldErrors(dayErrors(index).hours)} />
              </div>
              <div class="grid gap-1.5">
                <Label for={`minutes-${index}`}>Net minutes</Label>
                <Input
                  id={`minutes-${index}`}
                  max={59}
                  min={0}
                  type="number"
                  bind:value={day.minutes}
                />
                <Field.Error errors={fieldErrors(dayErrors(index).minutes)} />
              </div>
            </div>
          </div>

          <div class="grid gap-1.5">
            <Label for={`accomplishments-${index}`}>Accomplishments</Label>
            <Textarea
              id={`accomplishments-${index}`}
              placeholder="Cleaned 1 computer."
              rows={2}
              bind:value={day.accomplishments}
            />
            <p class="text-[13px] leading-5 text-muted-foreground">
              Use the past tense and add the quantity. Example: “Cleaned 1 computer.”
            </p>
            <Field.Error errors={fieldErrors(dayErrors(index).accomplishments)} />
          </div>
        </CardContent>
      </Card>
    {/each}

    <Field.Error errors={fieldErrors($errors.days)} />
  </div>

  <FormActions>
    {#if showDelete}
      <Button
        formaction="?/deleteDraft"
        formnovalidate
        size="lg"
        type="submit"
        variant="ghost"
      >
        Delete the draft
      </Button>
    {/if}
    <Button
      class="w-full sm:w-auto"
      href="/student/war"
      size="lg"
      type="button"
      variant="outline"
    >
      Back to the weeks
    </Button>
    <Button class="w-full sm:w-auto" size="lg" type="submit">
      {$submitting ? "Saving…" : "Save the draft"}
    </Button>
  </FormActions>

  <Banner
    description="Saving a draft or printing it does not add hours. Hours count after the adviser records a signed report."
    tone="info"
  />
</form>
