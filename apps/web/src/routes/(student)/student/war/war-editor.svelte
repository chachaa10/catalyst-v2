<script lang="ts">
  import { untrack } from "svelte";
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

  type DayErrorKeys =
    | "accomplishments"
    | "hours"
    | "minutes"
    | "timeIn"
    | "timeOut";

  const dayErrors = (index: number): Partial<Record<DayErrorKeys, unknown>> => {
    const days = $errors.days as unknown;
    if (!Array.isArray(days)) {
      return {};
    }
    return (days[index] ?? {}) as Partial<Record<DayErrorKeys, unknown>>;
  };

  let noteId = $state("");
  let copied = $state("");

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
            <NativeSelect class="w-full" id="journal-note" bind:value={noteId}>
              <NativeSelectOption value="">Select a note</NativeSelectOption>
              {#each noteOptions as note (note.id)}
                <NativeSelectOption value={note.id}>
                  {formatDate(note.entryDate)} · {note.body.slice(0, 48)}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <Button disabled={!noteId} onclick={copyNote} type="button" variant="outline">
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
            Enter the net time after breaks. Catalyst adds the weekly total.
          </CardDescription>
        </CardHeader>
        <CardContent class="grid gap-4">
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div class="grid gap-1.5">
              <Label for={`time-in-${index}`}>Time in</Label>
              <Input id={`time-in-${index}`} type="time" bind:value={day.timeIn} />
              <Field.Error errors={fieldErrors(dayErrors(index).timeIn)} />
            </div>
            <div class="grid gap-1.5">
              <Label for={`time-out-${index}`}>Time out</Label>
              <Input id={`time-out-${index}`} type="time" bind:value={day.timeOut} />
              <Field.Error errors={fieldErrors(dayErrors(index).timeOut)} />
            </div>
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
        type="submit"
        variant="ghost"
      >
        Delete the draft
      </Button>
    {/if}
    <Button href="/student/war" type="button" variant="outline">Back to the weeks</Button>
    <Button type="submit">
      {$submitting ? "Saving…" : "Save the draft"}
    </Button>
  </FormActions>

  <Banner
    description="Saving a draft or printing it does not add hours. Hours count after the adviser records a signed report."
    tone="info"
  />
</form>
