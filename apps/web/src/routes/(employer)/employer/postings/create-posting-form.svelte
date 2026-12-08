<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { QueryKey } from "@tanstack/svelte-query";

  import { FormActions } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";

  import { postingDraftSchema } from "./schemas.js";
  import type { EmployerScope } from "@/routes/(employer)/employer/employer-scope.js";
  import { employerBody, employerWrite } from "@/routes/(employer)/employer/employer-query.js";
  import type { PageProps } from "./$types";

  const keptValue = (
    values: Record<string, string> | undefined,
    key: string,
    fallback = ""
  ) => values?.[key] ?? fallback;

  const isWorkMode = (
    value: string
  ): value is "onsite" | "remote" | "hybrid" =>
    value === "onsite" || value === "remote" || value === "hybrid";

  type PostingData = PageProps["data"]["postings"];

  type ProgramData = PageProps["data"]["programs"];

  type PostingRow = Extract<PostingData, { ok: true }>["value"][number];

  type Program = Extract<ProgramData, { ok: true }>["value"][number];

  let {
    canChooseProgram,
    initialErrors,
    initialValues,
    programs,
    queryKey,
    scope,
    today,
  }: {
    canChooseProgram: boolean;
    initialErrors?: Partial<Record<string, string[]>> | undefined;
    initialValues?: Record<string, string> | undefined;
    programs: Program[];
    queryKey: QueryKey;
    scope: EmployerScope;
    today: string;
  } = $props();

  const client = useQueryClient();
  let problem = $state("");

  const defaultValues = () => ({
    applicationDeadline: keptValue(initialValues, "applicationDeadline"),
    conditions: keptValue(initialValues, "conditions"),
    description: keptValue(initialValues, "description"),
    endsAt: keptValue(initialValues, "endsAt"),
    location: keptValue(initialValues, "location"),
    programId: keptValue(initialValues, "programId"),
    slots: keptValue(initialValues, "slots", "1"),
    startsAt: keptValue(initialValues, "startsAt"),
    title: keptValue(initialValues, "title"),
    workMode: keptValue(initialValues, "workMode", "onsite"),
  });

  const draftForm = createForm(() => ({
    defaultValues: defaultValues(),
    onSubmit: async ({ value }) => {
      problem = "";

      const result = await employerWrite<PostingData>({
        action: "create",
        body: employerBody(scope, value),
        client,
        optimistic: (current) => {
          if (!current.ok) {
            return current;
          }

          const pending: PostingRow = {
            applicationCount: 0,
            applicationDeadline: value.applicationDeadline,
            companyId: scope.companyId,
            companyName: "",
            filledSlots: 0,
            id: "pending-posting",
            location: value.location,
            ojtStartYear: Number(value.startsAt.slice(0, 4)),
            programCode: programs.find((row) => row.id === value.programId)?.code ?? "",
            slots: Number(value.slots),
            status: "draft",
            title: value.title,
            workMode: isWorkMode(value.workMode) ? value.workMode : "onsite",
          };

          return { ok: true as const, value: [pending, ...current.value] };
        },
        queryKey,
      });

      if (!result.ok && result.failure !== undefined) {
        problem = result.failure.error;
      }
    },
    onSubmitInvalid: () => {
      problem = "The opening is not saved";
    },
    validators: { onBlur: postingDraftSchema, onSubmit: postingDraftSchema },
  }));

  const submitting = draftForm.useSelector((state) => state.isSubmitting);
</script>

<form
  action="?/create"
  class="grid gap-4"
  method="POST"
  novalidate
  onsubmit={(event) => {
    event.preventDefault();
    if (!canChooseProgram || submitting.current || draftForm.state.isSubmitting) {
      return;
    }
    void draftForm.handleSubmit();
  }}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="company" type="hidden" value={scope.companyId} />
  <div class="grid gap-3 sm:grid-cols-2">
    <draftForm.Field name="programId">
      {#snippet children(field)}
        {@const errors = initialErrors?.["programId"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="posting-program">Program</Field.Label>
          <NativeSelect
            class="w-full"
            disabled={!canChooseProgram}
            id="posting-program"
            name={field.name}
            onchange={(event) => field.handleChange(event.currentTarget.value)}
            value={field.state.value}
          >
            <NativeSelectOption value="">Select the program</NativeSelectOption>
            {#each programs as program (program.id)}
              <NativeSelectOption value={program.id}>
                {program.code.toUpperCase()} · {program.name}
              </NativeSelectOption>
            {/each}
          </NativeSelect>
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </draftForm.Field>
    <draftForm.Field name="location">
      {#snippet children(field)}
        {@const errors = initialErrors?.["location"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="posting-location">Place</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            id="posting-location"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </draftForm.Field>
  </div>

  <draftForm.Field name="title">
    {#snippet children(field)}
      {@const errors = initialErrors?.["title"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
      <Field.Field data-invalid={errors.length ? true : undefined}>
        <Field.Label for="posting-title">Title</Field.Label>
        <Input
          aria-invalid={errors.length ? true : undefined}
          id="posting-title"
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          value={field.state.value}
        />
        {#if errors.length}
          <Field.Error errors={errors.map((item) => ({ message: item }))} />
        {/if}
      </Field.Field>
    {/snippet}
  </draftForm.Field>

  <draftForm.Field name="description">
    {#snippet children(field)}
      {@const errors = initialErrors?.["description"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
      <Field.Field data-invalid={errors.length ? true : undefined}>
        <Field.Label for="posting-description">Description</Field.Label>
        <Textarea
          aria-invalid={errors.length ? true : undefined}
          id="posting-description"
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          rows={3}
          value={field.state.value}
        />
        {#if errors.length}
          <Field.Error errors={errors.map((item) => ({ message: item }))} />
        {/if}
      </Field.Field>
    {/snippet}
  </draftForm.Field>

  <draftForm.Field name="conditions">
    {#snippet children(field)}
      <Field.Field>
        <Field.Label for="posting-conditions">Conditions</Field.Label>
        <Input
          id="posting-conditions"
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          value={field.state.value}
        />
      </Field.Field>
    {/snippet}
  </draftForm.Field>

  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <draftForm.Field name="workMode">
      {#snippet children(field)}
        <Field.Field>
          <Field.Label for="posting-mode">Work mode</Field.Label>
          <NativeSelect
            class="w-full"
            id="posting-mode"
            name={field.name}
            onchange={(event) => field.handleChange(event.currentTarget.value as "onsite" | "remote" | "hybrid")}
            value={field.state.value}
          >
            <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
            <NativeSelectOption value="remote">Remote</NativeSelectOption>
            <NativeSelectOption value="hybrid">Hybrid</NativeSelectOption>
          </NativeSelect>
        </Field.Field>
      {/snippet}
    </draftForm.Field>
    <draftForm.Field name="slots">
      {#snippet children(field)}
        {@const errors = initialErrors?.["slots"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="posting-slots">Slots</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            id="posting-slots"
            min={1}
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            type="number"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </draftForm.Field>
    <draftForm.Field name="startsAt">
      {#snippet children(field)}
        {@const errors = initialErrors?.["startsAt"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="posting-start">Starts</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            id="posting-start"
            min={today}
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            type="date"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </draftForm.Field>
    <draftForm.Field name="endsAt">
      {#snippet children(field)}
        {@const errors = initialErrors?.["endsAt"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="posting-end">Ends</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            id="posting-end"
            min={today}
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            type="date"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </draftForm.Field>
  </div>

  <draftForm.Field name="applicationDeadline">
    {#snippet children(field)}
      {@const errors = initialErrors?.["applicationDeadline"] ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
      <Field.Field data-invalid={errors.length ? true : undefined}>
        <Field.Label for="posting-deadline">Application deadline</Field.Label>
        <Input
          aria-invalid={errors.length ? true : undefined}
          class="sm:max-w-56"
          id="posting-deadline"
          min={today}
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          type="date"
          value={field.state.value}
        />
        {#if errors.length}
          <Field.Error errors={errors.map((item) => ({ message: item }))} />
        {/if}
      </Field.Field>
    {/snippet}
  </draftForm.Field>

  <FormActions>
    <Button disabled={!canChooseProgram || submitting.current} type="submit">
      {submitting.current ? "Saving…" : "Create the draft"}
    </Button>
  </FormActions>
  {#if problem}
    <p class="text-[13px] font-medium text-destructive" role="alert">{problem}</p>
  {/if}
</form>
