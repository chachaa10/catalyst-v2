<script lang="ts">
  import { enhance } from "$app/forms";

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
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const entries = $derived(
    data.journal.ok
      ? data.journal.value.toSorted((left, right) =>
          right.entryDate.localeCompare(left.entryDate)
        )
      : []
  );
</script>

<svelte:head>
  <title>Journal · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Write the day in your own words. The adviser cannot read the journal, and it does not count as hours."
    title="Private journal"
  />

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  {#if !data.journal.ok}
    <Banner
      description={data.journal.failure.message}
      title="The journal is not available"
      tone="warning"
    />
  {:else}
    {#if data.placement === null}
      <Banner
        description="A journal note needs a live placement. The adviser clears your initial folder first."
        title="No live placement"
        tone="warning"
      />
    {:else}
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Add a note</CardTitle>
          <CardDescription>
            Copy a note into a weekly report when it is ready. The report keeps its own text.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action="?/save" class="grid gap-4" method="POST" use:enhance>
            <input name="entryId" type="hidden" value="" />
            <div class="grid gap-1.5 sm:max-w-56">
              <Label for="entry-date">Day</Label>
              <Input id="entry-date" name="entryDate" type="date" value={data.today} />
              {#if form?.errors?.entryDate}
                <p class="text-[13px] font-medium text-danger" role="alert">
                  {form.errors.entryDate[0]}
                </p>
              {/if}
            </div>
            <div class="grid gap-1.5">
              <Label for="entry-body">What did you do?</Label>
              <Textarea
                id="entry-body"
                name="body"
                placeholder="Installed the printer driver on 2 office computers."
                rows={3}
              />
              {#if form?.errors?.body}
                <p class="text-[13px] font-medium text-danger" role="alert">
                  {form.errors.body[0]}
                </p>
              {/if}
            </div>
            <div class="flex justify-end">
              <Button type="submit">Save the note</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    {/if}

    {#if entries.length === 0}
      <EmptyState
        description="Notes stay private. Use them to write the weekly report faster."
        title="No note yet"
      />
    {:else}
      <div class="grid gap-3">
        {#each entries as entry (entry.id)}
          <Card>
            <CardHeader class="gap-1">
              <CardTitle class="text-base font-semibold">
                {formatDate(entry.entryDate)}
              </CardTitle>
              <CardDescription>Edited {formatDate(entry.updatedAt)}</CardDescription>
            </CardHeader>
            <CardContent class="space-y-3">
              <form action="?/save" class="grid gap-3" method="POST" use:enhance>
                <input name="entryId" type="hidden" value={entry.id} />
                <input name="entryDate" type="hidden" value={entry.entryDate} />
                <Textarea
                  aria-label={`Note for ${entry.entryDate}`}
                  name="body"
                  rows={3}
                  value={entry.body}
                />
                <div class="flex flex-wrap justify-end gap-2">
                  <Button type="submit" variant="outline">Save the change</Button>
                </div>
              </form>
              <form action="?/delete" method="POST" use:enhance>
                <input name="entryId" type="hidden" value={entry.id} />
                <Button type="submit" variant="ghost">Delete the note</Button>
              </form>
            </CardContent>
          </Card>
        {/each}
      </div>
    {/if}
  {/if}
</div>
