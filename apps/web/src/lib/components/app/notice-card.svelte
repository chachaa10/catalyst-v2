<script lang="ts">
  import { enhance } from "$app/forms";

  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import StatusBadge from "./status-badge.svelte";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { NoticeView } from "#lib/ojt/views.js";

  interface NoticeLink {
    href: string;
    label: string;
  }

  interface Props {
    /** Where the role opens the records of one related type. */
    links: Record<string, NoticeLink>;
    markReadAction: string;
    notices:
      | { failure: { message: string }; ok: false }
      | { ok: true; value: NoticeView[] };
    title: string;
    unread: number;
  }

  let { links, markReadAction, notices, title, unread }: Props = $props();

  const rows = $derived(notices.ok ? notices.value.slice(0, 5) : []);

  const relatedLabel = (notice: NoticeView) => {
    if (!notice.relatedType) {
      return "Portal notice";
    }
    const link = links[notice.relatedType];
    return link ? link.label : notice.relatedType.replaceAll("_", " ");
  };
</script>

<Card>
  <CardHeader class="gap-1">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <CardTitle class="text-lg font-semibold">{title}</CardTitle>
        <CardDescription>
          The newest five notices about your own records. The email copy stays out of
          this card.
        </CardDescription>
      </div>
      {#if unread > 0}
        <StatusBadge label={`${unread} unread`} tone="attention" />
      {/if}
    </div>
  </CardHeader>
  <CardContent class="space-y-3">
    {#if !notices.ok}
      <p class="text-sm text-muted-foreground">{notices.failure.message}</p>
    {:else if rows.length === 0}
      <p class="text-sm text-muted-foreground">
        No notice yet. A decision on your record shows here.
      </p>
    {:else}
      <ul class="grid gap-2">
        {#each rows as notice (notice.id)}
          {@const link = notice.relatedType ? links[notice.relatedType] : undefined}
          <li class="rounded-lg border border-border p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <p
                class="text-sm font-semibold text-foreground"
                class:opacity-70={notice.readAt !== null}
              >
                {notice.subject}
              </p>
              <span class="text-[12px] font-medium text-muted-foreground">
                {notice.readAt === null ? "Unread" : "Read"}
              </span>
            </div>
            <p class="mt-1 text-[13px] text-muted-foreground">
              {relatedLabel(notice)} · {formatManilaDateTime(notice.createdAt)}
            </p>
            {#if link}
              <a
                class="mt-1 inline-block text-[13px] font-medium text-primary-ink underline underline-offset-2"
                href={link.href}
              >
                {link.label}
              </a>
            {/if}
          </li>
        {/each}
      </ul>

      {#if unread > 0}
        <form action={markReadAction} method="POST" use:enhance>
          <Button class="w-full sm:w-auto" type="submit" variant="outline">
            Mark the notices as read
          </Button>
        </form>
      {/if}
    {/if}
  </CardContent>
</Card>
