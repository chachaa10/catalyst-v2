<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { Banner } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import StatusBadge from "#lib/components/app/status-badge.svelte";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";
  import { cn } from "#lib/utils.js";

  import type { NoticeBoard } from "./home.server.js";
  import { noticeBoardOptions, writeNoticeBoard } from "./notice-query.js";
  import type { StudentScope } from "./notice-query.js";
  import type { PageProps } from "./$types";

  interface Props {
    action: string;
    board: NoticeBoard;
    form: PageProps["form"];
    links: Record<string, { href: string; label: string }>;
    scope: StudentScope;
    title: string;
  }

  let { action, board, form, links, scope, title }: Props = $props();

  const queryClient = useQueryClient();
  const options = $derived(noticeBoardOptions(scope, board));
  const query = createQuery(() => options);
  const confirmed = $derived(query.data ?? board);
  const rows = $derived(confirmed.notices.slice(0, 5));

  let status = $state("");
  let message = $state("");
  let pending = $state(false);
  let formElement = $state<HTMLFormElement>();

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const markReadForm = createForm(() => ({
    defaultValues: { assignment: scope.assignmentId },
    onSubmit: async () => {
      if (pending || !formElement) {
        return;
      }

      pending = true;
      message = "";
      status = "Marking the notices as read…";

      const result = await writeNoticeBoard(
        queryClient,
        options,
        scope,
        formElement,
        action
      );

      pending = false;

      if (!result.ok) {
        const { message: text } = result;
        status = "";
        message = text ?? "";

        return;
      }

      const { notice } = result;
      status = notice ?? "";
    },
  }));

  const markReadValues = markReadForm.useSelector((state) => state.values);

  const relatedLabel = (type: string | null) => {
    if (!type) {
      return "Portal notice";
    }

    const link = links[type];

    return link ? link.label : type.replaceAll("_", " ");
  };
</script>

<Card>
  <CardHeader class="gap-1">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <CardTitle class="text-lg font-semibold">{title}</CardTitle>
        <CardDescription>
          The newest five notices about your own records. The email copy stays out
          of this card.
        </CardDescription>
      </div>
      {#if confirmed.counts.unread > 0}
        <StatusBadge label={`${confirmed.counts.unread} unread`} tone="attention" />
      {/if}
    </div>
  </CardHeader>
  <CardContent class="space-y-3">
    {#if !query.isRefetchError && message}
      <Banner description={message} title="The notices were not marked as read" tone="error" />
    {/if}
    {#if query.isRefetchError}
      <Banner
        description="The notice board could not refresh. Reopen Student Home to check the notices."
        title="The notices could not refresh"
        tone="warning"
      />
    {/if}
    {#if rows.length === 0}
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
                class={cn(
                  "text-sm font-semibold text-foreground",
                  notice.readAt !== null && "opacity-70"
                )}
              >
                {notice.subject}
              </p>
              <span class="text-[12px] font-medium text-muted-foreground">
                {notice.readAt === null ? "Unread" : "Read"}
              </span>
            </div>
            <p class="mt-1 text-[13px] text-muted-foreground">
              {relatedLabel(notice.relatedType)} · {formatManilaDateTime(notice.createdAt)}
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
    {/if}

    {#if confirmed.counts.unread > 0}
      <form
        action={action}
        {@attach rememberForm}
        method="POST"
        onsubmit={(event) => {
          event.preventDefault();
          if (!pending && !markReadForm.state.isSubmitting) {
            status = "";
            void markReadForm.handleSubmit();
          }
        }}
      >
        <input name="assignment" type="hidden" value={markReadValues.current.assignment} />
        <Button class="w-full sm:w-auto" disabled={pending} type="submit" variant="outline">
          {pending ? "Marking as read…" : "Mark the notices as read"}
        </Button>
      </form>
    {/if}
    {#if form && "notice" in form && typeof form.notice === "string"}
      <p class="text-sm text-success" role="status">{form.notice}</p>
    {/if}
    {#if form && "message" in form && typeof form.message === "string"}
      <p class="text-sm text-destructive" role="alert">{form.message}</p>
    {/if}
    <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">
      {status}
    </div>
  </CardContent>
</Card>
