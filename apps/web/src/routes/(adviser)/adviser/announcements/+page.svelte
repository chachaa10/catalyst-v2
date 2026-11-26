<script lang="ts">
  import { enhance } from "$app/forms";

  import {
    Banner,
    EmptyState,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import {
    formatManilaDate,
    formatManilaDateTime,
    toManilaDateTimeInput,
  } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const notices = $derived(data.announcements.ok ? data.announcements.value : []);

  /**
   * A live notice, a notice that ended, or one that a removal closed.
   * A past end time hides the notice without a sweep, so the screen reads the
   * clock as well as the row status.
   */
  const stateOf = (notice: (typeof notices)[number]) => {
    if (notice.status === "removed") {
      return { label: "Removed", tone: "neutral" as const };
    }
    if (notice.status === "expired") {
      return { label: "Ended", tone: "neutral" as const };
    }
    const ended =
      notice.endsAt !== null && new Date(notice.endsAt).getTime() <= Date.now();
    return ended
      ? { label: "Ended", tone: "neutral" as const }
      : { label: "Posted", tone: "success" as const };
  };
</script>

<svelte:head>
  <title>Announcements · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Post the orientation and the hours-check notice to one section course. Students read it on their own screen."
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
        Title {data.limits.titleMin} to {data.limits.titleMax} characters. Notice{" "}
        {data.limits.bodyMin} to {data.limits.bodyMax} characters. The end time
        must follow now. Keep personal documents out of the message.
      </CardDescription>
    </CardHeader>
    <CardContent>
      {#if data.sections.length === 0}
        <Banner
          description="Your account holds no section course yet. The Admin assigns it first."
          tone="warning"
        />
      {/if}

      <form action="?/post" class="grid gap-4" method="POST" use:enhance>
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="notice-section">Section course</Label>
            <NativeSelect class="w-full" id="notice-section" name="sectionCourseId">
              <NativeSelectOption value="">Select the section course</NativeSelectOption>
              {#each data.sections as section (section.id)}
                <NativeSelectOption value={section.id}>
                  {section.code} · {section.programCode}
                </NativeSelectOption>
              {/each}
            </NativeSelect>
          </div>
          <div class="grid gap-1.5">
            <Label for="notice-ends">Ends on</Label>
            <Input
              id="notice-ends"
              min={data.today}
              name="endsAt"
              type="datetime-local"
            />
            <p class="text-[13px] text-muted-foreground">
              Philippine time. Leave it empty to keep the notice posted.
            </p>
          </div>
        </div>

        <div class="grid gap-1.5">
          <Label for="notice-title">Title</Label>
          <Input id="notice-title" name="title" maxlength={data.limits.titleMax} />
        </div>

        <div class="grid gap-1.5">
          <Label for="notice-body">Notice</Label>
          <Textarea
            id="notice-body"
            maxlength={data.limits.bodyMax}
            name="body"
            rows={3}
            placeholder="Bring the signed weekly reports on Friday, 2 pm."
          />
        </div>

        <div class="flex justify-end">
          <Button disabled={data.sections.length === 0} type="submit">
            Post the notice
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if !data.announcements.ok}
    <Banner
      description={data.announcements.failure.message}
      title="The notices are not available"
      tone="warning"
    />
  {:else if notices.length === 0}
    <EmptyState description="A posted notice shows here." title="No notice yet" />
  {:else}
    <div class="grid gap-3">
      {#each notices as notice (notice.id)}
        {@const state = stateOf(notice)}
        <Card>
          <CardHeader class="gap-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">{notice.title}</CardTitle>
                <CardDescription>
                  {notice.sectionCourseCode} · posted {formatManilaDateTime(notice.postedAt)}
                  {#if notice.endsAt}
                    · ends {formatManilaDateTime(notice.endsAt)}
                  {/if}
                </CardDescription>
              </div>
              <StatusBadge label={state.label} tone={state.tone} />
            </div>
          </CardHeader>
          <CardContent class="space-y-4">
            <p class="text-sm leading-6 text-muted-foreground">{notice.body}</p>

            <form action="?/update" class="grid gap-3 border-t border-border pt-3" method="POST" use:enhance>
              <input name="announcementId" type="hidden" value={notice.id} />
              <div class="grid gap-1.5">
                <Label for={`title-${notice.id}`}>Title</Label>
                <Input
                  id={`title-${notice.id}`}
                  maxlength={data.limits.titleMax}
                  name="title"
                  value={notice.title}
                />
              </div>
              <div class="grid gap-1.5">
                <Label for={`body-${notice.id}`}>Notice</Label>
                <Textarea
                  id={`body-${notice.id}`}
                  maxlength={data.limits.bodyMax}
                  name="body"
                  rows={3}
                  value={notice.body}
                />
              </div>
              <div class="grid gap-1.5 sm:max-w-64">
                <Label for={`ends-${notice.id}`}>Ends on</Label>
                <Input
                  id={`ends-${notice.id}`}
                  name="endsAt"
                  type="datetime-local"
                  value={toManilaDateTimeInput(notice.endsAt)}
                />
                <p class="text-[13px] text-muted-foreground">
                  Leave it empty to remove the end date.
                </p>
              </div>
              <div class="flex justify-end">
                <Button type="submit" variant="outline">Save the change</Button>
              </div>
            </form>

            <form action="?/remove" class="grid gap-3 border-t border-border pt-3" method="POST" use:enhance>
              <input name="announcementId" type="hidden" value={notice.id} />
              <div class="grid gap-1.5">
                <Label for={`reason-${notice.id}`}>Remove the notice</Label>
                <Input
                  id={`reason-${notice.id}`}
                  name="reason"
                  placeholder="The hours check moved to next week."
                />
                <p class="text-[13px] text-muted-foreground">
                  Write a reason with {data.limits.reasonMin} characters or more. It stays on record.
                </p>
              </div>
              <div class="flex justify-end">
                <Button type="submit" variant="ghost">Remove the notice</Button>
              </div>
            </form>

            {#if notice.status === "removed"}
              <p class="text-[13px] text-muted-foreground">
                Removed {formatManilaDate(notice.removedAt)}. Students no longer see it.
              </p>
            {/if}
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
