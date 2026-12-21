<script lang="ts">
  import { createSectionSchema } from "@catalyst-v2/core/academics/contract";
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
  import { NativeSelect } from "#lib/components/ui/native-select/index.js";

  import { fieldMessages, postAction } from "@/routes/admin/terms/form-action.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  type Values = typeof data.values;

  interface FormError<V> {
    error: string | null;
    errors?: Partial<Record<keyof V, string[]>>;
    values?: V;
  }

  const submitValues = async (action: string, values: Values) => {
    const result = await postAction(action, values, true);

    if (!result) {
      return "Could not save. Reopen the page and try again.";
    }

    if (result.type === "failure" || result.type === "error") {
      const payload = result.type === "failure" ? result.data : undefined;

      const parsed = z
        .object({
          error: z.string().optional(),
          message: z.string().optional(),
        })
        .safeParse(payload);

      if (parsed.success) {
        if (parsed.data.error) {
          return parsed.data.error;
        }

        if (parsed.data.message) {
          return parsed.data.message;
        }
      }

      return "Could not save. Try again.";
    }

    return null;
  };

  const runtimeValueSchema = z.union([
    z.string(),
    z.number(),
    z.bigint(),
    z.boolean(),
    z.null(),
    z.undefined(),
    z.array(z.union([z.string(), z.number(), z.bigint(), z.boolean()])),
  ]);

  const messages = (name: keyof Values, errors: readonly unknown[]) => {
    const server = initial?.errors?.[name];

    if (server && server.length > 0) {
      return server;
    }

    const parsed = runtimeValueSchema.safeParse(errors);

    return parsed.success ? fieldMessages(parsed.data) : [];
  };

  const formErrorSchema = z.object({
    error: z.string().nullable().optional(),
    values: z.object({
      code: z.string(),
      programCode: z.string(),
      termCode: z.string(),
    }),
  });

  const isFormError = (value: unknown): value is FormError<Values> =>
    formErrorSchema.safeParse(value).success;

  const initial = untrack(() => (form && isFormError(form) ? form : null));
  let failure = $state(initial?.error ?? "");
  let formElement: HTMLFormElement | undefined;

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const sectionForm = createForm(() => ({
    defaultValues: initial?.values ?? data.values,
    onSubmit: async ({ value }) => {
      failure = (await submitValues("", value)) ?? "";
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    },
    validators: { onBlur: createSectionSchema, onSubmit: createSectionSchema },
  }));

  const isSubmitting = sectionForm.useSelector((state) => state.isSubmitting);
</script>

<svelte:head>
  <title>Create section · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    description="Open one section inside a program and a term. All fields are required."
    title="Create section"
  >
    {#snippet breadcrumb()}
      <Button href="/admin/sections" variant="ghost" class="min-h-11 w-fit -ml-3">Back to sections</Button>
    {/snippet}
  </PageHeader>

  <form
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="post"
    novalidate
    {@attach rememberForm}
    onsubmit={(event) => {
      event.preventDefault();
      if (!isSubmitting.current) {
        void sectionForm.handleSubmit();
      }
    }}
  >
    <div class="grid min-w-0 max-w-[40rem] content-start gap-8">
      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Section</h2>
          <p class="max-w-prose leading-relaxed text-muted-foreground">
            Use the program code, year level, and section letter. Example: BSIS4A.
          </p>
        </header>

        <div class="mt-4 grid gap-5 sm:grid-cols-2">
          <sectionForm.Field name="code">
            {#snippet children(field)}
              {@const errors =
                initial?.errors?.code ??
                messages("code", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="code">Section code</Field.Label>
                <Input
                  aria-describedby={errors.length ? "code-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  autocomplete="off"
                  class="uppercase"
                  id="code"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  placeholder="BSIS4A"
                  value={field.state.value}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="code-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </sectionForm.Field>

          <sectionForm.Field name="termCode">
            {#snippet children(field)}
              {@const errors =
                initial?.errors?.termCode ??
                messages("termCode", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="termCode">Term</Field.Label>
                <NativeSelect
                  aria-describedby={errors.length ? "termCode-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="w-full"
                  id="termCode"
                  name={field.name}
                  onblur={field.handleBlur}
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <option value="">Select a term</option>
                  {#each data.terms as term (term.id)}
                    <option value={term.code}>
                      {term.code.toUpperCase()} · {term.name}{term.state === "active" ? " (active)" : ""}
                    </option>
                  {/each}
                </NativeSelect>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="termCode-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </sectionForm.Field>
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Program</h2>
        </header>
        <div class="mt-4">
          <sectionForm.Field name="programCode">
            {#snippet children(field)}
              {@const errors =
                initial?.errors?.programCode ??
                messages("programCode", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="programCode">Program</Field.Label>
                <NativeSelect
                  aria-describedby={errors.length ? "programCode-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  class="w-full"
                  id="programCode"
                  name={field.name}
                  onblur={field.handleBlur}
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <option value="">Select a program</option>
                  {#each data.programs as program (program.code)}
                    <option value={program.code}>
                      {program.code.toUpperCase()} · {program.name}
                    </option>
                  {/each}
                </NativeSelect>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="programCode-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </sectionForm.Field>
        </div>
      </section>

      <p class="text-sm text-muted-foreground">Add courses after the section exists.</p>

      <FormActions>
        <Button href="/admin/sections" variant="secondary">Cancel</Button>
        <LoadingButton
          disabled={isSubmitting.current}
          loading={isSubmitting.current}
          loadingLabel="Creating section"
          type="submit"
        >
          Create section
        </LoadingButton>
      </FormActions>
    </div>

    <aside class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
      <h2 class="text-xl leading-snug font-semibold">Before you start</h2>
      <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li>Confirm the active term. One term is active at a time.</li>
        <li>Use the program code from the catalog.</li>
        <li>The section appears in placement filters after creation.</li>
      </ul>
    </aside>
  </form>

  {#if failure}
    <p class="text-sm text-destructive" role="alert">{failure}</p>
  {/if}
</div>
