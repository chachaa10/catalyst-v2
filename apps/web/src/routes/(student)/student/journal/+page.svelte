<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    EmptyState,
    FormActions
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { journalEntrySchema } from "#lib/ojt/journal-schema.js";
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";
  import JournalEntryForm from "./journal-entry-form.svelte";
  import {
    journalOptions,
    writeJournal
  } from "./journal-data.js";
  import type { JournalFailure } from "./journal-data.js";

  let { data, form: actionForm }: PageProps = $props();

  const client = useQueryClient();

  const options = $derived(
    journalOptions(data.scope, { ok: true, value: data.journal.ok ? data.journal.value : [] })
  );

  const query = createQuery(() => options);

  const journalLoadFailure = $derived(
    "failure" in data.journal && data.journal.failure !== undefined
      ? data.journal.failure
      : null
  );

  const entries = $derived(
    (query.data?.ok ? query.data.value : []).toSorted((left, right) =>
      right.entryDate.localeCompare(left.entryDate)
    )
  );

  const journalFormSchema = journalEntrySchema.extend({ entryId: z.string() });

  const fieldMessageSchema = z.object({ message: z.unknown().optional() });

  const journalValuesSchema = z.object({
    body: z.string(),
    entryDate: z.string(),
    entryId: z.string(),
  });

  const journalActionSchema = z.object({
    error: z.string().optional(),
    errors: z.record(z.string(), z.array(z.string())).optional(),
    notice: z.string().optional(),
    values: journalValuesSchema.optional(),
  });

  const messages = (errors: readonly unknown[]) =>
    errors.flatMap((entry) => {
      const text = z.string().safeParse(entry);

      if (text.success) {
        return [text.data];
      }

      const object = fieldMessageSchema.safeParse(entry);

      return object.success ? [String(object.data.message ?? "")] : [String(entry)];
    });

  const initialActionForm = untrack(() =>
    journalActionSchema.safeParse(actionForm)
  );

  const initialFailure = (() => {
    if (
      !initialActionForm.success ||
      initialActionForm.data.error === undefined
    ) {
      return null;
    }

    const failure: JournalFailure = { error: initialActionForm.data.error };

    if (initialActionForm.data.errors !== undefined) {
      failure.errors = initialActionForm.data.errors;
    }

    if (initialActionForm.data.values !== undefined) {
      failure.values = initialActionForm.data.values;
    }

    return failure;
  })();

  const initialNotice = initialActionForm.success
    ? (initialActionForm.data.notice ?? "")
    : "";

  let failure = $state<JournalFailure | null>(initialFailure);
  let status = $state(initialNotice);
  let addFormElement: HTMLFormElement | undefined;

  const rememberAddForm = (element: HTMLFormElement) => {
    addFormElement = element;

    return () => {
      addFormElement = undefined;
    };
  };

  const write = async (
    action: "save" | "delete",
    values: Record<string, string>
  ) => {
    failure = null;
    status = "";
    const result = await writeJournal(client, options, data.scope, action, values);

    if (!result.ok || !("outcome" in result) || result.outcome === undefined) {
      failure =
        "failure" in result && result.failure !== undefined
          ? result.failure
          : { error: "The journal could not be saved. Try again." };

      return false;
    }

    const { outcome } = result;

    if (outcome.status === "unchanged") {
      status = "That note is already saved. No changes made.";

      return true;
    }

    status =
      outcome.kind === "deleted"
        ? "The note was deleted."
        : "The note was saved. Only you can read it.";

    return true;
  };

  const addForm = createForm(() => ({
    defaultValues: {
      body: initialFailure?.values?.body ?? "",
      entryDate: initialFailure?.values?.entryDate ?? data.today,
      entryId: "",
    },
    onSubmit: async ({ formApi, value }) => {
      if (await write("save", value)) {
        formApi.reset({ body: "", entryDate: data.today, entryId: "" });
      }
    },
    onSubmitInvalid: async () => {
      await tick();
      addFormElement
        ?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
        ?.focus();
    },
    validators: { onBlur: journalFormSchema, onSubmit: journalFormSchema },
  }));

  const saveEntry = (values: {
    body: string;
    entryDate: string;
    entryId: string;
  }) => write("save", values);

  const deleteEntry = (entryId: string) =>
    write("delete", { entryId, assignment: data.scope.assignmentId });
</script>

<svelte:head>
  <title>Journal · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    description="Write the day in your own words. The adviser cannot read the journal, and it does not count as hours."
    title="Private journal"
    titleClass="text-wallet-deep"
  />

  {#if status}
    <Banner description={status} tone="success" />
  {/if}
  {#if failure}
    <Banner description={failure.error} tone="error" />
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The journal could not refresh. Reopen the page to check your notes."
      tone="warning"
    />
  {/if}

  {#if journalLoadFailure}
    <Banner
      description={journalLoadFailure.message}
      title="The journal is not available"
      tone="warning"
    />
  {:else}
    {#if data.placement === null}
      <Banner
        description="A journal note needs a live placement. The adviser clears your initial folder first."
        title="No live placement"
        tone="warning"
      />
    {:else}
      <div class="w-full max-w-[40rem]">
        <form
          action="?/save"
          {@attach rememberAddForm}
          class="space-y-8"
          method="POST"
          novalidate
          onsubmit={(event) => {
            event.preventDefault();
            if (!addForm.state.isSubmitting) {
              failure = null;
              status = "";
              void addForm.handleSubmit();
            }
          }}
        >
          <input name="assignment" type="hidden" value={data.scope.assignmentId} />
          <section aria-labelledby="add-note-heading" class="space-y-4">
            <div class="space-y-1">
              <h2
                id="add-note-heading"
                class="text-base font-semibold text-wallet-deep"
              >
                Add a note
              </h2>
              <p class="max-w-[65ch] text-sm font-normal text-muted-foreground">
                Copy a note into a weekly report when it is ready. The report keeps its own text.
              </p>
            </div>
            <addForm.Field name="entryDate">
              {#snippet children(field)}
                {@const errors =
                  failure?.errors?.["entryDate"] ?? messages(field.state.meta.errors)}
                <div class="grid gap-1.5 sm:max-w-56">
                  <Field.Field data-invalid={errors.length ? true : undefined}>
                    <Field.Label class="text-sm font-normal text-foreground" for="entry-date">Day</Field.Label>
                    <Input
                      aria-describedby={errors.length ? "entry-date-error" : undefined}
                      aria-invalid={errors.length ? true : undefined}
                      id="entry-date"
                      name={field.name}
                      type="date"
                      value={field.state.value}
                      onblur={field.handleBlur}
                      oninput={(event) =>
                        field.handleChange(event.currentTarget.value)}
                    />
                    {#if errors.length}
                      <Field.Error
                        errors={errors.map((message) => ({ message }))}
                        id="entry-date-error"
                      />
                    {/if}
                  </Field.Field>
                </div>
              {/snippet}
            </addForm.Field>

            <addForm.Field name="body">
              {#snippet children(field)}
                {@const errors =
                  failure?.errors?.["body"] ?? messages(field.state.meta.errors)}
                <div class="grid gap-1.5">
                  <Field.Field data-invalid={errors.length ? true : undefined}>
                    <Field.Label class="text-sm font-normal text-foreground" for="entry-body">What did you do?</Field.Label>
                    <Textarea
                      aria-describedby={errors.length ? "entry-body-error" : undefined}
                      aria-invalid={errors.length ? true : undefined}
                      id="entry-body"
                      name={field.name}
                      placeholder="Installed the printer driver on 2 office computers."
                      rows={3}
                      value={field.state.value}
                      onblur={field.handleBlur}
                      oninput={(event) =>
                        field.handleChange(event.currentTarget.value)}
                    />
                    {#if errors.length}
                      <Field.Error
                        errors={errors.map((message) => ({ message }))}
                        id="entry-body-error"
                      />
                    {/if}
                  </Field.Field>
                </div>
              {/snippet}
            </addForm.Field>
            <addForm.Field name="entryId">
              {#snippet children(field)}
                <input name={field.name} type="hidden" value={field.state.value} />
              {/snippet}
            </addForm.Field>
          </section>

          <FormActions>
            <Button size="lg" type="submit">Save the note</Button>
          </FormActions>
        </form>
      </div>
    {/if}

    {#if entries.length === 0}
      <EmptyState
        class="w-full max-w-[40rem]"
        description="Notes stay private. Use them to write the weekly report faster."
        title="No note yet"
      />
    {:else}
      <section
        aria-labelledby="notes-heading"
        class="rounded-2xl bg-card p-5 sm:p-6"
      >
        <h2 id="notes-heading" class="text-lg font-semibold text-wallet-deep">
          Your notes
        </h2>
        <div class="divide-y divide-border">
          {#each entries as entry (entry.id)}
            <div class="py-5 first:pt-5 last:pb-0">
              <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3
                  class="text-base font-semibold tabular-nums text-wallet-deep"
                >
                  {formatDate(entry.entryDate)}
                </h3>
                <p class="text-sm font-normal tabular-nums text-muted-foreground">
                  Edited {formatDate(entry.updatedAt)}
                </p>
              </div>
              <JournalEntryForm
                assignment={data.scope.assignmentId}
                {entry}
                {failure}
                onDelete={deleteEntry}
                onSave={saveEntry}
              />
            </div>
          {/each}
        </div>
      </section>
    {/if}
  {/if}
</div>
