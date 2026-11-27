<script lang="ts">
  import ClipboardListIcon from "@lucide/svelte/icons/clipboard-list";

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
  import {
    reviewCaseHref,
    reviewHref,
    reviewKindLabels,
    reviewKinds,
  } from "#lib/ojt/review-queue.js";
  import type { ReviewCaseKind } from "#lib/ojt/review-queue.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const queue = $derived(data.queue);
  const filter = $derived(data.filter);
  const filtered = $derived(filter.kind !== "all" || filter.search.length > 0);

  /** The control beside each row names its case kind. */
  const caseLabels: Record<ReviewCaseKind, string> = {
    folders: "Open the folder",
    narratives: "Open the Narrative Report",
    war: "Open the signed report",
  };

  /**
   * Coming back from a case restores the place: the row takes the focus and
   * scrolls into view, so the adviser resumes at the same item.
   */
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

  <form action="/adviser/reviews" class="flex flex-wrap items-end gap-3" method="get">
    <input name="kind" type="hidden" value={filter.kind} />
    <div class="grid gap-1.5">
      <Label for="review-search">Search by student or company</Label>
      <Input
        class="w-full sm:w-64"
        id="review-search"
        name="q"
        type="search"
        value={filter.search}
      />
    </div>
    <Button type="submit" variant="outline">Search</Button>
    {#if filtered}
      <Button href="/adviser/reviews" variant="ghost">Clear the filter</Button>
    {/if}
  </form>

  {#if queue.failures.length > 0}
    <div class="space-y-3">
      {#each queue.failures as failure (failure)}
        <Banner
          description={failure}
          title="A list did not answer"
          tone="warning"
        />
      {/each}
      <Button href={reviewHref(filter)} variant="outline">Try again</Button>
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
            <!-- ste-svelte-tag-ok: the row takes the focus when the adviser returns -->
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
