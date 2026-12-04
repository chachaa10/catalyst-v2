<script lang="ts">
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
  import { StatusBadge } from "#lib/components/app/index.js";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import type { EmployerScope } from "./employer-scope.js";
  import {
    employerBody,
    employerOptions,
    employerWrite,
  } from "./employer-query.js";

  type NoticeData = PageProps["data"]["notices"];

  type CountData = PageProps["data"]["counts"];

  let {
    counts,
    links,
    notices,
    scope,
  }: {
    counts: CountData;
    links: Record<string, { href: string; label: string }>;
    notices: NoticeData;
    scope: EmployerScope;
  } = $props();

  const client = useQueryClient();

  const options = $derived(
    employerOptions({
      client,
      initialData: { counts, notices },
      params: {},
      parts: ["notices"],
      scope,
      url: "/employer/data/notices",
    })
  );

  const query = createQuery(() => options);

  const confirmed: { counts: CountData; notices: NoticeData } = $derived(
    query.data ?? { counts, notices }
  );

  const rows = $derived(confirmed.notices.ok ? confirmed.notices.value : []);

  const noticeFailure = $derived(
    !confirmed.notices.ok && "failure" in confirmed.notices
      ? confirmed.notices.failure
      : null
  );

  const unread = $derived(confirmed.counts.unread);

  const question = "The result is unknown. Open the notices again.";
  let problem = $state("");

  const noticeForm = createForm(() => ({
    defaultValues: {},
    onSubmit: async () => {
      const result = await employerWrite({
        action: "markRead",
        body: employerBody(scope, {}),
        client,
        optimistic: (current: { counts: CountData; notices: NoticeData }) => {
          const now = new Date().toISOString();

          return {
            counts: { ...current.counts, unread: 0 },
            notices: current.notices.ok
              ? {
                  ok: true as const,
                  value: current.notices.value.map((notice) => ({
                    ...notice,
                    readAt: notice.readAt ?? now,
                  })),
                }
              : current.notices,
          };
        },
        queryKey: options.queryKey,
      });

      if (result.ok) {
        problem = "";

        return;
      }

      problem =
        "transport" in result ? question : (result.failure?.error ?? question);
    },
  }));

  const submitting = noticeForm.useSelector((state) => state.isSubmitting);

  const relatedLabel = (type: string | null) => {
    if (!type) {
      return "Portal notice";
    }

    return links[type]?.label ?? type.replaceAll("_", " ");
  };
</script>

<Card>
  <CardHeader class="gap-1">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <CardTitle class="text-lg font-semibold">Notices</CardTitle>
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
    {#if !confirmed.notices.ok}
      <p class="text-sm text-muted-foreground">
        {noticeFailure?.message}
      </p>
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
                class={[
                  "text-sm font-semibold text-foreground",
                  { "opacity-70": notice.readAt !== null },
                ]}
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

      {#if unread > 0}
        <form
          action="?/markRead"
          method="POST"
          onsubmit={(event) => {
            event.preventDefault();
            if (!submitting.current) {
              problem = "";
              void noticeForm.handleSubmit();
            }
          }}
        >
          <input name="assignment" type="hidden" value={scope.assignmentId} />
          <input name="company" type="hidden" value={scope.companyId} />
          <Button
            class="w-full sm:w-auto"
            disabled={submitting.current}
            type="submit"
            variant="outline"
          >
            {submitting.current ? "Saving…" : "Mark the notices as read"}
          </Button>
        </form>
      {/if}
    {/if}
    {#if problem}
      <p class="text-[13px] font-medium text-destructive" role="alert">{problem}</p>
    {/if}
    {#if query.isRefetchError}
      <p class="text-[13px] font-medium text-destructive" role="alert">
        The notices could not refresh. Open the notices again.
      </p>
    {/if}
  </CardContent>
</Card>
