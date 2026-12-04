<script lang="ts">
  import { goto } from "$app/navigation";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";
  import { z } from "zod";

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
  import type { ReviewRequestRow } from "#lib/ojt/views.js";

  import type { PageProps } from "./$types";
  import { auditorQueueOptions } from "./queue-query.js";

  let { data }: PageProps = $props();

  const reviewRequestRowSchema = z.object({
    auditorName: z.string().nullable(),
    claimedByMe: z.boolean(),
    companyName: z.string(),
    id: z.string(),
    kind: z.enum(["company", "representative"]),
    kindLabel: z.string(),
    latestRevision: z.number().nullable(),
    status: z.enum(["draft", "in_review", "approved", "rejected", "returned"]),
    submittedAt: z.string(),
  }) satisfies z.ZodType<ReviewRequestRow>;

  const initialRows = $derived.by(() => {
    const parsed = z
      .array(reviewRequestRowSchema)
      .safeParse(data.queue.ok ? data.queue.value : []);

    return parsed.success ? parsed.data : [];
  });

  const client = useQueryClient();

  const options = $derived(
    auditorQueueOptions(
      client,
      data.scope,
      data.search,
      initialRows
    )
  );

  const queue = createQuery(() => options);
  const rows = $derived(queue.data ?? []);

  const requestFailure = $derived.by(() =>
    data.queue.ok ? null : data.queue.failure.message
  );

  const filterForm = createForm(() => ({
    defaultValues: { search: data.search },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();

      if (value.search.trim()) {params.set("search", value.search.trim());}

      const search = params.toString();
      await goto(search ? `/auditor/queue?${search}` : "/auditor/queue");
    },
  }));

  $effect(() => {
    const {search} = data;
    untrack(() => filterForm.setFieldValue("search", search));
  });

  
  
  $effect(() => {
    client.setQueryData(options.queryKey, initialRows);
  });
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

  <form
    action="/auditor/queue"
    class="flex flex-wrap items-end gap-3"
    method="get"
    onsubmit={(event) => {
      event.preventDefault();
      void filterForm.handleSubmit();
    }}
  >
    <filterForm.Field name="search">
      {#snippet children(field)}
        <div class="grid gap-1.5">
          <Label for="queue-search">Search by company</Label>
          <Input
            class="w-64"
            id="queue-search"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            type="search"
            value={field.state.value}
          />
        </div>
      {/snippet}
    </filterForm.Field>
    <Button type="submit" variant="outline">Search</Button>
  </form>

  {#if requestFailure}
    <Banner description={requestFailure} title="The queue is not available" tone="warning" />
  {:else if queue.isRefetchError}
    <Banner description="The queue could not refresh. Reopen the queue to check it." tone="warning" />
  {:else if rows.length === 0}
    <EmptyState
      description={data.search
        ? "No request matches this search."
        : "A request appears here after an employer submits a company or asks to act for one."}
      title="No review request"
    />
  {:else}
    <Card aria-labelledby="review-queue-title">
      <CardHeader>
        <CardTitle class="text-lg font-semibold" id="review-queue-title">Requests</CardTitle>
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
