<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";

  import { FormActions } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";

  import type { PageProps } from "./$types";
  import { postingDraftSchema } from "@/routes/(employer)/employer/postings/schemas.js";
  import { employerKey } from "@/routes/(employer)/employer/employer-scope.js";
  import {
    employerBody,
    employerOptions,
    employerWrite,
  } from "@/routes/(employer)/employer/employer-query.js";

  type Data = PageProps["data"];

  interface Confirmed {
    canEdit: boolean;
    lock: Data["lock"];
    posting: Data["posting"];
    programLabel: string;
    publishBlock: Data["publishBlock"];
    recruitmentBlock: string | null;
    values: Data["values"];
  }

  interface Props {
    confirmed: Confirmed;
    data: Data;
    kept: Record<string, string> | undefined;
  }

  let { confirmed, data, kept }: Props = $props();

  const client = useQueryClient();
  const scope = $derived(data.scope);

  const options = $derived(
    employerOptions({
      client,
      initialData: {
        canEdit: data.canEdit,
        lock: data.lock,
        posting: data.posting,
        programLabel: data.programLabel,
        publishBlock: data.publishBlock,
        recruitmentBlock: data.recruitmentBlock,
        values: data.values,
      },
      params: { posting: data.posting.id },
      parts: ["posting", data.posting.id],
      scope,
      url: `/employer/data/postings/${data.posting.id}`,
    })
  );

  const posting = $derived(confirmed.posting);
  const listKey = $derived(employerKey(scope, "postings", ""));
  const alsoInvalidate = $derived([listKey]);
  let updateProblem = $state("");
  let updateMessage = $state("");

  const updateForm = createForm(() => ({
    defaultValues: {
      applicationDeadline:
        kept?.["applicationDeadline"] ?? data.values.applicationDeadline,
      conditions: kept?.["conditions"] ?? data.values.conditions,
      description: kept?.["description"] ?? data.values.description,
      endsAt: kept?.["endsAt"] ?? data.values.endsAt,
      location: kept?.["location"] ?? data.values.location,
      programId: posting.programId,
      slots: String(kept?.["slots"] ?? data.values.slots),
      startsAt: kept?.["startsAt"] ?? data.values.startsAt,
      title: kept?.["title"] ?? data.values.title,
      workMode: posting.workMode,
    },
    onSubmit: async ({ value }) => {
      updateProblem = "";
      updateMessage = "";

      const result = await employerWrite({
        action: "update",
        alsoInvalidate,
        body: employerBody(scope, {
          ...value,
          applicationDeadline: value.applicationDeadline,
          endsAt: value.endsAt,
          startsAt: value.startsAt,
        }),
        client,
        optimistic: (current: Omit<Data, "actor" | "scope" | "user">) => ({
          ...current,
          posting: {
            ...current.posting,
            conditions: value.conditions.length > 0 ? value.conditions : null,
            description: value.description,
            location: value.location,
            slots: Number(value.slots),
            title: value.title,
            workMode: value.workMode,
          },
        }),
        queryKey: options.queryKey,
      });

      if ("outcome" in result && result.outcome !== undefined) {
        updateMessage =
          result.outcome.status === "unchanged"
            ? "The posting is already saved. No changes made."
            : (result.outcome.message ?? "The posting is saved.");

        return;
      }

      if ("failure" in result && result.failure !== undefined) {
        updateProblem = result.failure.error;

        return;
      }

      updateProblem =
        "The result is unknown. Reopen the posting before you act again.";
    },
    validators: { onBlur: postingDraftSchema, onSubmit: postingDraftSchema },
  }));
</script>

<Card>
  <CardHeader>
    <CardTitle class="text-lg font-semibold">
      {confirmed.lock.locked ? "What you can still do" : "Edit the posting"}
    </CardTitle>
    <CardDescription>
      {#if confirmed.canEdit}
        The program stays fixed. The dates use Philippine time.
      {:else}
        {confirmed.lock.reason}
      {/if}
    </CardDescription>
  </CardHeader>
  <CardContent class="space-y-4">
    {#if confirmed.lock.locked}
      <ul class="grid gap-1.5 text-sm text-foreground">
        {#each confirmed.lock.stillAllowed as step (step)}
          <li class="flex gap-2">
            <span aria-hidden="true" class="text-muted-foreground">•</span>
            <span>{step}</span>
          </li>
        {/each}
      </ul>
    {/if}
    <form
      action="?/update"
      class="grid gap-4"
      method="POST"
      novalidate
      onsubmit={(event) => {
        event.preventDefault();
        if (updateForm.state.isSubmitting) {
          return;
        }
        void updateForm.handleSubmit();
      }}
    >
      <input name="assignment" type="hidden" value={scope.assignmentId} />
      <input name="company" type="hidden" value={scope.companyId} />
      <input name="programId" type="hidden" value={posting.programId} />

      <div class="grid gap-3 sm:grid-cols-2">
        <updateForm.Field name="title">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-title">Title</Field.Label>
              <Input
                disabled={!confirmed.canEdit}
                id="edit-title"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>
        <updateForm.Field name="location">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-location">Place</Field.Label>
              <Input
                disabled={!confirmed.canEdit}
                id="edit-location"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>
      </div>

      <updateForm.Field name="description">
        {#snippet children(field)}
          <Field.Field>
            <Field.Label for="edit-description">Description</Field.Label>
            <Textarea
              disabled={!confirmed.canEdit}
              id="edit-description"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              rows={3}
              value={field.state.value}
            />
          </Field.Field>
        {/snippet}
      </updateForm.Field>

      <updateForm.Field name="conditions">
        {#snippet children(field)}
          <Field.Field>
            <Field.Label for="edit-conditions">Conditions</Field.Label>
            <Input
              disabled={!confirmed.canEdit}
              id="edit-conditions"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              value={field.state.value}
            />
          </Field.Field>
        {/snippet}
      </updateForm.Field>

      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <updateForm.Field name="workMode">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-mode">Work mode</Field.Label>
              <NativeSelect
                class="w-full"
                disabled={!confirmed.canEdit}
                id="edit-mode"
                name={field.name}
                onchange={(event) =>
                  field.handleChange(event.currentTarget.value as "onsite" | "remote" | "hybrid")}
                value={field.state.value}
              >
                <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
                <NativeSelectOption value="remote">Remote</NativeSelectOption>
                <NativeSelectOption value="hybrid">Hybrid</NativeSelectOption>
              </NativeSelect>
            </Field.Field>
          {/snippet}
        </updateForm.Field>
        <updateForm.Field name="slots">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-slots">Slots</Field.Label>
              <Input
                disabled={!confirmed.canEdit}
                id="edit-slots"
                min={1}
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="number"
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>
        <updateForm.Field name="startsAt">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-start">Starts</Field.Label>
              <Input
                disabled={!confirmed.canEdit}
                id="edit-start"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="date"
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>
        <updateForm.Field name="endsAt">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-end">Ends</Field.Label>
              <Input
                disabled={!confirmed.canEdit}
                id="edit-end"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="date"
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>
      </div>

      <updateForm.Field name="applicationDeadline">
        {#snippet children(field)}
          <Field.Field>
            <Field.Label for="edit-deadline">Application deadline</Field.Label>
            <Input
              class="sm:max-w-56"
              disabled={!confirmed.canEdit}
              id="edit-deadline"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              type="date"
              value={field.state.value}
            />
          </Field.Field>
        {/snippet}
      </updateForm.Field>

      <FormActions>
        <Button
          disabled={!confirmed.canEdit || updateForm.state.isSubmitting}
          type="submit"
          variant="outline"
        >
          Save the change
        </Button>
      </FormActions>
      {#if updateMessage}
        <p class="text-[13px] font-medium text-success" role="status">{updateMessage}</p>
      {/if}
      {#if updateProblem}
        <p class="text-[13px] font-medium text-destructive" role="alert">{updateProblem}</p>
      {/if}
    </form>
  </CardContent>
</Card>
