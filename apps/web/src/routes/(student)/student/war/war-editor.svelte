<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { onMount, tick } from "svelte";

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
  import { formatDate, formatDuration } from "#lib/ojt/format.js";
  import { maxRangesPerDay } from "#lib/ojt/war-ranges.js";
  import type { WarDraftForm } from "#lib/ojt/war-schema.js";
  import { warDraftSchema } from "#lib/ojt/war-schema.js";
  import { weekDays } from "#lib/ojt/week.js";

  import type { JournalEntry } from "#lib/ojt/views.js";
  import type { DraftFailure, DraftOutcome } from "./draft-action.js";
  import { sendDraftAction } from "./draft-action-client.js";
  import type { StudentScope } from "./week-data.js";
  import { weekQueryKey } from "./week-data.js";

  interface Props {
    action: string;
    form: import("#lib/server/ojt/war-draft.server.js").WarDraftInput;
    journalNotes: JournalEntry[];
    scope: StudentScope;
    showDelete: boolean;
  }

  let { action, form: initialForm, journalNotes, scope, showDelete }: Props =
    $props();

  const client = useQueryClient();
  const days = $derived(weekDays(initialForm.weekStart));

  const editor = createForm(() => ({
    defaultValues: initialForm,
    onSubmit: async ({ value, formApi }) => {
      const result = await sendDraftAction(action, scope.assignmentId, value);
      if (!result.ok) {
        ({ failure } = result);
        return;
      }
      failure = null;
      if (result.outcome.status === "unchanged") {
        status = "That draft is already saved. No changes made.";
        return;
      }
      status = "";
      formApi.reset(value);
      void client.invalidateQueries({
        exact: true,
        queryKey: weekQueryKey(scope),
      });
    },
  }));

  const editorValues = editor.useSelector((state) => state.values);

  let failure = $state<DraftFailure | null>(null);
  let status = $state("");
  let noteId = $state("");
  let copied = $state("");
  let canSelectNote = $state(false);
  let editorElement: HTMLFormElement | undefined;
  const rememberEditor = (element: HTMLFormElement) => {
    editorElement = element;
    return () => {
      editorElement = undefined;
    };
  };

  onMount(() => {
    canSelectNote = true;
  });

  const values = $derived(editorValues.current);
  const totalMinutes = $derived(
    values.days.reduce(
      (total, day) => total + Number(day.hours) * 60 + Number(day.minutes),
      0
    )
  );
  const noteOptions = $derived(
    journalNotes.toSorted((left, right) =>
      right.entryDate.localeCompare(left.entryDate)
    )
  );

  const messages = (errors: readonly unknown[], name: string): string[] => {
    const clientMessages = errors.map((entry) =>
      typeof entry === "string"
        ? entry
        : ((entry as { message?: string })?.message ?? String(entry))
    );
    return [...clientMessages, ...(failure?.errors?.[name] ?? [])];
  };

  const copyNote = async () => {
    const note = noteOptions.find((entry) => entry.id === noteId);
    if (!note) {
      return;
    }
    const match = days.findIndex((row) => row.date === note.entryDate);
    const target = match === -1 ? values.days.length - 1 : match;
    editor.setFieldValue(`days[${target}].accomplishments`, note.body);
    copied = `Copied the note from ${formatDate(note.entryDate)}. The report keeps its own text.`;
    await tick();
  };

  const removeDraft = async () => {
    const result = await sendDraftAction("?/deleteDraft", scope.assignmentId);
    if (result.ok) {
      window.location.assign("/student/war");
    }
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (editor.state.isSubmitting) {
      return;
    }
    failure = null;
    status = "";
    const submitter = event.submitter as HTMLButtonElement | null;
    if (submitter?.formAction.includes("deleteDraft")) {
      void removeDraft();
      return;
    }
    void editor.handleSubmit();
  };
</script>

<form
  action={action}
  {@attach rememberEditor}
  class="space-y-6"
  method="POST"
  onsubmit={submit}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <LiveRegion message={copied} />
  <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">
    {status}
  </div>
  {#if failure}
    <Banner description={failure.error} tone="error" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The week</CardTitle>
      <CardDescription>
        Prefilled from your placement. Check the week number and the dates.
      </CardDescription>
    </CardHeader>
    <CardContent class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <editor.Field name="weekNumber">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors, field.name)}
          <div class="grid gap-1.5">
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="week-number">Week number</Field.Label>
              <Input
                aria-invalid={errors.length ? true : undefined}
                id="week-number"
                max={52}
                min={1}
                name={field.name}
                type="number"
                value={field.state.value}
                onblur={field.handleBlur}
                oninput={(event) =>
                  field.handleChange(Number(event.currentTarget.value))}
              />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          </div>
        {/snippet}
      </editor.Field>

      <editor.Field name="weekStart">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors, field.name)}
          <div class="grid gap-1.5">
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="week-start">Week start</Field.Label>
              <Input
                aria-invalid={errors.length ? true : undefined}
                id="week-start"
                name={field.name}
                type="date"
                value={field.state.value}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
              />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          </div>
        {/snippet}
      </editor.Field>

      <editor.Field name="weekEnd">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors, field.name)}
          <div class="grid gap-1.5">
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="week-end">Week end</Field.Label>
              <Input
                aria-invalid={errors.length ? true : undefined}
                id="week-end"
                name={field.name}
                type="date"
                value={field.state.value}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
              />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          </div>
        {/snippet}
      </editor.Field>

      <editor.Field name="department">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors, field.name)}
          <div class="grid gap-1.5">
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="department">Department</Field.Label>
              <Input
                id="department"
                name={field.name}
                value={field.state.value}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
              />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          </div>
        {/snippet}
      </editor.Field>

      <editor.Field name="supervisorName">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors, field.name)}
          <div class="grid gap-1.5">
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="supervisor-name">Supervisor name</Field.Label>
              <Input
                autocomplete="off"
                id="supervisor-name"
                name={field.name}
                value={field.state.value}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
              />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          </div>
        {/snippet}
      </editor.Field>

      <editor.Field name="supervisorContact">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors, field.name)}
          <div class="grid gap-1.5">
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="supervisor-contact">Supervisor contact</Field.Label>
              <Input
                autocomplete="off"
                id="supervisor-contact"
                name={field.name}
                value={field.state.value}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
              />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          </div>
        {/snippet}
      </editor.Field>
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

    {#each values.days as day, index (index)}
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
                    onclick={() =>
                      rangesField.pushValue({ end: "", start: "" })}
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
                                oninput={(event) =>
                                  field.handleChange(event.currentTarget.value)}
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
                                oninput={(event) =>
                                  field.handleChange(event.currentTarget.value)}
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
            <p class="text-sm font-semibold text-foreground">
              Net time after breaks
            </p>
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
                        oninput={(event) =>
                          field.handleChange(Number(event.currentTarget.value))}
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
                        oninput={(event) =>
                          field.handleChange(Number(event.currentTarget.value))}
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
                    oninput={(event) =>
                      field.handleChange(event.currentTarget.value)}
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

    {#if failure?.errors?.days}
      <Field.Error errors={failure.errors.days.map((message) => ({ message }))} />
    {/if}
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
    <Button class="w-full sm:w-auto" disabled={editor.state.isSubmitting} size="lg" type="submit">
      {editor.state.isSubmitting ? "Saving…" : "Save the draft"}
    </Button>
  </FormActions>

  <Banner
    description="Saving a draft or printing it does not add hours. Hours count after the adviser records a signed report."
    tone="info"
  />
</form>
