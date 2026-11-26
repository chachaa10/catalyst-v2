<script lang="ts">
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import BuildingIcon from "@lucide/svelte/icons/building";
  import UserCheckIcon from "@lucide/svelte/icons/user-check";

  import {
    Banner,
    EmptyState,
    PageHeader,
    StatusBadge,
    SummaryCard
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { formatDate, reviewTone, statusLabel } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const queue = $derived(data.queue.ok ? data.queue.value : []);
  const unclaimed = $derived(queue.filter((row) => row.auditorName === null));
  const assigned = $derived(queue.filter((row) => row.claimedByMe));
</script>

<svelte:head>
  <title>Company Auditor · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Check the company registration and the access of each representative. These are two separate decisions with one owner each."
    title="Company reviews"
  >
    {#snippet actions()}
      <Button href="/auditor/queue">
        Open the review queue
        <ArrowRightIcon class="size-4" aria-hidden="true" />
      </Button>
    {/snippet}
  </PageHeader>

  {#if !data.queue.ok}
    <Banner
      description={data.queue.failure.message}
      title="The review queue is not available"
      tone="warning"
    />
  {:else}
    <div class="grid gap-4 sm:grid-cols-3">
      <SummaryCard
        hint="No auditor holds the request yet."
        icon={BuildingIcon}
        label="Unclaimed requests"
        value={String(unclaimed.length)}
      />
      <SummaryCard
        hint="You decide these requests."
        icon={UserCheckIcon}
        label="Your requests"
        value={String(assigned.length)}
      />
      <SummaryCard
        hint="A request holds one decision."
        label="Waiting for a decision"
        value={String(queue.length)}
      />
    </div>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Waiting for a decision</CardTitle>
        <CardDescription>
          You can read the evidence before you claim a request. Catalyst logs each file read.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#if queue.length === 0}
          <EmptyState
            description="A request appears here after an employer submits a company or asks to act for one."
            title="No review request"
          />
        {:else}
          {#each queue.slice(0, 5) as row (row.id)}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{row.companyName}</p>
                <p class="text-[13px] text-muted-foreground">
                  {row.kind === "company" ? "Company registration" : "Representative access"} ·
                  sent {formatDate(row.submittedAt)}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <StatusBadge label={statusLabel(row.status)} tone={reviewTone[row.status]} />
                <Button href={`/auditor/queue/${row.id}`} size="sm" variant="outline">
                  Open
                </Button>
              </div>
            </div>
          {/each}
          <p class="text-[13px] text-muted-foreground">
            {unclaimed.length} request{#if unclaimed.length === 1}{:else}s{/if} in the queue.
          </p>
        {/if}
      </CardContent>
    </Card>
  {/if}
</div>
