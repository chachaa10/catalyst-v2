<script lang="ts">
  import { goto } from "$app/navigation";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";

  import {
    Banner,
    EmptyState,
    FilterBar,
    FilterSelect,
    PageHeader,
    StatusBadge
  } from "#lib/components/app/index.js";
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
  import { buildOptions } from "#lib/admin/filter-options.ts";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import { employerOptions } from "@/routes/(employer)/employer/employer-query.js";

  let { data }: PageProps = $props();

  const client = useQueryClient();

  const options = $derived(
    employerOptions({
      client,
      initialData: {
        applications: data.applications,
        search: data.search,
        status: data.status,
      },
      params: { search: data.search, status: data.status },
      parts: ["applications", data.search, data.status],
      scope: data.scope,
      url: "/employer/data/applications",
    })
  );

  const query = createQuery(() => options);

  const confirmed: {
    applications: PageProps["data"]["applications"];
    search: string;
    status: string;
  } = $derived(
    query.data ?? {
      applications: data.applications,
      search: data.search,
      status: data.status,
    }
  );

  const applications = $derived(
    confirmed.applications.ok ? confirmed.applications.value : []
  );

  const statusOptions = buildOptions("All states", [
    "submitted",
    "under_review",
    "shortlisted",
    "interview",
    "offered",
    "accepted",
    "rejected",
    "withdrawn"
  ]);

  const activeFilters = $derived(
    [data.search, data.status].filter(Boolean).length
  );

  const filterForm = createForm(() => ({
    defaultValues: { search: data.search, status: data.status },
    onSubmit: async ({ value }) => {
      const params = new URLSearchParams();

      if (value.search.trim()) {params.set("search", value.search.trim());}

      if (value.status) {params.set("status", value.status);}

      const search = params.toString();
      await goto(search ? `/employer/applications?${search}` : "/employer/applications");
    },
  }));

  $effect(() => {
    const { search, status } = data;
    untrack(() => {
      filterForm.setFieldValue("search", search);
      filterForm.setFieldValue("status", status);
    });
  });
</script>

<svelte:head>
  <title>Applications · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Name, program, and year level only. The student folder and the journal stay with the school."
    title="Application queue"
  />

  <FilterBar activeCount={activeFilters}>
    {#snippet children()}
      <form
        action="/employer/applications"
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
              <Label for="queue-search">Search</Label>
              <Input
                class="h-12 w-64"
                id="queue-search"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                placeholder="Posting or company"
                type="search"
                value={field.state.value}
              />
            </div>
          {/snippet}
        </filterForm.Field>
        <filterForm.Field name="status">
          {#snippet children(field)}
            <div class="grid gap-1.5">
              <Label for="queue-status">State</Label>
              <FilterSelect
                class="h-12 w-48"
                id="queue-status"
                name={field.name}
                onValueChange={(value) => {
                  field.handleBlur();
                  field.handleChange(value);
                }}
                options={statusOptions}
                value={field.state.value}
              />
            </div>
          {/snippet}
        </filterForm.Field>
        <Button class="h-12" type="submit" variant="outline">Apply</Button>
      </form>
    {/snippet}
  </FilterBar>

  {#if query.isRefetchError}
    <Banner
      description="The queue could not refresh. Reopen the application queue to check the list."
      title="The refresh failed"
      tone="warning"
    />
  {/if}

  {#if !confirmed.applications.ok}
    <Banner
      description={confirmed.applications.failure.message}
      title="The queue is not available"
      tone="warning"
    />
  {:else if applications.length === 0}
    <EmptyState
      description="Applications arrive after you publish a posting."
      title="No application yet"
    />
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Applications</CardTitle>
        <CardDescription>
          Send the first useful answer within five school days. Opening a row does not count.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#each applications as application (application.applicationId)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground">
                {application.studentName}
              </p>
              <p class="text-[13px] text-muted-foreground">
                {application.programCode.toUpperCase()} · year {application.yearLevel} ·
                {application.postingTitle}
              </p>
              <p class="text-[13px] text-muted-foreground">
                Sent {formatManilaDateTime(application.submittedAt)}
              </p>
              {#if application.offerStatus}
                <StatusBadge
                  class="mt-1"
                  label={`Offer ${statusLabel(application.offerStatus)}`}
                  tone={offerTone[application.offerStatus]}
                />
              {/if}
            </div>
            <div class="flex items-center gap-2">
              <StatusBadge
                label={statusLabel(application.status)}
                tone={applicationTone[application.status]}
              />
              <Button
                href={`/employer/applications/${application.applicationId}`}
                size="sm"
                variant="outline"
              >
                Open
              </Button>
            </div>
          </div>
        {/each}
      </CardContent>
    </Card>
  {/if}
</div>
