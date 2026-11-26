<script lang="ts">
  import { enhance } from "$app/forms";

  import {
    Banner,
    FileUpload,
    PageHeader
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const posting = $derived(data.posting);
</script>

<svelte:head>
  <title>{posting.title} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader description={`${posting.companyName} · ${posting.location}`} title={posting.title}>
    {#snippet actions()}
      <Button href="/student/postings" variant="outline">Back to the postings</Button>
    {/snippet}
  </PageHeader>

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The work</CardTitle>
      <CardDescription>
        {posting.workMode} · {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} ·
        {posting.filledSlots} filled
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3 text-sm text-muted-foreground">
      <p class="leading-6">{posting.description}</p>
      {#if posting.conditions}
        <p class="leading-6">Conditions: {posting.conditions}</p>
      {/if}
      <p>
        {formatDate(posting.startsAt)} to {formatDate(posting.endsAt)} · apply by
        {formatDate(posting.applicationDeadline)}
      </p>
    </CardContent>
  </Card>

  {#if posting.myApplicationId}
    <Banner
      description="You already hold an application for this posting."
      title="Application sent"
      tone="info"
    />
    <Button href={`/student/applications/${posting.myApplicationId}`}>
      Open the application
    </Button>
  {:else if !posting.canApply}
    <Banner
      description={posting.applyBlockedReason ?? "This posting does not accept an application from your record."}
      tone="warning"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Apply</CardTitle>
        <CardDescription>
          Send the adviser-signed endorsement and your resume. The company reads these two files only.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          action="?/apply"
          class="grid gap-4"
          enctype="multipart/form-data"
          method="POST"
          use:enhance
        >
          <FileUpload
            description="One PDF, up to 10 MB."
            id="resume"
            label="Resume"
            name="resume"
          />
          <FileUpload
            description="Signed by your adviser. One PDF, up to 10 MB."
            id="endorsement"
            label="Endorsement letter"
            name="endorsement"
          />
          <div class="flex items-start gap-2">
            <Checkbox id="consent" name="consent" />
            <Label class="text-[13px] font-normal" for="consent">
              Share my resume and endorsement letter with this company.
            </Label>
          </div>
          <div class="flex justify-end">
            <Button type="submit">Send the application</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  {/if}

  <Banner
    description="A company acceptance form and the adviser folder check come next. An accepted offer does not clear you to start."
    tone="info"
  />
</div>
