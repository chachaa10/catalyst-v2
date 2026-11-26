<script lang="ts">
  import { Banner, PageHeader, StatusBadge } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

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
      <CardContent class="space-y-3">
        <Banner
          description="The private upload for the resume and the endorsement letter is not live yet. Nothing can be sent from this screen until it is."
          title="Apply is not open yet"
          tone="warning"
        />
        <p class="text-[13px] leading-5 text-muted-foreground">
          Ask your adviser for the signed endorsement letter while you wait. You can also
          bring a company that you found outside Catalyst to the adviser folder check.
        </p>
      </CardContent>
    </Card>
  {/if}

  <Banner
    description="A company acceptance form and the adviser folder check come next. An accepted offer does not clear you to start."
    tone="info"
  />
</div>
