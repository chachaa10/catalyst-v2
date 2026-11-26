<script lang="ts">
  import { Banner, EmptyState, PageHeader, StatusBadge } from "#lib/components/app/index.js";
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
  import { formatManilaDate } from "#lib/ojt/manila.js";
  import { postingTone, statusLabel } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const postings = $derived(data.postings.ok ? data.postings.value : []);
</script>

<svelte:head>
  <title>Postings · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Published postings for your program and the active term. A Catalyst offer is not clearance to start OJT."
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
        placeholder="Posting title"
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
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">{posting.title}</CardTitle>
                <CardDescription>
                  {posting.companyName} · {posting.programCode.toUpperCase()} · {posting.workMode}
                </CardDescription>
              </div>
              <StatusBadge
                label={statusLabel(posting.status)}
                tone={postingTone[posting.status]}
              />
            </div>
          </CardHeader>
          <CardContent class="space-y-3">
            <p class="text-[13px] text-muted-foreground">
              {posting.slots - posting.filledSlots} of {posting.slots} slot{#if posting.slots === 1}{:else}s{/if}
              free · apply by {formatManilaDate(posting.applicationDeadline)}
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
