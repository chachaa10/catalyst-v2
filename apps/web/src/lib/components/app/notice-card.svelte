<script lang="ts">
  import { applyAction, deserialize } from "$app/forms";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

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
  import { settle } from "#lib/settle.ts";
  import { cn } from "#lib/utils.js";

  import type { NoticeView } from "#lib/ojt/views.js";

  interface NoticeScope {
    assignmentId: string;
    role: string;
    userId: string;
  }

  interface NoticeLink {
    href: string;
    label: string;
  }

  interface Props {
    /** Where the role opens the records of one related type. */
    links: Record<string, NoticeLink>;
    /** SvelteKit action feedback from the current page. */
    actionResult: Record<string, unknown> | null;
    markReadAction: string;
    notices:
      | { failure: { message: string }; ok: false }
      | { ok: true; value: NoticeView[] };
    title: string;
    unread: number;
    scope: NoticeScope;
  }

  let { actionResult, links, markReadAction, notices, title, unread, scope }: Props = $props();

  interface NoticeBoard {
    notices: NoticeView[];
    unread: number;
  }

  const queryClient = useQueryClient();
  const queryKey = $derived([
    "adviser",
    "notices",
    scope.userId,
    scope.role,
    scope.assignmentId,
  ] as const);
  const search = $derived(
    new URLSearchParams({ assignment: scope.assignmentId })
  );
  const initialBoard = $derived<NoticeBoard>({
    notices: notices.ok ? notices.value : [],
    unread,
  });
  const boardQuery = createQuery(() => ({
    gcTime: 5 * 60_000,
    initialData: initialBoard,
    queryFn: async ({ signal }): Promise<NoticeBoard> => {
      const response = await fetch(`/adviser/notices?${search}`, { signal });
      if (!response.ok || response.redirected) {
        throw new Error("The notice board could not refresh. Reopen Adviser Home.");
      }
      return response.json();
    },
    queryKey,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 60_000,
  }));
  const board = $derived(boardQuery.data ?? initialBoard);
  const rows = $derived(board.notices.slice(0, 5));

  let formElement = $state<HTMLFormElement>();
  let pending = $state(false);
  let transportError = $state("");

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;
    return () => {
      formElement = undefined;
    };
  };

  const markReadForm = createForm(() => ({
    defaultValues: {},
    onSubmit: async () => {
      if (pending || !formElement) {
        return;
      }

      pending = true;
      transportError = "";

      const filter = { exact: true, queryKey };
      const entry = queryClient.getQueryCache().find(filter);
      await queryClient.cancelQueries(filter);
      const previous = queryClient.getQueryState<NoticeBoard>(queryKey);
      const snapshot = previous?.data;
      const stillCurrent = () =>
        entry !== undefined && queryClient.getQueryCache().find(filter) === entry;
      const restore = () => {
        if (snapshot && previous && stillCurrent()) {
          queryClient.setQueryData(queryKey, snapshot, {
            updatedAt: previous.dataUpdatedAt,
          });
        }
      };

      if (snapshot && stillCurrent()) {
        const now = new Date().toISOString();
        queryClient.setQueryData<NoticeBoard>(
          queryKey,
          {
            notices: snapshot.notices.map((notice) => ({
              ...notice,
              readAt: notice.readAt ?? now,
            })),
            unread: 0,
          },
          { updatedAt: previous?.dataUpdatedAt }
        );
      }

      const sent = await settle(async () => {
        const response = await fetch(markReadAction, {
          body: new FormData(formElement),
          headers: { accept: "application/json", "x-sveltekit-action": "true" },
          method: "POST",
        });
        return deserialize(await response.text());
      });

      if (!sent.ok) {
        restore();
        transportError = "The notices were not marked as read. Try again.";
        pending = false;
        return;
      }

      await applyAction(sent.value);
      if (sent.value.type === "failure" || sent.value.type === "error") {
        restore();
      } else if (sent.value.type === "success") {
        const resultData = sent.value.data as
          | { unchanged?: unknown }
          | null
          | undefined;
        if (resultData?.unchanged === true) {
          restore();
        } else {
          await queryClient.invalidateQueries(filter);
        }
      }
      pending = false;
    },
  }));

  const isSubmitting = markReadForm.useSelector((state) => state.isSubmitting);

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
      {#if board.unread > 0}
        <StatusBadge label={`${board.unread} unread`} tone="attention" />
      {/if}
    </div>
  </CardHeader>
  <CardContent class="space-y-3">
    {#if transportError}
      <p class="text-sm text-destructive" role="alert">{transportError}</p>
    {/if}
    {#if boardQuery.isRefetchError}
      <p class="text-sm text-destructive" role="alert">
        The notice board could not refresh. Reopen Adviser Home.
      </p>
    {/if}
    {#if !notices.ok && rows.length === 0}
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
              <p class={cn("text-sm font-semibold text-foreground", notice.readAt !== null && "opacity-70")}>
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

      {#if board.unread > 0}
        <form
          action={markReadAction}
          {@attach rememberForm}
          method="POST"
          onsubmit={(event) => {
            event.preventDefault();
            if (!pending && !isSubmitting.current) {
              void markReadForm.handleSubmit();
            }
          }}
        >
          <Button class="w-full sm:w-auto" disabled={pending} type="submit" variant="outline">
            {pending ? "Marking as read…" : "Mark the notices as read"}
          </Button>
        </form>
      {/if}
    {/if}
    {#if actionResult && "notice" in actionResult && typeof actionResult.notice === "string"}
      <p class="text-sm text-success" role="status">{actionResult.notice}</p>
    {/if}
    {#if actionResult && "message" in actionResult && typeof actionResult.message === "string"}
      <p class="text-sm text-destructive" role="alert">{actionResult.message}</p>
    {/if}
  </CardContent>
</Card>
