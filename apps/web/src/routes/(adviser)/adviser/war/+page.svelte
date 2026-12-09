<script lang="ts">
  import { goto } from "$app/navigation";
  import { createForm } from "@tanstack/svelte-form";
  import { untrack } from "svelte";

  import { Banner, EmptyState, PageHeader, StatusBadge } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import {
    formatDate,
    formatDateRange,
    statusLabel,
    warTone,
  } from "#lib/ojt/format.js";
  import type { WarStatus } from "#lib/ojt/views.js";
  import { z } from "zod";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const rows = $derived(data.queue.ok ? data.queue.value : []);

  const warStatuses = [
    "draft",
    "hours_recorded",
    "in_review",
    "none",
    "returned",
  ] as const satisfies readonly WarStatus[];

  const isWarStatus = (value: string): value is WarStatus =>
    warStatuses.some((status) => status === value);

  const toneFor = (status: string) =>
    isWarStatus(status) ? warTone[status] : undefined;

  const messageFailureSchema = z.object({ message: z.string() });

  const failureMessage = (
    value: { ok: boolean; failure?: unknown },
    fallback: string
  ) => {
    if (value.ok) {
      return "";
    }

    const { failure } = value;
    const parsed = messageFailureSchema.safeParse(failure);

    return parsed.success ? parsed.data.message : fallback;
  };

  
  const searchForm = createForm(() => ({
    defaultValues: { search: data.search },
    onSubmit: async ({ value }) => {
      const search = value.search.trim();
      await goto(
        search.length > 0
          ? `/adviser/war?search=${encodeURIComponent(search)}`
          : "/adviser/war"
      );
    },
  }));

  $effect(() => {
    const { search } = data;
    
    
    untrack(() => {
      searchForm.setFieldValue("search", search);
    });
  });
</script>

<svelte:head>
  <title>Weekly report queue · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Each row is one signed report. Record the hours from the signed copy, or return the report with a reason."
    title="Weekly report queue"
  />

  <Card>
    <CardContent>
      <form
        class="flex flex-wrap items-end gap-3"
        method="get"
        onsubmit={(event) => {
          event.preventDefault();
          void searchForm.handleSubmit();
        }}
      >
        <searchForm.Field name="search">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="war-search">Search by student</Field.Label>
              <Input
                class="w-64"
                id="war-search"
                name={field.name}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="search"
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </searchForm.Field>
        <Button size="lg" type="submit" variant="outline">Search</Button>
      </form>
    </CardContent>
  </Card>

  {#if !data.queue.ok}
    <Banner
      description={failureMessage(data.queue, "The queue is not available.")}
      title="The queue is not available"
      tone="warning"
    />
  {:else if rows.length === 0}
    <EmptyState
      description={data.search
        ? "No report matches this search."
        : "Signed reports appear here when your students upload them."}
      title="No report waits"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Reports</CardTitle>
        <CardDescription>
          A returned report keeps its history. The hours count once.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#each rows as row (row.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{row.studentName}</p>
                <p class="text-[13px] text-muted-foreground">
                  Week {row.weekNumber} · {formatDateRange(row.weekStart, row.weekEnd)}
                </p>
                <p class="text-[13px] text-muted-foreground">
                  Arrived {formatDate(row.submittedAt)} · revision {row.revision}
                </p>
              </div>
              <StatusBadge label={statusLabel(row.status)} tone={toneFor(row.status) ?? "neutral"} />
            </div>
            {#if row.returnReason}
              <p class="mt-2 text-[13px] leading-5 text-foreground">
                Reason: {row.returnReason}
              </p>
            {/if}
            <div class="mt-3 flex flex-wrap gap-2">
              <Button href={`/adviser/war/${row.id}`} size="lg">Open the report</Button>
              {#if row.signedFile}
                <Button href={row.signedFile.href} size="lg" variant="outline">
                  Download the signed file
                </Button>
              {/if}
            </div>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
