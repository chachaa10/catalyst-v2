<script lang="ts">
  import DownloadIcon from "@lucide/svelte/icons/download";
  import FileTextIcon from "@lucide/svelte/icons/file-text";

  import { Banner, EmptyState } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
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
  <StudentPageHeader
    description="Your adviser shares the current school forms here. A download is not a signature. The school keeps the signed and sealed papers."
    title="Forms and instructions"
    titleClass="text-wallet-deep"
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
    <div class="overflow-hidden rounded-2xl bg-card">
      <ul class="divide-y divide-border/70">
        {#each templates as template (template.kind)}
          <li class="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:p-6">
            <span
              aria-hidden="true"
              class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft"
            >
              <FileTextIcon class="size-5 text-wallet-deep" aria-hidden="true" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-base font-semibold text-balance text-wallet-deep">
                {template.label}
              </p>
              <p
                class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground"
              >
                {template.instructions}
              </p>
              <p
                class="mt-1 text-sm font-normal tabular-nums text-muted-foreground"
              >
                Version {template.version} · published {formatDate(template.publishedAt)}
              </p>
            </div>
            <Button class="shrink-0 self-start" href={template.file.href} variant="outline">
              <DownloadIcon class="size-4" aria-hidden="true" />
              Download the form
            </Button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <section
    aria-labelledby="adviser-instructions-heading"
    class="rounded-2xl bg-card p-5 sm:p-6"
  >
    <h2
      id="adviser-instructions-heading"
      class="text-lg font-semibold text-foreground"
    >
      Instructions from your adviser
    </h2>
    <p
      class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground"
    >
      The adviser announces the orientation and the hours check here.
    </p>
    <div class="mt-4">
      {#if announcementFailure && announcementFailure.code !== "UNAVAILABLE"}
        <Banner description={announcementFailure.message} tone="warning" />
      {:else if announcementFailure || announcements.length === 0}
        <p class="text-sm font-normal text-muted-foreground">No announcement yet.</p>
      {:else}
        <ul class="divide-y divide-border/70">
          {#each announcements as announcement (announcement.id)}
            <li class="py-4 first:pt-0 last:pb-0">
              <p class="text-base font-semibold text-foreground">{announcement.title}</p>
              <p
                class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground"
              >
                {announcement.body}
              </p>
              <p
                class="mt-1 text-sm font-normal tabular-nums text-muted-foreground"
              >
                {formatDate(announcement.postedAt)} · {announcement.sectionCourseCode}
              </p>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </section>
</div>
