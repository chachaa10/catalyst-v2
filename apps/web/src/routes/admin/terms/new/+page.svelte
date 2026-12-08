<script lang="ts">
  import { createTermSchema } from "@catalyst-v2/core/academics/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import {
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";

  import { postAction } from "@/routes/admin/terms/form-action.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  type Values = typeof data.values;

  interface FormError<V> {
    error: string | null;
    errors?: Partial<Record<keyof V, string[]>> | undefined;
    values?: V | undefined;
  }

  const valuesSchema = z.object({
    code: z.string(),
    endsAt: z.string(),
    name: z.string(),
    startsAt: z.string(),
  }) satisfies z.ZodType<Values>;

  const formErrorSchema = z.object({
    error: z.string().nullable(),
    errors: z.record(z.string(), z.array(z.string())).optional(),
    values: valuesSchema.optional(),
  }) satisfies z.ZodType<FormError<Values>>;

  const isFormError = (value: unknown): value is FormError<Values> =>
    formErrorSchema.safeParse(value).success;

  const fieldMessageSchema = z.union([
    z.string(),
    z.number().transform(String),
    z.bigint().transform(String),
    z.boolean().transform(String),
    z
      .looseObject({ message: z.string() })
      .transform(({ message }) => message),
  ]);

  const messages = (errors: readonly unknown[]) => {
    const parsed = z.array(fieldMessageSchema).safeParse(errors);

    return parsed.success ? [...parsed.data] : [];
  };

  const submitValues = async (values: Values) => {
    const result = await postAction("", values, true);

    if (!result) {
      return "Could not save. Reopen the page and try again.";
    }

    if (result.type === "failure" || result.type === "error") {
      const payload = result.type === "failure" ? result.data : undefined;

      const parsed = z
        .looseObject({
          error: z.string().optional(),
          message: z.string().optional(),
        })
        .safeParse(payload);

      const text = parsed.success
        ? (parsed.data.error ?? parsed.data.message ?? "")
        : "";

      return text === "" ? "Could not save. Try again." : text;
    }

    return null;
  };

  const initial = untrack(() => (isFormError(form) ? form : null));
  let failure = $state(initial?.error ?? "");
  let formElement: HTMLFormElement | undefined;

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const termForm = createForm(() => ({
    defaultValues: initial?.values ?? data.values,
    onSubmit: async ({ value }) => {
      failure = (await submitValues(value)) ?? "";
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement
        ?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
        ?.focus();
    },
    validators: { onBlur: createTermSchema, onSubmit: createTermSchema },
  }));

  const isSubmitting = termForm.useSelector((state) => state.isSubmitting);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();

    if (!isSubmitting.current) {
      void termForm.handleSubmit();
    }
  };
</script>

<svelte:head>
  <title>Create a term · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    title="Create a term"
    description="A term holds the sections, the holidays, and the placements of one period. All fields are required."
  >
    {#snippet breadcrumb()}
      <Button href="/admin/terms" variant="ghost" class="min-h-11 w-fit -ml-3">
        Back to terms
      </Button>
    {/snippet}
  </PageHeader>

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="POST"
    novalidate
    {@attach rememberForm}
    onsubmit={submit}
  >
    <div class="grid min-w-0 content-start gap-8">
      <section
        aria-labelledby="term-details-title"
        class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5"
      >
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold" id="term-details-title">Term details</h2>
          <p class="max-w-prose leading-relaxed text-muted-foreground">
            Use the registrar code and the dates of the term.
          </p>
        </header>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <termForm.Field name="code">
            {#snippet children(field)}
              {@const errors =
                initial?.errors?.code ??
                messages(field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="code">Term code</Field.Label>
                <Input
                  aria-describedby={errors.length ? "code-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  autocomplete="off"
                  class="uppercase"
                  id="code"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  placeholder="2026-2027-1"
                  value={field.state.value}
                />
                <Field.Description>
                  Use the registrar term code, up to 32 characters. The code is
                  unique.
                </Field.Description>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="code-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </termForm.Field>

          <termForm.Field name="name">
            {#snippet children(field)}
              {@const errors =
                initial?.errors?.name ??
                messages(field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="name">Term name</Field.Label>
                <Input
                  aria-describedby={errors.length ? "name-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  autocomplete="off"
                  id="name"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  placeholder="First Semester"
                  value={field.state.value}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="name-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </termForm.Field>

          <termForm.Field name="startsAt">
            {#snippet children(field)}
              {@const errors =
                initial?.errors?.startsAt ??
                messages(field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="startsAt">Start date</Field.Label>
                <Input
                  aria-describedby={errors.length ? "startsAt-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="h-12"
                  id="startsAt"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  type="date"
                  value={field.state.value}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="startsAt-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </termForm.Field>

          <termForm.Field name="endsAt">
            {#snippet children(field)}
              {@const errors =
                initial?.errors?.endsAt ??
                messages(field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="endsAt">End date</Field.Label>
                <Input
                  aria-describedby={errors.length ? "endsAt-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="h-12"
                  id="endsAt"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  type="date"
                  value={field.state.value}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="endsAt-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </termForm.Field>
        </div>
      </section>

      <FormActions>
        <Button href="/admin/terms" variant="secondary">Cancel</Button>
        <LoadingButton
          disabled={isSubmitting.current}
          loading={isSubmitting.current}
          loadingLabel="Creating term"
          type="submit"
        >
          Create term
        </LoadingButton>
      </FormActions>
    </div>

    <aside
      class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5"
    >
      <h2 class="text-xl font-semibold">Before you start</h2>
      <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li>Only one term is active at a time.</li>
        <li>The start and end dates set the school-day count.</li>
        <li>The term starts as planned. Activate it when the setup is ready.</li>
        <li>Add the sections and the holidays after the term exists.</li>
      </ul>
    </aside>
  </form>

  {#if failure}
    <p class="text-sm text-destructive" role="alert">{failure}</p>
  {/if}
</div>
