<script lang="ts">
  import { enhance } from "$app/forms";

  import { Banner, FormActions, PageHeader, StatusBadge } from "#lib/components/app/index.js";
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
  import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const posting = $derived(data.posting);
  const primary = $derived.by(() => {
    if (posting.status === "draft") {
      return "publish";
    }
    if (posting.status === "published") {
      return "close";
    }
    return "reopen";
  });
</script>

<svelte:head>
  <title>{posting.title} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${posting.companyName} · ${posting.location} · ${posting.programCode.toUpperCase()} · ${posting.termCode}`}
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

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The posting</CardTitle>
      <CardDescription>
        {formatManilaDate(posting.startsAt)} to {formatManilaDate(posting.endsAt)} · apply by
        {formatManilaDate(posting.applicationDeadline)}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3 text-sm text-muted-foreground">
      <p class="leading-6">{posting.description}</p>
      {#if posting.conditions}
        <p class="leading-6">Conditions: {posting.conditions}</p>
      {/if}
      <p>
        {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} · {posting.filledSlots} filled ·
        {posting.applicationCount} application{#if posting.applicationCount === 1}{:else}s{/if}
      </p>
      {#if posting.publishedAt}
        <p>Published {formatManilaDateTime(posting.publishedAt)}</p>
      {/if}
      {#if posting.closeReason}
        <Banner description={posting.closeReason} title="Close reason" tone="info" />
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The state</CardTitle>
      <CardDescription>
        {#if primary === "publish"}
          A draft publishes after the company and your access pass review.
        {:else if primary === "close"}
          An edit after the first application is blocked. Close the posting and open a new one.
        {:else}
          A closed posting reopens before its deadline while the term is active.
        {/if}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      {#if primary === "publish"}
        <form action="?/publish" method="POST" use:enhance>
          <Button type="submit">Publish the posting</Button>
        </form>
      {:else if primary === "close"}
        <form action="?/close" class="flex flex-wrap items-end gap-3" method="POST" use:enhance>
          <div class="grid gap-1.5">
            <Label for="close-reason">Close reason</Label>
            <Input class="w-72" id="close-reason" name="reason" />
          </div>
          <Button type="submit">Close the posting</Button>
        </form>
      {:else}
        <form action="?/reopen" method="POST" use:enhance>
          <Button type="submit">Reopen the posting</Button>
        </form>
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Edit the posting</CardTitle>
      <CardDescription>
        {#if data.canEdit}
          The program stays fixed. The dates use Philippine time.
        {:else if posting.status === "closed"}
          A closed posting does not change. Open a new posting for a new period.
        {:else}
          The first application locks this posting. Close it and open a new one.
        {/if}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <form action="?/update" class="grid gap-4" method="POST" use:enhance>
        <input name="programId" type="hidden" value={posting.programId} />

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="edit-title">Title</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-title"
              name="title"
              value={data.values.title}
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="edit-location">Place</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-location"
              name="location"
              value={data.values.location}
            />
          </div>
        </div>

        <div class="grid gap-1.5">
          <Label for="edit-description">Description</Label>
          <Textarea
            disabled={!data.canEdit}
            id="edit-description"
            name="description"
            rows={3}
            value={data.values.description}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="edit-conditions">Conditions</Label>
          <Input
            disabled={!data.canEdit}
            id="edit-conditions"
            name="conditions"
            value={data.values.conditions}
          />
        </div>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="grid gap-1.5">
            <Label for="edit-mode">Work mode</Label>
            <NativeSelect
              class="w-full"
              disabled={!data.canEdit}
              id="edit-mode"
              name="workMode"
              value={posting.workMode}
            >
              <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
              <NativeSelectOption value="remote">Remote</NativeSelectOption>
              <NativeSelectOption value="hybrid">Hybrid</NativeSelectOption>
            </NativeSelect>
          </div>
          <div class="grid gap-1.5">
            <Label for="edit-slots">Slots</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-slots"
              min={1}
              name="slots"
              type="number"
              value={data.values.slots}
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="edit-start">Starts</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-start"
              name="startsAt"
              type="date"
              value={data.values.startsAt}
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="edit-end">Ends</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-end"
              name="endsAt"
              type="date"
              value={data.values.endsAt}
            />
          </div>
        </div>

        <div class="grid gap-1.5 sm:max-w-56">
          <Label for="edit-deadline">Application deadline</Label>
          <Input
            disabled={!data.canEdit}
            id="edit-deadline"
            name="applicationDeadline"
            type="date"
            value={data.values.applicationDeadline}
          />
        </div>

        <FormActions>
          <Button disabled={!data.canEdit} type="submit" variant="outline">
            Save the change
          </Button>
        </FormActions>
      </form>
    </CardContent>
  </Card>

  {#if data.programLabel}
    <p class="text-[13px] text-muted-foreground">
      Program: {posting.programCode.toUpperCase()} · {data.programLabel}
    </p>
  {/if}
</div>
