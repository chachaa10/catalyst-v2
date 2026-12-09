<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { onMount, tick } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    FormActions,
    LiveRegion
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { formatDate } from "#lib/ojt/format.js";
  import { weekDays } from "#lib/ojt/week.js";
import WarDailyWork from "./war-daily-work.svelte";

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

  interface WriteFailure {
    error: string;
    errors?: Record<string, string[]> | undefined;
    values?: DraftFailure["values"] | undefined;
  }

  type WriteOutcome =
    | {
        kind: "saved" | "deleted" | "signed";
        message?: string | undefined;
        reportId: string;
        status: "changed";
      }
    | { kind: "saved"; reportId: string; status: "unchanged" };

  const toDraftFailure = (value: WriteFailure) => {
    const failure: DraftFailure = { error: value.error };

    if (value.errors !== undefined) {
      failure.errors = value.errors;
    }

    if (value.values !== undefined) {
      failure.values = value.values;
    }

    return failure;
  };

  const toDraftOutcome = (value: WriteOutcome) => {
    if (value.status === "unchanged") {
      const unchanged: DraftOutcome = {
        kind: "saved",
        reportId: value.reportId,
        status: "unchanged",
      };

      return unchanged;
    }

    const outcome: DraftOutcome = {
      kind: value.kind,
      reportId: value.reportId,
      status: "changed",
    };

    if (value.message !== undefined) {
      outcome.message = value.message;
    }

    return outcome;
  };

  const isWriteFailure = (result: {
    ok: boolean;
    failure?: WriteFailure | undefined;
  }): result is { ok: false; failure: WriteFailure } =>
    !result.ok && result.failure !== undefined;

  const isWriteOutcome = (result: {
    ok: boolean;
    outcome?: WriteOutcome | undefined;
  }): result is { ok: true; outcome: WriteOutcome } =>
    result.ok && result.outcome !== undefined;

  const client = useQueryClient();
  const days = $derived(weekDays(initialForm.weekStart));

  const editor = createForm(() => ({
    defaultValues: initialForm,
    onSubmit: async ({ value, formApi }) => {
      const result = await sendDraftAction(action, scope.assignmentId, value);

      if (isWriteFailure(result)) {
        failure = toDraftFailure(result.failure);

        return;
      }

      failure = null;

      if (!isWriteOutcome(result)) {
        status = "Could not save the draft. Try again.";

        return;
      }

      const outcome = toDraftOutcome(result.outcome);

      if (outcome.status === "unchanged") {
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

  onMount(() => {
    canSelectNote = true;
  });

  const values = $derived(editorValues.current);

  const noteOptions = $derived(
    journalNotes.toSorted((left, right) =>
      right.entryDate.localeCompare(left.entryDate)
    )
  );

  const messageSchema = z.union([
    z.string(),
    z.object({ message: z.string() }).transform((entry) => entry.message),
  ]);

  const messages = (errors: readonly unknown[], name: string) => {
    const clientMessages = errors.map((entry) => {
      const parsed = messageSchema.safeParse(entry);

      return parsed.success ? parsed.data : String(entry);
    });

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
    const { submitter } = event;

    const formAction =
      submitter !== null && "formAction" in submitter
        ? z.string().safeParse(submitter.formAction)
        : null;

    if (formAction?.success && formAction.data.includes("deleteDraft")) {
      void removeDraft();

      return;
    }

    void editor.handleSubmit();
  };
</script>

<form
  action={action}
  class="w-full space-y-8"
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

  <section aria-labelledby="week-heading" class="space-y-4">
    <div class="space-y-1">
      <h2
        id="week-heading"
        class="text-base font-semibold text-wallet-deep"
      >
        The week
      </h2>
      <p class="text-sm text-muted-foreground">
        Prefilled from your placement. Check the week number and the dates.
      </p>
    </div>
    <div class="grid gap-4 sm:grid-cols-2">
      <editor.Field name="weekNumber">
        {#snippet children(field)}
          {@const errors = messages(field.state.meta.errors, field.name)}
          <div class="grid gap-1.5">
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label class="text-sm font-normal text-foreground" for="week-number"
                >Week number</Field.Label
              >
              <Input
                class="w-full"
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
              <Field.Label class="text-sm font-normal text-foreground" for="week-start"
                >Week start</Field.Label
              >
              <Input
                class="w-full"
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
              <Field.Label class="text-sm font-normal text-foreground" for="week-end"
                >Week end</Field.Label
              >
              <Input
                class="w-full"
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
              <Field.Label class="text-sm font-normal text-foreground" for="department"
                >Department</Field.Label
              >
              <Input
                class="w-full"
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
              <Field.Label
                class="text-sm font-normal text-foreground"
                for="supervisor-name">Supervisor name</Field.Label
              >
              <Input
                class="w-full"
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
              <Field.Label
                class="text-sm font-normal text-foreground"
                for="supervisor-contact">Supervisor contact</Field.Label
              >
              <Input
                class="w-full"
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
    </div>
  </section>

  <section aria-labelledby="journal-note-heading" class="space-y-4">
    <div class="space-y-1">
      <h2
        id="journal-note-heading"
        class="text-sm font-semibold text-muted-foreground"
      >
        Copy a private note
      </h2>
      <p class="text-sm text-muted-foreground">
        Only you can read the journal. The copied text becomes part of this
        report.
      </p>
    </div>
    <div class="grid gap-4">
      {#if noteOptions.length === 0}
        <p class="text-sm text-muted-foreground">
          No journal note yet. Write the tasks in the day rows below.
        </p>
      {:else}
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div class="grid flex-1 gap-1.5">
            <Label class="text-sm font-normal text-foreground" for="journal-note"
              >Journal note</Label
            >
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
    </div>
  </section>

  <WarDailyWork {days} {editor} {failure} {messages} values={values} />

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
      variant="link"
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
