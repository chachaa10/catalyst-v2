<script lang="ts">
  import { goto } from "$app/navigation";
  import ClipboardListIcon from "@lucide/svelte/icons/clipboard-list";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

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
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { untrack } from "svelte";
  import { z } from "zod";

  import {
    reviewCaseHref,
    reviewHref,
    reviewKindLabels,
    reviewKinds,
  } from "#lib/ojt/review-queue.js";
  import type { ReviewCaseKind, ReviewItem } from "#lib/ojt/review-queue.js";

  import type { PageProps } from "./$types";
  import { emptyQueuePayload, queueViewOf } from "./queue.js";
  import type { ReviewQueuePayload } from "./queue.js";
  import { reviewQueueOptions } from "./review-query.js";

  let { data }: PageProps = $props();

  const reviewItemSchema = z.object({
    companyName: z.string().nullable(),
    detail: z.string(),
    focusId: z.string(),
    href: z.string(),
    id: z.string(),
    kind: z.enum(["folders", "war", "narratives"]),
    stateLabel: z.string(),
    studentName: z.string(),
    submittedAt: z.string().nullable(),
    tone: z.enum(["success", "warning", "danger", "active", "neutral"]),
  }) satisfies z.ZodType<ReviewItem>;

  const reviewQueuePayloadSchema = z.object({
    counts: z.object({
      all: z.number(),
      folders: z.number(),
      narratives: z.number(),
      war: z.number(),
    }),
    failures: z.array(z.string()),
    items: z.array(reviewItemSchema),
    status: z.enum(["empty", "failed", "no-match", "ready"]),
    total: z.number(),
  }) satisfies z.ZodType<ReviewQueuePayload>;

  const client = useQueryClient();

  const initialPayload = $derived.by(() => {
    const parsed = reviewQueuePayloadSchema.safeParse(data.queue);

    return parsed.success ? parsed.data : emptyQueuePayload;
  });

  const options = $derived(
    reviewQueueOptions(client, data.scope, initialPayload)
  );

  const query = createQuery(() => options);
  const confirmed = $derived(query.data ?? initialPayload);
  const queue = $derived(queueViewOf(confirmed, data.filter));
  const filter = $derived(data.filter);
  const filtered = $derived(filter.kind !== "all" || filter.search.length > 0);

  
  const searchForm = createForm(() => ({
    defaultValues: { kind: filter.kind, q: filter.search },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();

      if (value.kind !== "all") {
        params.set("kind", value.kind);
      }

      if (value.q.trim().length > 0) {
        params.set("q", value.q.trim());
      }

      const search = params.toString();
      await goto(search.length > 0 ? `/adviser/reviews?${search}` : "/adviser/reviews");
    },
  }));

  $effect(() => {
    const { kind, search } = filter;
    
    
    untrack(() => {
      searchForm.setFieldValue("kind", kind);
      searchForm.setFieldValue("q", search);
    });
  });

  
  const caseLabels: Record<ReviewCaseKind, string> = {
    folders: "Open the folder",
    narratives: "Open the Narrative Report",
    war: "Open the signed report",
  };

  
  let restored = $state(false);

  $effect(() => {
    const focusId = filter.focus;

    if (restored || focusId.length === 0) {
      return;
    }

    const row = document.querySelector<HTMLElement>(
      `#${CSS.escape(focusId)}`
    );

    if (!row) {
      return;
    }

    restored = true;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  });
</script>

<svelte:head>
  <title>Review queue · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="The initial folders, the signed weekly reports, and the Narrative Reports of your students. The oldest copy waits first."
    title="Review queue"
  />

  <Card>
    <CardContent class="grid gap-4">
      <nav aria-label="Filter the review queue" class="flex flex-wrap gap-2">
        {#each reviewKinds as kind (kind)}
          <Button
            aria-current={filter.kind === kind ? "page" : undefined}
            href={reviewHref({ ...filter, focus: "", kind })}
            variant={filter.kind === kind ? "default" : "outline"}
          >
            {reviewKindLabels[kind]}
            <span class="text-xs opacity-80" data-review-count>
              {queue.counts[kind]}
            </span>
          </Button>
        {/each}
      </nav>

      <form
        action="/adviser/reviews"
        class="flex flex-wrap items-end gap-3"
        method="get"
        onsubmit={(event) => {
          event.preventDefault();
          void searchForm.handleSubmit();
        }}
      >
        <searchForm.Field name="kind">
          {#snippet children(field)}
            <input name={field.name} type="hidden" value={field.state.value} />
          {/snippet}
        </searchForm.Field>
        <searchForm.Field name="q">
          {#snippet children(field)}
            <div class="grid gap-1.5">
              <Label for="review-search">Search by student or company</Label>
              <Input
                class="w-full sm:w-64"
                id="review-search"
                name={field.name}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="search"
                value={field.state.value}
              />
            </div>
          {/snippet}
        </searchForm.Field>
        <Button type="submit" variant="outline">Search</Button>
        {#if filtered}
          <Button href="/adviser/reviews" variant="ghost">Clear the filter</Button>
        {/if}
      </form>
    </CardContent>
  </Card>

  {#if queue.failures.length > 0 || query.isRefetchError}
    <div class="space-y-3">
      {#each queue.failures as failure (failure)}
        <Banner
          description={failure}
          title="A list did not answer"
          tone="warning"
        />
      {/each}
      {#if query.isRefetchError}
        <Banner
          description="The queue could not refresh. Reopen Reviews to check the waiting cases."
          title="The refresh did not answer"
          tone="warning"
        />
      {/if}
      <Button data-sveltekit-reload href={reviewHref(filter)} variant="outline">
        Try again
      </Button>
    </div>
  {/if}

  {#if queue.status === "empty"}
    <EmptyState
      description="A folder, a signed week, or a report appears here when a student sends it."
      icon={ClipboardListIcon}
      title="No work waits for you."
    />
  {:else if queue.status === "no-match"}
    <EmptyState
      description="Change the search or clear the filter."
      icon={ClipboardListIcon}
      title="No case matches this filter."
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">
          {reviewKindLabels[filter.kind]} · {queue.items.length}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ol class="grid gap-3">
          {#each queue.items as item (item.focusId)}
            
            <li
              class="rounded-lg border border-border bg-card p-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              data-review-row
              id={item.focusId}
              tabindex="-1"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {reviewKindLabels[item.kind]}
                  </p>
                  <p class="text-sm font-semibold break-words text-foreground">
                    {item.studentName}
                  </p>
                  {#if item.companyName}
                    <p class="text-[13px] break-words text-muted-foreground">
                      {item.companyName}
                    </p>
                  {/if}
                  <p class="text-[13px] break-words text-muted-foreground">
                    {item.detail}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <StatusBadge label={item.stateLabel} tone={item.tone} />
                  <Button
                    href={reviewCaseHref(item, filter)}
                    size="sm"
                    variant="outline"
                  >
                    {caseLabels[item.kind]}
                  </Button>
                </div>
              </div>
            </li>
          {/each}
        </ol>
      </CardContent>
    </Card>
  {/if}
</div>
