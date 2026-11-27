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
  /** A draft publishes only when no block stands in the way. */
  const blocked = $derived(data.publishBlock !== null || data.recruitmentBlock !== null);
  // A failed send returns the typed fields, so the form shows them again.
  const kept = $derived(form && "values" in form ? form.values : undefined);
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
    <Banner
      description={form.message}
      title={"kept" in form && form.kept ? "The draft stays unpublished" : undefined}
      tone="error"
    />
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

  <section aria-label="Next action" class="rounded-xl border border-border bg-card">
    <div class="space-y-4 p-4 sm:p-6">
      <div class="space-y-1">
        <p class="text-[13px] font-medium text-muted-foreground">Next action</p>
        <p class="text-base font-semibold text-foreground">
          {#if primary === "publish" && !blocked}
            Publish the posting to your program
          {:else if primary === "publish"}
            Publishing is blocked
          {:else if primary === "close"}
            The posting takes applications
          {:else}
            The posting is closed
          {/if}
        </p>
      </div>

      {#if primary === "publish"}
        {#if blocked}
          <Banner
            description={data.publishBlock
              ? data.publishBlock.message
              : (data.recruitmentBlock ?? "")}
            title="The exact block"
            tone="warning"
          />
          <div class="space-y-1 text-sm text-foreground">
            <p class="font-medium">What clears the block</p>
            <p class="text-muted-foreground">
              {data.publishBlock
                ? data.publishBlock.fix
                : "Send the evidence that the Company Auditor asks for on the company screen."}
            </p>
          </div>
          <p class="text-[13px] text-muted-foreground">
            The draft stays in your list. Students see nothing until the posting is published.
          </p>
          <Button disabled type="button">Publish the posting</Button>
        {:else}
          <p class="text-sm text-foreground">
            A student in your program sees this posting after the publish. The deadline and the
            free slot both pass the school rule.
          </p>
          <form action="?/publish" method="POST" use:enhance>
            <Button size="lg" type="submit">Publish the posting</Button>
          </form>
        {/if}
      {:else if primary === "close"}
        <p class="text-sm text-foreground">
          An edit after the first application is blocked. Close the posting with a reason when you
          take no more applications.
        </p>
        <form action="?/close" class="flex flex-wrap items-end gap-3" method="POST" use:enhance>
          <div class="grid gap-1.5">
            <Label for="close-reason">Close reason</Label>
            <Input class="w-full sm:w-72" id="close-reason" name="reason" />
          </div>
          <Button type="submit" variant="outline">Close the posting</Button>
        </form>
      {:else}
        <p class="text-sm text-foreground">
          A closed posting reopens before its deadline while the term is active.
        </p>
        <form action="?/reopen" method="POST" use:enhance>
          <Button type="submit">Reopen the posting</Button>
        </form>
      {/if}
    </div>
  </section>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">
        {data.lock.locked ? "What you can still do" : "Edit the posting"}
      </CardTitle>
      <CardDescription>
        {#if data.canEdit}
          The program stays fixed. The dates use Philippine time.
        {:else}
          {data.lock.reason}
        {/if}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      {#if data.lock.locked}
        <ul class="grid gap-1.5 text-sm text-foreground">
          {#each data.lock.stillAllowed as step (step)}
            <li class="flex gap-2">
              <span aria-hidden="true" class="text-muted-foreground">•</span>
              <span>{step}</span>
            </li>
          {/each}
        </ul>
      {/if}
      <form action="?/update" class="grid gap-4" method="POST" use:enhance>
        <input name="programId" type="hidden" value={posting.programId} />

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="edit-title">Title</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-title"
              name="title"
              value={kept?.title ?? data.values.title}
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="edit-location">Place</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-location"
              name="location"
              value={kept?.location ?? data.values.location}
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
            value={kept?.description ?? data.values.description}
          />
        </div>

        <div class="grid gap-1.5">
          <Label for="edit-conditions">Conditions</Label>
          <Input
            disabled={!data.canEdit}
            id="edit-conditions"
            name="conditions"
            value={kept?.conditions ?? data.values.conditions}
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
              value={kept?.slots ?? data.values.slots}
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="edit-start">Starts</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-start"
              name="startsAt"
              type="date"
              value={kept?.startsAt ?? data.values.startsAt}
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="edit-end">Ends</Label>
            <Input
              disabled={!data.canEdit}
              id="edit-end"
              name="endsAt"
              type="date"
              value={kept?.endsAt ?? data.values.endsAt}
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
            value={kept?.applicationDeadline ?? data.values.applicationDeadline}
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
