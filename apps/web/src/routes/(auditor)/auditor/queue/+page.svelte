<script lang="ts">
  import { Banner, EmptyState, PageHeader, StatusBadge } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { formatDate, reviewTone, statusLabel } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const rows = $derived(data.queue.ok ? data.queue.value : []);
</script>

<svelte:head>
  <title>Review queue · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Claim a request to decide it. You may read the evidence before you claim. You read no student data."
    title="Review queue"
  />

  {#if data.conflictDeclared}
    <Banner description="You can no longer open that request. The Admin can assign another auditor." tone="success" />
  {/if}

  <form class="flex flex-wrap items-end gap-3" method="get">
    <div class="grid gap-1.5">
      <Label for="queue-search">Search by company</Label>
      <Input class="w-64" id="queue-search" name="search" type="search" value={data.search} />
    </div>
    <Button type="submit" variant="outline">Search</Button>
  </form>

  {#if !data.queue.ok}
    <Banner
      description={data.queue.failure.message}
      title="The queue is not available"
      tone="warning"
    />
  {:else if rows.length === 0}
    <EmptyState
      description={data.search
        ? "No request matches this search."
        : "A request appears here after an employer submits a company or asks to act for one."}
      title="No review request"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Requests</CardTitle>
        <CardDescription>
          There is no review timer. A request stays here until an auditor decides it.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#each rows as row (row.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{row.companyName}</p>
                <p class="text-[13px] text-muted-foreground">
                  {row.kindLabel} · Received {formatDate(row.submittedAt)}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <StatusBadge label={statusLabel(row.status)} tone={reviewTone[row.status]} />
                {#if row.auditorName}
                  <span class="text-[13px] text-muted-foreground">
                    {row.claimedByMe ? "Your request" : row.auditorName}
                  </span>
                {/if}
                <Button
                  aria-label={`Open the ${row.kindLabel} request for ${row.companyName}`}
                  href={`/auditor/queue/${row.id}`}
                  size="sm"
                  variant="outline"
                >
                  Open
                </Button>
              </div>
            </div>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
