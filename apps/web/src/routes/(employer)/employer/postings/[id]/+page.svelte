<script lang="ts">
  import { enhance } from "$app/forms";

  import { Banner, PageHeader, StatusBadge } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { formatDate, postingTone, statusLabel } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const posting = $derived(data.posting);
</script>

<svelte:head>
  <title>{posting.title} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${posting.companyName} · ${posting.location} · ${posting.programCode}`}
    title={posting.title}
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(posting.status)} tone={postingTone[posting.status]} />
      <Button href="/employer/postings" variant="outline">Back to the postings</Button>
    {/snippet}
  </PageHeader>

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The posting</CardTitle>
      <CardDescription>
        {formatDate(posting.startsAt)} to {formatDate(posting.endsAt)} · apply by
        {formatDate(posting.applicationDeadline)}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3 text-sm text-muted-foreground">
      <p class="leading-6">{posting.description}</p>
      {#if posting.conditions}
        <p class="leading-6">Conditions: {posting.conditions}</p>
      {/if}
      <p>
        {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} · {posting.filledSlots} filled
      </p>
      {#if posting.closeReason}
        <Banner description={posting.closeReason} title="Close reason" tone="info" />
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The state</CardTitle>
      <CardDescription>
        An edit after the first application is blocked. Close the posting and open a new one.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      {#if posting.status === "draft"}
        <form action="?/publish" method="POST" use:enhance>
          <Button type="submit">Publish the posting</Button>
        </form>
      {:else if posting.status === "published"}
        <form action="?/close" class="flex flex-wrap items-end gap-3" method="POST" use:enhance>
          <div class="grid gap-1.5">
            <Label for="close-reason">Close reason</Label>
            <Input class="w-72" id="close-reason" name="reason" />
          </div>
          <Button type="submit" variant="outline">Close the posting</Button>
        </form>
      {:else}
        <p class="text-sm text-muted-foreground">
          The posting is closed. Open a new posting for a new period.
        </p>
      {/if}
    </CardContent>
  </Card>
</div>
