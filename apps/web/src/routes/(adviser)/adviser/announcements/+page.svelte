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
  import {
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();
</script>

<svelte:head>
  <title>Announcements · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Post the orientation and the hours-check notice. Keep personal documents out of the message."
    title="Announcements"
  />

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Post a notice</CardTitle>
      <CardDescription>
        Students in the section course read the notice on their own screen.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <form action="?/post" class="grid gap-4" method="POST" use:enhance>
        <div class="grid gap-1.5">
          <Label for="title">Title</Label>
          <Input id="title" name="title" />
        </div>
        <div class="grid gap-1.5">
          <Label for="body">Message</Label>
          <Textarea id="body" name="body" rows={3} />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="section-course">Section course</Label>
            <NativeSelect class="w-full" id="section-course" name="sectionCourseId">
              <NativeSelectOption value="">Select a section course</NativeSelectOption>
              {#each data.sections as section (section.id)}
                <NativeSelectOption value={section.id}>
                  {section.code} · {section.programCode}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <div class="grid gap-1.5">
            <Label for="ends-at">Ends on</Label>
            <Input id="ends-at" name="endsAt" type="date" />
          </div>
        </div>
        <div class="flex justify-end">
          <Button type="submit">Post the notice</Button>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if !data.announcements.ok}
    <Banner
      description={data.announcements.failure.message}
      title="The announcements are not available"
      tone="warning"
    />
  {:else if data.announcements.value.length === 0}
    <EmptyState description="A posted notice shows here." title="No notice yet" />
  {:else}
    <div class="grid gap-3">
      {#each data.announcements.value as announcement (announcement.id)}
        <Card>
          <CardHeader class="gap-1">
            <CardTitle class="text-base font-semibold">{announcement.title}</CardTitle>
            <CardDescription>
              {announcement.sectionCourseCode} · {formatDate(announcement.postedAt)}
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-3">
            <p class="text-sm leading-6 text-muted-foreground">{announcement.body}</p>
            <form action="?/remove" class="flex flex-wrap items-end gap-2" method="POST" use:enhance>
              <input name="announcementId" type="hidden" value={announcement.id} />
              <div class="grid gap-1.5">
                <Label for={`reason-${announcement.id}`}>Reason</Label>
                <Input
                  class="w-64"
                  id={`reason-${announcement.id}`}
                  name="reason"
                  placeholder="The hours check moved."
                />
              </div>
              <Button type="submit" variant="outline">Remove the notice</Button>
            </form>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
