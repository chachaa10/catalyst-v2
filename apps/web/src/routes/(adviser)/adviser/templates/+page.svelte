<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod";

  import {
    Banner,
    EmptyState,
    FileUpload,
    PageHeader,
  } from "#lib/components/app/index.js";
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
  import { formatDate } from "#lib/ojt/format.js";

  import { postAdviserForm } from "@/routes/(adviser)/adviser/adviser-action.js";
  import { templatePublishSchema } from "@/routes/(adviser)/adviser/adviser-schemas.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  interface ActionFeedback {
    fieldErrors?: ReadonlyMap<string, string>;
    message?: string;
    notice?: string;
  }

  const isRecord = <T>(value: T): value is T & object =>
    typeof value === "object" && value !== null;

  const fieldErrorsSchema = z.record(
    z.string(),
    z.union([z.string(), z.array(z.string())])
  );

  const textSchema = z.string();

  const messageSchema = z.object({ message: z.string() });

  const errorListSchema = z.array(
    z.union([z.string(), z.object({ message: z.string() })])
  );

  const fieldMetaSchema = z.record(
    z.string(),
    z.object({ errors: errorListSchema })
  );

  const fieldErrorsOf = (value: PageProps["form"]) => {
    const errors = new Map<string, string>();

    const raw =
      value === null || value === undefined || !("fieldErrors" in value)
        ? null
        : fieldErrorsSchema.safeParse(value.fieldErrors);

    if (!raw?.success) {
      return errors;
    }

    for (const [key, entry] of Object.entries(raw.data)) {
      if (Array.isArray(entry)) {
        const [first] = entry;

        if (first !== undefined) {
          errors.set(key, first);
        }
      } else {
        errors.set(key, entry);
      }
    }

    return errors;
  };

  const feedbackOf = (value: PageProps["form"]) => {
    if (!isRecord(value)) {
      return null;
    }

    const fieldErrors = fieldErrorsOf(value);

    const message =
      "message" in value ? textSchema.safeParse(value.message) : null;

    const notice =
      "notice" in value ? textSchema.safeParse(value.notice) : null;

    const feedback: ActionFeedback = { fieldErrors };

    if (message?.success === true) {
      feedback.message = message.data;
    }

    if (notice?.success === true) {
      feedback.notice = notice.data;
    }

    return feedback;
  };

  const feedback = $derived(feedbackOf(form));

  const templates = $derived(
    data.templates.ok
      ? data.templates.value.toSorted((left, right) =>
          left.kind.localeCompare(right.kind)
        )
      : []
  );

  const forms = [
    { label: "Endorsement letter", value: "endorsement_letter" },
    { label: "Company acceptance form", value: "company_acceptance" },
    { label: "Statement of Co-Responsibility", value: "statement_of_co_responsibility" },
    { label: "MOA", value: "memorandum_of_agreement" },
    { label: "Ledger", value: "apprentice_ledger" },
    { label: "Weekly Accomplishment Report", value: "weekly_accomplishment_report" },
    { label: "Performance Evaluation Form", value: "performance_evaluation_form" },
  ] as const;

  let formElement = $state<HTMLFormElement | null>(null);
  let failure = $state("");

  const publishForm = createForm(() => ({
    defaultValues: {
      assignment: data.scope.assignmentId,
      instructions: "",
      kind: "",
      sectionCourseId: "",
    },
    onSubmit: async ({ formApi }) => {
      if (!formElement) {
        return;
      }

      const answer = await postAdviserForm("publish", formElement, data.scope.assignmentId);

      if (!answer.ok) {
        failure = answer.message ?? "Could not publish the form. Try again.";

        return;
      }

      failure = "";
      formApi.reset({
        assignment: data.scope.assignmentId,
        instructions: "",
        kind: "",
        sectionCourseId: "",
      });
    },
    validators: {
      onChange: templatePublishSchema,
      onSubmit: templatePublishSchema,
    },
  }));

  const meta = publishForm.useSelector((state) => state.fieldMeta);
  const busy = publishForm.useSelector((state) => state.isSubmitting);

  const errorOf = (field: string) => {
    const current = fieldMetaSchema.safeParse(meta.current);
    const fieldMeta = current.success ? current.data[field]?.errors : undefined;

    const errors = errorListSchema.safeParse(fieldMeta);

    const local = errors.success
      ? errors.data
          .map((item) => {
            const text = textSchema.safeParse(item);

            return text.success ? text.data : messageSchema.parse(item).message;
          })
          .find((message) => message.length > 0)
      : undefined;

    return local ?? feedback?.fieldErrors?.get(field) ?? "";
  };
</script>

<svelte:head>
  <title>School forms · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Publish one current version of each form to a section course. Students download the current version only."
    title="School forms"
  />

  {#if feedback?.message || failure}
    <Banner description={failure || feedback?.message || ""} tone="error" />
  {/if}
  {#if feedback?.notice}
    <Banner description={feedback.notice} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Publish a form</CardTitle>
      <CardDescription>
        The upload replaces the current version of that form. The earlier version retires.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <form
        action="?/publish"
        bind:this={formElement}
        class="grid gap-4"
        enctype="multipart/form-data"
        method="POST"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          if (!busy.current) {
            void publishForm.handleSubmit();
          }
        }}
      >
        <publishForm.Field name="assignment">
          {#snippet children(field)}
            <input name={field.name} type="hidden" value={field.state.value} />
          {/snippet}
        </publishForm.Field>
        {#if data.sections.length === 0}
          <Banner
            description="Your account holds no section course yet. The Admin assigns it first."
            tone="warning"
          />
        {/if}

        <div class="grid gap-3 sm:grid-cols-2">
          <publishForm.Field name="sectionCourseId">
            {#snippet children(field)}
              {@const error = errorOf("sectionCourseId")}
              <Field.Field data-invalid={error ? true : undefined}>
                <Field.Label for="template-section">Section course</Field.Label>
                <input name={field.name} type="hidden" value={field.state.value} />
                <NativeSelect
                  class="w-full"
                  id="template-section"
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <NativeSelectOption value="">Select the section course</NativeSelectOption>
                  {#each data.sections as section (section.id)}
                    <NativeSelectOption value={section.id}>
                      {section.code} · {section.programCode}
                    </NativeSelectOption>
                  {/each}
                </NativeSelect>
                {#if error}
                  <Field.Error errors={[{ message: error }]} />
                {/if}
              </Field.Field>
            {/snippet}
          </publishForm.Field>
          <publishForm.Field name="kind">
            {#snippet children(field)}
              {@const error = errorOf("kind")}
              <Field.Field data-invalid={error ? true : undefined}>
                <Field.Label for="template-kind">Form</Field.Label>
                <input name={field.name} type="hidden" value={field.state.value} />
                <NativeSelect
                  class="w-full"
                  id="template-kind"
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <NativeSelectOption value="">Select the form</NativeSelectOption>
                  {#each forms as item (item.value)}
                    <NativeSelectOption value={item.value}>{item.label}</NativeSelectOption>
                  {/each}
                </NativeSelect>
                {#if error}
                  <Field.Error errors={[{ message: error }]} />
                {/if}
              </Field.Field>
            {/snippet}
          </publishForm.Field>
        </div>

        <publishForm.Field name="instructions">
          {#snippet children(field)}
            {@const error = errorOf("instructions")}
            <Field.Field data-invalid={error ? true : undefined}>
              <Field.Label for="template-instructions">Instructions</Field.Label>
              <Input
                aria-describedby={error ? "template-instructions-error" : undefined}
                aria-invalid={error ? "true" : undefined}
                id="template-instructions"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                placeholder="Fill the red sections only. Keep the signature area empty."
                value={field.state.value}
              />
              {#if error}
                <Field.Error id="template-instructions-error" errors={[{ message: error }]} />
              {:else}
                <p class="text-[13px] text-muted-foreground">
                  Students read these words in Forms and instructions.
                </p>
              {/if}
            </Field.Field>
          {/snippet}
        </publishForm.Field>

        <FileUpload
          description="The school form as one PDF, up to 10 MB."
          id="template-file"
          label="Form file"
          name="file"
        />

        <div class="flex justify-end">
          <Button disabled={data.sections.length === 0 || busy.current} type="submit">
            Publish the form
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if "failure" in data.templates}
    <Banner
      description={data.templates.failure.message}
      title="The forms are not available"
      tone="warning"
    />
  {:else if templates.length === 0}
    <EmptyState
      description="A published form shows here with its version."
      title="No form yet"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Current versions</CardTitle>
      </CardHeader>
      <CardContent class="grid gap-2">
        {#each templates as template (template.kind)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground">{template.label}</p>
              <p class="text-[13px] text-muted-foreground">
                Version {template.version} · published {formatDate(template.publishedAt)}
              </p>
            </div>
            <a
              class="text-sm font-medium text-primary-ink underline underline-offset-2"
              href={template.file.href}
            >
              Download
            </a>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
