<script lang="ts">
  import { enhance } from "$app/forms";

  import {
    Banner,
    FileUpload,
    PageHeader,
    StatusBadge,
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
  import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const posting = $derived(data.posting);
</script>

<svelte:head>
  <title>{posting.title} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${posting.companyName} · ${posting.location} · ${posting.programCode.toUpperCase()}`}
    title={posting.title}
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(posting.status)} tone={postingTone[posting.status]} />
      <Button href="/student/postings" variant="outline">Back to the postings</Button>
    {/snippet}
  </PageHeader>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The work</CardTitle>
      <CardDescription>
        {posting.workMode} · {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} ·
        {posting.filledSlots} filled · {posting.termCode}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3 text-sm text-muted-foreground">
      <p class="leading-6">{posting.description}</p>
      {#if posting.conditions}
        <p class="leading-6">Conditions: {posting.conditions}</p>
      {/if}
      <p>
        {formatManilaDate(posting.startsAt)} to {formatManilaDate(posting.endsAt)} · apply by
        {formatManilaDate(posting.applicationDeadline)}
      </p>
      {#if posting.publishedAt}
        <p>Published {formatManilaDate(posting.publishedAt)}</p>
      {/if}
      {#if posting.closeReason}
        <p>Close reason: {posting.closeReason}</p>
      {/if}
    </CardContent>
  </Card>

  {#if data.myApplicationId}
    <Banner
      description="You already hold an application for this posting. One posting and one student hold one active application."
      title="Application sent"
      tone="info"
    />
    <Button href={`/student/applications/${data.myApplicationId}`}>
      Open the application
    </Button>
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Apply</CardTitle>
        <CardDescription>
          A Catalyst application sends your resume and your adviser-signed endorsement letter.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if form?.message}
          <Banner description={form.message} tone="error" />
        {/if}

        <form
          action="?/apply"
          class="grid gap-4"
          enctype="multipart/form-data"
          method="POST"
          use:enhance
        >
          <FileUpload
            description="One PDF, up to 10 MB."
            error={form?.field === "resume" && form?.message ? form.message : ""}
            id="apply-resume"
            label="Resume"
            name="resume"
          />
          <FileUpload
            description="Signed by your adviser. One PDF, up to 10 MB."
            error={form?.field === "endorsement" && form?.message ? form.message : ""}
            id="apply-endorsement"
            label="Endorsement letter"
            name="endorsement"
          />
          <div class="flex items-start gap-2">
            <Checkbox id="apply-consent" name="consent" />
            <Label class="text-[13px] font-normal" for="apply-consent">
              I agree that this company may read my resume and endorsement letter.
            </Label>
          </div>
          <div class="flex justify-end">
            <Button type="submit">Send the application</Button>
          </div>
        </form>

        <p class="text-[13px] leading-5 text-muted-foreground">
          A Catalyst offer is not clearance to start. The adviser checks the initial folder.
        </p>
      </CardContent>
    </Card>
  {/if}

  <Banner
    description="A company acceptance form and the adviser folder check come next. An accepted offer does not clear you to start."
    tone="info"
  />
</div>
