<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod";

  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { toManilaDateTimeInput } from "#lib/ojt/manila.js";
  import type { AnnouncementView } from "#lib/ojt/views.js";

  import { postAdviserAction } from "@/routes/(adviser)/adviser/adviser-action.js";
  import {
    announcementRemoveSchema,
    announcementUpdateSchema,
  } from "@/routes/(adviser)/adviser/adviser-schemas.js";

  let { notice, scope }: {
    notice: AnnouncementView;
    scope: { assignmentId: string; role: string; userId: string };
  } = $props();

  const limits = {
    titleMax: 80,
    bodyMax: 1000,
  };

  let updateFailure = $state("");
  let removeFailure = $state("");

  const updateDefaults = () => ({
    assignment: scope.assignmentId,
    announcementId: notice.id,
    body: notice.body,
    endsAt: toManilaDateTimeInput(notice.endsAt),
    title: notice.title,
  });

  const updateForm = createForm(() => ({
    defaultValues: updateDefaults(),
    onSubmit: async ({ value }) => {
      const answer = await postAdviserAction("update", value, scope.assignmentId);
      updateFailure = answer.ok ? "" : (answer.message ?? "");
    },
    validators: {
      onChange: announcementUpdateSchema,
      onSubmit: announcementUpdateSchema,
    },
  }));

  const removeForm = createForm(() => ({
    defaultValues: {
      assignment: scope.assignmentId,
      announcementId: notice.id,
      reason: "",
    },
    onSubmit: async ({ value, formApi }) => {
      const answer = await postAdviserAction("remove", value, scope.assignmentId);

      if (!answer.ok) {
        removeFailure = answer.message ?? "";

        return;
      }

      removeFailure = "";
      formApi.reset({
        assignment: scope.assignmentId,
        announcementId: notice.id,
        reason: "",
      });
    },
    validators: {
      onChange: announcementRemoveSchema,
      onSubmit: announcementRemoveSchema,
    },
  }));

  const updateMeta = updateForm.useSelector((state) => state.fieldMeta);
  const removeMeta = removeForm.useSelector((state) => state.fieldMeta);
  const updateBusy = updateForm.useSelector((state) => state.isSubmitting);
  const removeBusy = removeForm.useSelector((state) => state.isSubmitting);

  const fieldMessagesSchema = z.array(
    z.object({ message: z.string().optional() }).loose()
  );

  const fieldMetaSchema = z.record(z.string(), fieldMessagesSchema);

  type FieldMetaInput = Parameters<typeof fieldMetaSchema.safeParse>[0];

  const errorOf = (meta: FieldMetaInput, field: string) => {
    const parsed = fieldMetaSchema.safeParse(meta ?? {});

    if (!parsed.success) {
      return "";
    }

    return (
      parsed.data[field]
        ?.map((entry) => entry.message ?? "")
        .find((message) => message.length > 0) ?? ""
    );
  };
</script>

<form
  action="?/update"
  class="grid gap-3 border-t border-border pt-3"
  method="POST"
  novalidate
  onsubmit={(event) => {
    event.preventDefault();
    if (!updateBusy.current) {
      void updateForm.handleSubmit();
    }
  }}
>
  <updateForm.Field name="announcementId">
    {#snippet children(field)}
      <input name={field.name} type="hidden" value={field.state.value} />
    {/snippet}
  </updateForm.Field>
  <updateForm.Field name="assignment">
    {#snippet children(field)}
      <input name={field.name} type="hidden" value={field.state.value} />
    {/snippet}
  </updateForm.Field>
  <updateForm.Field name="title">
    {#snippet children(field)}
      {@const error = errorOf(updateMeta.current, "title")}
      <Field.Field data-invalid={error ? true : undefined}>
        <Field.Label for={`title-${notice.id}`}>Title</Field.Label>
        <Input
          aria-describedby={error ? `title-${notice.id}-error` : undefined}
          aria-invalid={error ? "true" : undefined}
          id={`title-${notice.id}`}
          maxlength={limits.titleMax}
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          value={field.state.value}
        />
        {#if error}
          <Field.Error id={`title-${notice.id}-error`} errors={[{ message: error }]} />
        {/if}
      </Field.Field>
    {/snippet}
  </updateForm.Field>
  <updateForm.Field name="body">
    {#snippet children(field)}
      {@const error = errorOf(updateMeta.current, "body")}
      <Field.Field data-invalid={error ? true : undefined}>
        <Field.Label for={`body-${notice.id}`}>Notice</Field.Label>
        <Textarea
          aria-describedby={error ? `body-${notice.id}-error` : undefined}
          aria-invalid={error ? "true" : undefined}
          id={`body-${notice.id}`}
          maxlength={limits.bodyMax}
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          rows={3}
          value={field.state.value}
        />
        {#if error}
          <Field.Error id={`body-${notice.id}-error`} errors={[{ message: error }]} />
        {/if}
      </Field.Field>
    {/snippet}
  </updateForm.Field>
  <updateForm.Field name="endsAt">
    {#snippet children(field)}
      <Field.Field>
        <Field.Label for={`ends-${notice.id}`}>Ends on</Field.Label>
        <Input
          id={`ends-${notice.id}`}
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          type="datetime-local"
          value={field.state.value}
        />
        <p class="text-[13px] text-muted-foreground">
          Leave it empty to remove the end date.
        </p>
      </Field.Field>
    {/snippet}
  </updateForm.Field>
  <div class="flex justify-end">
    <Button disabled={updateBusy.current} type="submit" variant="outline">Save the change</Button>
  </div>
  {#if updateFailure}
    <p class="text-[13px] font-medium text-destructive" role="alert">{updateFailure}</p>
  {/if}
</form>

<form
  action="?/remove"
  class="grid gap-3 border-t border-border pt-3"
  method="POST"
  novalidate
  onsubmit={(event) => {
    event.preventDefault();
    if (!removeBusy.current) {
      void removeForm.handleSubmit();
    }
  }}
>
  <removeForm.Field name="announcementId">
    {#snippet children(field)}
      <input name={field.name} type="hidden" value={field.state.value} />
    {/snippet}
  </removeForm.Field>
  <removeForm.Field name="assignment">
    {#snippet children(field)}
      <input name={field.name} type="hidden" value={field.state.value} />
    {/snippet}
  </removeForm.Field>
  <removeForm.Field name="reason">
    {#snippet children(field)}
      {@const error = errorOf(removeMeta.current, "reason")}
      <Field.Field data-invalid={error ? true : undefined}>
        <Field.Label for={`reason-${notice.id}`}>Remove the notice</Field.Label>
        <Input
          aria-describedby={error ? `reason-${notice.id}-error` : undefined}
          aria-invalid={error ? "true" : undefined}
          id={`reason-${notice.id}`}
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          placeholder="The hours check moved to next week."
          value={field.state.value}
        />
        {#if error}
          <Field.Error id={`reason-${notice.id}-error`} errors={[{ message: error }]} />
        {:else}
          <p class="text-[13px] text-muted-foreground">
            Write a reason with 10 characters or more. It stays on record.
          </p>
        {/if}
      </Field.Field>
    {/snippet}
  </removeForm.Field>
  <div class="flex justify-end">
    <Button disabled={removeBusy.current} type="submit" variant="ghost">Remove the notice</Button>
  </div>
  {#if removeFailure}
    <p class="text-[13px] font-medium text-destructive" role="alert">{removeFailure}</p>
  {/if}
</form>
