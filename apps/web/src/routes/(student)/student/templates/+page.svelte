<script lang="ts">
  import DownloadIcon from "@lucide/svelte/icons/download";

  import { Banner, EmptyState, PageHeader } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { formatDate } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const templates = $derived(
    "value" in data.templates ? data.templates.value : []
  );

  const templateFailure = $derived(
    "failure" in data.templates && data.templates.failure !== undefined
      ? data.templates.failure
      : null
  );

  const announcements = $derived(
    "value" in data.announcements ? data.announcements.value : []
  );

  const announcementFailure = $derived(
    "failure" in data.announcements && data.announcements.failure !== undefined
      ? data.announcements.failure
      : null
  );
</script>

<svelte:head>
  <title>Forms and instructions · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Your adviser shares the current school forms here. A download is not a signature. The school keeps the signed and sealed papers."
    title="Forms and instructions"
  />

  {#if templateFailure?.code === "NOT_FOUND"}
    <Banner
      description="The Admin assigns your section course first. Your adviser then publishes the seven forms."
      title="No section course yet"
      tone="info"
    />
  {:else if templateFailure}
    <Banner
      description={templateFailure.message}
      title="The forms are not available"
      tone="warning"
    />
  {:else if templates.length === 0}
    <EmptyState
      description="Your adviser publishes the forms for your section course. Check again after the orientation."
      title="No form published yet"
    />
  {:else}
    <div class="grid gap-3">
      {#each templates as template (template.kind)}
        <Card>
          <CardHeader class="gap-1">
            <CardTitle class="text-base font-semibold">{template.label}</CardTitle>
            <CardDescription>
              Version {template.version} · published {formatDate(template.publishedAt)}
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-3">
            <p class="text-sm leading-6 text-muted-foreground">{template.instructions}</p>
            <Button href={template.file.href} variant="outline">
              <DownloadIcon class="size-4" aria-hidden="true" />
              Download the form
            </Button>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Instructions from your adviser</CardTitle>
      <CardDescription>
        The adviser announces the orientation and the hours check here.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      {#if announcementFailure && announcementFailure.code !== "UNAVAILABLE"}
        <Banner description={announcementFailure.message} tone="warning" />
      {:else if announcementFailure || announcements.length === 0}
        <p class="text-sm text-muted-foreground">No announcement yet.</p>
      {:else}
        {#each announcements as announcement (announcement.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <p class="text-sm font-semibold text-foreground">{announcement.title}</p>
            <p class="mt-1 text-[13px] leading-5 text-muted-foreground">{announcement.body}</p>
            <p class="mt-1 text-[12px] text-muted-foreground">
              {formatDate(announcement.postedAt)} · {announcement.sectionCourseCode}
            </p>
          </div>
        {/each}
      {/if}
    </CardContent>
  </Card>
</div>
