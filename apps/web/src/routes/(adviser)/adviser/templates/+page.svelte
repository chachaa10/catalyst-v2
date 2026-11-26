<script lang="ts">
  import { enhance } from "$app/forms";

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
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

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
</script>

<svelte:head>
  <title>School forms · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Publish one current version of each form to a section course. Students download the current version only."
    title="School forms"
  />

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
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
        class="grid gap-4"
        enctype="multipart/form-data"
        method="POST"
        use:enhance
      >
        {#if data.sections.length === 0}
          <Banner
            description="Your account holds no section course yet. The Admin assigns it first."
            tone="warning"
          />
        {/if}

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="template-section">Section course</Label>
            <NativeSelect class="w-full" id="template-section" name="sectionCourseId">
              <NativeSelectOption value="">Select the section course</NativeSelectOption>
              {#each data.sections as section (section.id)}
                <NativeSelectOption value={section.id}>
                  {section.code} · {section.programCode}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <div class="grid gap-1.5">
            <Label for="template-kind">Form</Label>
            <NativeSelect class="w-full" id="template-kind" name="kind">
              <NativeSelectOption value="">Select the form</NativeSelectOption>
              {#each forms as item (item.value)}
                <NativeSelectOption value={item.value}>{item.label}</NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
        </div>

        <div class="grid gap-1.5">
          <Label for="template-instructions">Instructions</Label>
          <Input
            id="template-instructions"
            name="instructions"
            placeholder="Fill the red sections only. Keep the signature area empty."
          />
          <p class="text-[13px] text-muted-foreground">
            Students read these words in Forms and instructions.
          </p>
        </div>

        <FileUpload
          description="The school form as one PDF, up to 10 MB."
          id="template-file"
          label="Form file"
          name="file"
        />

        <div class="flex justify-end">
          <Button disabled={data.sections.length === 0} type="submit">
            Publish the form
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if !data.templates.ok}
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
