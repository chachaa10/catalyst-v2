<script lang="ts">
  import { enhance } from "$app/forms";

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
  import {
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { formatDate, postingTone, statusLabel } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const postings = $derived(data.postings.ok ? data.postings.value : []);
</script>

<svelte:head>
  <title>Postings · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="A posting is visible after you publish it. Edit it before the first application, or close it and open a new one."
    title="Postings"
  />

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}
  {#if !data.postings.ok}
    <Banner
      description={data.postings.failure.message}
      title="The postings are not available"
      tone="warning"
    />
  {:else if postings.length === 0}
    <EmptyState
      description="Create the first posting below. The company must pass the recruitment checks before it can publish."
      title="No posting yet"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Your postings</CardTitle>
      </CardHeader>
      <CardContent class="space-y-3">
        {#each postings as posting (posting.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{posting.title}</p>
                <p class="text-[13px] text-muted-foreground">
                  {posting.location} · {posting.workMode} · {posting.slots} slot{#if posting.slots === 1}{:else}s{/if}
                </p>
                <p class="text-[13px] text-muted-foreground">
                  Apply by {formatDate(posting.applicationDeadline)}
                </p>
              </div>
              <StatusBadge label={statusLabel(posting.status)} tone={postingTone[posting.status]} />
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <Button href={`/employer/postings/${posting.id}`} size="sm" variant="outline">
                Open the posting
              </Button>
              {#if posting.status === "draft"}
                <form action="?/publish" method="POST" use:enhance>
                  <input name="postingId" type="hidden" value={posting.id} />
                  <Button type="submit" size="sm">Publish</Button>
                </form>
              {/if}
              {#if posting.status === "closed"}
                <form action="?/reopen" method="POST" use:enhance>
                  <input name="postingId" type="hidden" value={posting.id} />
                  <Button type="submit" size="sm" variant="outline">Reopen</Button>
                </form>
              {/if}
              {#if posting.status === "published"}
                <form action="?/close" class="flex flex-wrap items-end gap-2" method="POST" use:enhance>
                  <input name="postingId" type="hidden" value={posting.id} />
                  <div class="grid gap-1.5">
                    <Label for={`close-${posting.id}`}>Close reason</Label>
                    <Input class="w-56" id={`close-${posting.id}`} name="reason" />
                  </div>
                  <Button type="submit" size="sm" variant="outline">Close</Button>
                </form>
              {/if}
            </div>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Create a posting</CardTitle>
      <CardDescription>
        The posting uses your program and the active term. Check the dates before you publish.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <form action="?/create" class="grid gap-4" method="POST" use:enhance>
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="posting-title">Title</Label>
            <Input id="posting-title" name="title" />
          </div>
          <div class="grid gap-1.5">
            <Label for="posting-location">Place</Label>
            <Input id="posting-location" name="location" />
          </div>
        </div>
        <div class="grid gap-1.5">
          <Label for="posting-description">Description</Label>
          <Textarea id="posting-description" name="description" rows={3} />
        </div>
        <div class="grid gap-1.5">
          <Label for="posting-conditions">Conditions</Label>
          <Input id="posting-conditions" name="conditions" />
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="grid gap-1.5">
            <Label for="posting-mode">Work mode</Label>
            <NativeSelect class="w-full" id="posting-mode" name="workMode">
              <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
              <NativeSelectOption value="remote">Remote</NativeSelectOption>
              <NativeSelectOption value="hybrid">Hybrid</NativeSelectOption>
            </NativeSelect>
          </div>
          <div class="grid gap-1.5">
            <Label for="posting-slots">Slots</Label>
            <Input id="posting-slots" min={1} name="slots" type="number" value={1} />
          </div>
          <div class="grid gap-1.5">
            <Label for="posting-start">Starts</Label>
            <Input id="posting-start" name="startsAt" type="date" />
          </div>
          <div class="grid gap-1.5">
            <Label for="posting-end">Ends</Label>
            <Input id="posting-end" name="endsAt" type="date" />
          </div>
        </div>
        <div class="grid gap-1.5 sm:max-w-56">
          <Label for="posting-deadline">Application deadline</Label>
          <Input id="posting-deadline" name="applicationDeadline" type="date" />
        </div>
        <div class="flex justify-end">
          <Button type="submit">Save the draft</Button>
        </div>
      </form>
    </CardContent>
  </Card>
</div>
