<script lang="ts">
  import { Banner, EmptyState, PageHeader } from "#lib/components/app/index.js";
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
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const postings = $derived(data.postings.ok ? data.postings.value : []);
</script>

<svelte:head>
  <title>Postings · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Published postings for your program and term. A Catalyst offer is not clearance to start OJT."
    title="Find a company"
  >
    {#snippet actions()}
      <Button href="/student/applications" variant="outline">My applications</Button>
    {/snippet}
  </PageHeader>

  <form class="flex flex-wrap items-end gap-3" method="get">
    <div class="grid gap-1.5">
      <Label for="posting-search">Search</Label>
      <Input
        class="w-64"
        id="posting-search"
        name="search"
        placeholder="Title, company, or place"
        type="search"
        value={data.search}
      />
    </div>
    <Button type="submit" variant="outline">Search</Button>
  </form>

  {#if !data.postings.ok}
    <Banner
      description={data.postings.failure.message}
      title="Postings are not available"
      tone="warning"
    />
  {:else if postings.length === 0}
    <EmptyState
      description="No posting matches. You can also bring a company that you found outside Catalyst to your adviser."
      title="No published posting"
    />
  {:else}
    <div class="grid gap-3">
      {#each postings as posting (posting.id)}
        <Card>
          <CardHeader class="gap-1">
            <CardTitle class="text-base font-semibold">{posting.title}</CardTitle>
            <CardDescription>
              {posting.companyName} · {posting.location} · {posting.workMode}
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-3">
            <p class="text-[13px] text-muted-foreground">
              {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} ·
              {posting.filledSlots} filled · apply by {formatDate(posting.applicationDeadline)}
            </p>
            <Button href={`/student/postings/${posting.id}`} variant="outline">
              Open the posting
            </Button>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
