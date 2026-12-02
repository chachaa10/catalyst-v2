<script lang="ts">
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
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import ClosePostingForm from "./close-posting-form.svelte";
  import CreatePostingForm from "./create-posting-form.svelte";
  import { employerOptions } from "../employer-query.js";

  let { data, form }: PageProps = $props();

  const client = useQueryClient();
  const scope = $derived(data.scope);
  const options = $derived(
    employerOptions({
      client,
      initialData: { postings: data.postings, programs: data.programs, today: data.today },
      params: { search: data.search },
      parts: ["postings", data.search],
      scope,
      url: "/employer/data/postings",
    })
  );
  const query = createQuery(() => options);
  const confirmed: {
    postings: PageProps["data"]["postings"];
    programs: PageProps["data"]["programs"];
    today: string;
  } = $derived(
    query.data ?? { postings: data.postings, programs: data.programs, today: data.today }
  );
  const postings = $derived(confirmed.postings.ok ? confirmed.postings.value : []);
  const programs = $derived(confirmed.programs.ok ? confirmed.programs.value : []);
  const canChooseProgram = $derived(confirmed.programs.ok && programs.length > 0);
  const actionForm: Record<string, unknown> = $derived(
    (form ?? {}) as Record<string, unknown>
  );
  const failure = $derived("error" in actionForm ? String(actionForm.error) : "");
  const kept = $derived(
    "values" in actionForm
      ? (actionForm.values as Record<string, string> | undefined)
      : undefined
  );
  const fieldErrors = $derived(
    "errors" in actionForm
      ? (actionForm.errors as Partial<Record<string, string[]>> | undefined)
      : undefined
  );
</script>

<svelte:head>
  <title>Postings · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="A posting is visible after you publish it. Edit it before the first application, or close it and open a new one."
    title="Postings"
  >
    {#snippet actions()}
      <Button href="/employer/applications" variant="outline">Application queue</Button>
    {/snippet}
  </PageHeader>

  {#if failure}
    <Banner
      description={kept ? `${failure} Your entries stay in this form.` : failure}
      title={kept ? "The opening is not saved" : undefined}
      tone="error"
    />
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The postings could not refresh. Reopen the postings to check the list."
      title="The refresh failed"
      tone="warning"
    />
  {/if}

  {#if !confirmed.postings.ok}
    <Banner
      description={confirmed.postings.failure.message}
      title="The postings are not available"
      tone="warning"
    />
  {:else if postings.length === 0}
    <EmptyState
      description="Create the first posting below. A draft publishes after the company and the representative pass review."
      title="No posting yet"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Your postings</CardTitle>
      </CardHeader>
      <CardContent class="space-y-3">
        {#each postings as posting (posting.id)}
          <div class="rounded-lg border border-border bg-card p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{posting.title}</p>
                <p class="text-[13px] text-muted-foreground">
                  {posting.programCode.toUpperCase()} · {posting.workMode} · {posting.filledSlots} of
                  {posting.slots} filled · {posting.applicationCount} application{#if posting.applicationCount === 1}{:else}s{/if}
                </p>
                <p class="text-[13px] text-muted-foreground">
                  Apply by {formatManilaDate(posting.applicationDeadline)}
                </p>
              </div>
              <StatusBadge label={statusLabel(posting.status)} tone={postingTone[posting.status]} />
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <Button href={`/employer/postings/${posting.id}`} size="sm" variant="outline">
                Open the posting
              </Button>
              {#if posting.status === "published"}
                <ClosePostingForm
                  postingId={posting.id}
                  queryKey={options.queryKey}
                  {scope}
                />
              {/if}
            </div>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Create a posting</CardTitle>
      <CardDescription>
        The dates use Philippine time. A draft does not reach a student.
      </CardDescription>
    </CardHeader>
    <CardContent>
      {#if !confirmed.programs.ok}
        <Banner
          description={confirmed.programs.failure.message}
          title="The program list is not available"
          tone="warning"
        />
      {:else if !canChooseProgram}
        <Banner
          description="Your account holds no program to post for. The Admin sets the program and the section course first."
          title="No program"
          tone="warning"
        />
      {/if}

      <CreatePostingForm
        {canChooseProgram}
        initialErrors={fieldErrors}
        initialValues={kept}
        {programs}
        queryKey={options.queryKey}
        {scope}
        today={confirmed.today}
      />
    </CardContent>
  </Card>
</div>
