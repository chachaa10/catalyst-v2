<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import CircleXIcon from "@lucide/svelte/icons/circle-x";
  import Clock3Icon from "@lucide/svelte/icons/clock-3";
  import InfoIcon from "@lucide/svelte/icons/info";
  import SendIcon from "@lucide/svelte/icons/send";

  import {
    Banner,
    EmptyState,
    FormActions,
    StatusBadge
  } from "#lib/components/app/index.js";
  import type { IconComponent, StatusTone } from "#lib/components/app/types.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import {
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";
  import {
    requestOptions,
    writeRequest
  } from "./request-data.js";
  import type { RequestFailure } from "./request-data.js";
  import { dataRequestOptions, dataRequestSchema } from "./schema.js";

  const requestFailureSchema = z.object({
    error: z.string(),
    errors: z.record(z.string(), z.array(z.string())).optional(),
    values: z.object({ details: z.string(), type: z.string() }).optional(),
  });

  interface RequestFailureSource {
    error?: string;
    errors?: Record<string, string[]>;
    values?: { details: string; type: string };
  }

  const failureOf = (value: RequestFailureSource | null | undefined) => {
    const parsed = requestFailureSchema.safeParse(value);

    if (!parsed.success) {
      return null;
    }

    const { error, errors, values } = parsed.data;
    const failure: RequestFailure = { error };

    if (errors !== undefined) {
      failure.errors = errors;
    }

    if (values !== undefined) {
      failure.values = values;
    }

    return failure;
  };

  const requestStatusSchema = z.enum([
    "approved",
    "pending",
    "rejected",
    "submitted",
  ]);

  const requestTones = {
    approved: "success",
    pending: "warning",
    rejected: "danger",
    submitted: "warning",
  } satisfies Partial<Record<z.infer<typeof requestStatusSchema>, StatusTone>>;

  const toneFor = (status: string) => {
    const parsed = requestStatusSchema.safeParse(status);

    return parsed.success ? requestTones[parsed.data] ?? "neutral" : "neutral";
  };

  const requestIcons = {
    approved: CircleCheckIcon,
    pending: Clock3Icon,
    rejected: CircleXIcon,
    submitted: SendIcon,
  } satisfies Partial<
    Record<z.infer<typeof requestStatusSchema>, IconComponent>
  >;

  const iconFor = (status: string) => {
    const parsed = requestStatusSchema.safeParse(status);

    return parsed.success ? requestIcons[parsed.data] ?? InfoIcon : InfoIcon;
  };

  let { data, form: actionForm }: PageProps = $props();

  const client = useQueryClient();
  const options = $derived(requestOptions(data.scope, data.requests));
  const query = createQuery(() => options);
  const requests = $derived(query.data ?? data.requests);

  const initialFailure = untrack(() => failureOf(actionForm ?? null));

  let failure = $state<RequestFailure | null>(initialFailure);
  let status = $state("");

  const form = createForm(() => ({
    defaultValues: {
      details: initialFailure?.values?.details ?? "",
      type: initialFailure?.values?.type ?? "access",
    },
    onSubmit: async ({ formApi, value }) => {
      failure = null;
      status = "";
      const result = await writeRequest(client, options, value);

      if (!result.ok) {
        failure = failureOf(result.failure ?? null);

        return;
      }

      if (result.outcome?.status === "unchanged") {
        status = "That request is already on record. No changes made.";

        return;
      }

      status = "The school received the request. The decision shows in this list.";
      formApi.reset({ details: "", type: "access" });
    },
    validators: { onSubmit: dataRequestSchema },
  }));

  const formErrorSchema = z.union([
    z.string(),
    z.object({ message: z.string() }).loose(),
  ]);

  const formErrorsSchema = z.array(formErrorSchema);

  type FormErrors = z.infer<typeof formErrorsSchema>;

  const isTextFieldError = (entry: FormErrors[number]): entry is string =>
    z.string().safeParse(entry).success;

  type MessageEntries = readonly unknown[] | null | undefined;

  const messages = (errors: MessageEntries) => {
    const parsed = formErrorsSchema.safeParse(errors ?? []);

    if (!parsed.success) {
      return [];
    }

    return parsed.data.map((entry) =>
      isTextFieldError(entry) ? entry : entry.message
    );
  };
</script>

<svelte:head>
  <title>Data requests · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    description="Ask the school to show, correct, or delete a record. The school answers each request with the action it took."
    title="Data requests"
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
      description="The requests could not refresh. Reopen the page to check the list."
      tone="warning"
    />
  {/if}

  <div class="w-full max-w-[40rem]">
    <form
      action="?/submit"
      class="space-y-8"
      method="POST"
      novalidate
      onsubmit={(event) => {
        event.preventDefault();
        if (!form.state.isSubmitting) {
          void form.handleSubmit();
        }
      }}
    >
      <input name="assignment" type="hidden" value={data.scope.assignmentId} />
      <section aria-labelledby="send-request-heading" class="space-y-4">
        <div class="space-y-1">
          <h2
            id="send-request-heading"
            class="text-lg font-semibold text-balance text-wallet-deep"
          >
            Send a request
          </h2>
          <p class="max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
            State the record and the change you need. Do not add another person’s data.
          </p>
        </div>
        <form.Field name="type">
          {#snippet children(field)}
            {@const errors = failure?.errors?.["type"] ?? messages(field.state.meta.errors)}
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label class="text-sm font-normal text-foreground" for="request-type">
                Request type
              </Field.Label>
              <NativeSelect
                class="w-full sm:w-64"
                id="request-type"
                name={field.name}
                value={field.state.value}
                onblur={field.handleBlur}
                onchange={(event) => field.handleChange(event.currentTarget.value)}
              >
                {#each dataRequestOptions as option (option.value)}
                  <NativeSelectOption value={option.value}>
                    {option.label}
                  </NativeSelectOption>
                {/each}
              </NativeSelect>
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          {/snippet}
        </form.Field>

        <form.Field name="details">
          {#snippet children(field)}
            {@const errors = failure?.errors?.["details"] ?? messages(field.state.meta.errors)}
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label class="text-sm font-normal text-foreground" for="request-details">
                Details
              </Field.Label>
              <Textarea
                aria-invalid={errors.length ? true : undefined}
                id="request-details"
                name={field.name}
                rows={3}
                placeholder="Correct the spelling of my surname on my student record."
                value={field.state.value}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
              />
              <Field.Description>
                Add the record and the change. At least 10 characters.
              </Field.Description>
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          {/snippet}
        </form.Field>
      </section>

      <FormActions>
        <Button
          class="w-full sm:w-auto"
          disabled={form.state.isSubmitting}
          size="lg"
          type="submit"
        >
          Send the request
        </Button>
      </FormActions>
    </form>
  </div>

  {#if requests.length === 0}
    <EmptyState
      description="A request shows here after you send it."
      title="No request yet"
    />
  {:else}
    <section
      aria-labelledby="your-requests-heading"
      class="rounded-2xl bg-card p-5 sm:p-6"
    >
      <h2
        id="your-requests-heading"
        class="text-lg font-semibold text-foreground"
      >
        Your requests
      </h2>
      <ul class="mt-2 divide-y divide-border/70">
        {#each requests as request (request.id)}
          <li class="py-4 first:pt-3 last:pb-0">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <p class="text-base font-semibold capitalize text-foreground">
                {request.type}
              </p>
              <StatusBadge
                icon={iconFor(request.status)}
                label={request.status}
                tone={toneFor(request.status)}
              />
            </div>
            <p
              class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground"
            >
              {request.details}
            </p>
            <p
              class="mt-1 text-sm font-normal tabular-nums text-muted-foreground"
            >
              Sent {formatDate(String(request.createdAt))}
            </p>
            {#if request.actionTaken}
              <p
                class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-foreground"
              >
                Action taken: {request.actionTaken}
              </p>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>
