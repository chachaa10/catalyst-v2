<script lang="ts">
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";

  import {
    Banner,
    EmptyState,
    PageHeader,
    StatusBadge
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
  import {
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { fieldErrors } from "#lib/form-errors.js";
  import { formatDate } from "#lib/ojt/format.js";

  import { dataRequestOptions, dataRequestSchema } from "./schema.js";
  import type { PageProps } from "./$types";

  let { data, form: actionForm }: PageProps = $props();

  const form = untrack(() =>
    superForm(data.form, { validators: zod4Client(dataRequestSchema) })
  );
  const { form: formData, enhance, errors, message } = form;

  const toneFor = (status: string): "success" | "danger" | "warning" => {
    if (status === "approved") {
      return "success";
    }
    if (status === "rejected") {
      return "danger";
    }
    return "warning";
  };
</script>

<svelte:head>
  <title>Data requests · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Ask the school to show, correct, or delete a record. The school answers each request with the action it took."
    title="Data requests"
  />

  {#if actionForm?.notice}
    <Banner description={actionForm.notice} tone="success" />
  {/if}
  {#if $message}
    <Banner description={$message} tone="error" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Send a request</CardTitle>
      <CardDescription>
        State the record and the change you need. Do not add another person’s data.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <form action="?/submit" class="grid gap-4" method="POST" use:enhance>
        <Field.Field>
          <Field.Label>Request type</Field.Label>
          <NativeSelect class="w-full sm:w-64" bind:value={$formData.type}>
            {#each dataRequestOptions as option (option.value)}
              <NativeSelectOption value={option.value}>
                {option.label}
              </NativeSelectOption>
            {/each}
          </NativeSelect>
          <Field.Error errors={fieldErrors($errors.type)} />
        </Field.Field>

        <Field.Field>
          <Field.Label>Details</Field.Label>
          <Textarea
            rows={3}
            placeholder="Correct the spelling of my surname on my student record."
            bind:value={$formData.details}
          />
          <Field.Description>
            Add the record and the change. At least 10 characters.
          </Field.Description>
          <Field.Error errors={fieldErrors($errors.details)} />
        </Field.Field>

        <div class="flex justify-end">
          <Button type="submit">Send the request</Button>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if data.requests.length === 0}
    <EmptyState
      description="A request shows here after you send it."
      title="No request yet"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Your requests</CardTitle>
      </CardHeader>
      <CardContent class="grid gap-3">
        {#each data.requests as request (request.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-sm font-semibold capitalize text-foreground">
                {request.type}
              </p>
              <StatusBadge label={request.status} tone={toneFor(request.status)} />
            </div>
            <p class="mt-1 text-[13px] leading-5 text-muted-foreground">
              {request.details}
            </p>
            <p class="mt-1 text-[12px] text-muted-foreground">
              Sent {formatDate(String(request.createdAt))}
            </p>
            {#if request.actionTaken}
              <p class="mt-1 text-[13px] text-foreground">
                Action taken: {request.actionTaken}
              </p>
            {/if}
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
