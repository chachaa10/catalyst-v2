<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { formatDate } from "#lib/ojt/format.js";
  import type { JournalEntry } from "#lib/ojt/views.js";

  import type { JournalFailure } from "./journal-data.js";

  interface Props {
    entry: JournalEntry;
    assignment: string;
    failure: JournalFailure | null;
    onSave: (values: {
      body: string;
      entryDate: string;
      entryId: string;
    }) => Promise<boolean>;
    onDelete: (entryId: string) => Promise<boolean>;
  }

  let { entry, assignment, failure, onSave, onDelete }: Props = $props();

  const edit = createForm(() => ({
    defaultValues: {
      body: entry.body,
      entryDate: entry.entryDate,
      entryId: entry.id,
    },
    onSubmit: ({ value }) => onSave(value),
  }));

  const remove = createForm(() => ({
    defaultValues: { entryId: entry.id },
    onSubmit: ({ value }) => onDelete(value.entryId),
  }));

  const ownFailure = $derived(
    failure?.values?.entryId === entry.id ? failure : null
  );
</script>

<div class="grid gap-2">
  <form
    action="?/save"
    class="grid gap-2"
    method="POST"
    onsubmit={(event) => {
      event.preventDefault();
      if (!edit.state.isSubmitting) {
        void edit.handleSubmit();
      }
    }}
  >
    <input name="assignment" type="hidden" value={assignment} />
    <edit.Field name="body">
      {#snippet children(field)}
        <Textarea
          aria-label={`Note for ${entry.entryDate}`}
          id={`journal-body-${entry.id}`}
          name={field.name}
          rows={3}
          value={field.state.value}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
        />
      {/snippet}
    </edit.Field>
    {#if ownFailure?.errors?.["body"]}
      <p class="text-[13px] font-medium text-danger" role="alert">
        {ownFailure.errors["body"][0]}
      </p>
    {/if}
    <edit.Field name="entryDate">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </edit.Field>
    <edit.Field name="entryId">
      {#snippet children(field)}
        <input name={field.name} type="hidden" value={field.state.value} />
      {/snippet}
    </edit.Field>
    <div class="flex justify-end">
      <Button disabled={edit.state.isSubmitting} type="submit" variant="outline">
        Save the change
      </Button>
    </div>
  </form>

  <remove.Field name="entryId">
    {#snippet children(field)}
      <form
        action="?/delete"
        method="POST"
        onsubmit={(event) => {
          event.preventDefault();
          if (!remove.state.isSubmitting) {
            void remove.handleSubmit();
          }
        }}
      >
        <input name="assignment" type="hidden" value={assignment} />
        <input name={field.name} type="hidden" value={field.state.value} />
        <Button disabled={remove.state.isSubmitting} type="submit" variant="ghost">
          Delete the note
        </Button>
      </form>
    {/snippet}
  </remove.Field>

  <p class="text-[13px] text-muted-foreground">
    Written for {formatDate(entry.entryDate)}. Only you can read this note.
  </p>
</div>
