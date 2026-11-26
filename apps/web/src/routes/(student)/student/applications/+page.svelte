<script lang="ts">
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
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { applicationGuidance } from "#lib/ojt/application-guidance.js";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const applications = $derived(
    data.applications.ok ? data.applications.value : []
  );

  const applicationHref = (applicationId: string) =>
    data.search.length > 0
      ? `/student/applications/${applicationId}?search=${encodeURIComponent(data.search)}`
      : `/student/applications/${applicationId}`;
</script>

<svelte:head>
  <title>Applications · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Each application keeps its own state. The company answers first. The adviser folder check still controls the start."
    title="My applications"
  >
    {#snippet actions()}
      <Button href="/student/postings" size="lg">Find a company</Button>
    {/snippet}
  </PageHeader>

  <form class="flex flex-wrap items-end gap-3" method="get" role="search">
    <div class="grid gap-1.5">
      <Label for="application-search">Search</Label>
      <Input
        class="w-64"
        id="application-search"
        name="search"
        placeholder="Posting or company"
        type="search"
        value={data.search}
      />
    </div>
    <Button type="submit" size="lg" variant="outline">Search</Button>
    {#if data.search.length > 0}
      <Button href="/student/applications" size="lg" variant="ghost">Clear the search</Button>
    {/if}
  </form>

  {#if !data.applications.ok}
    <Banner
      description={data.applications.failure.message}
      title="Applications are not available"
      tone="warning"
    />
  {:else if applications.length === 0 && data.search.length > 0}
    <EmptyState
      description={`No application matches "${data.search}". Clear the search to see every application.`}
      title="No application matches your search"
    >
      {#snippet action()}
        <Button href="/student/applications" size="lg" variant="outline">Clear the search</Button>
      {/snippet}
    </EmptyState>
  {:else if applications.length === 0}
    <EmptyState
      description="Apply to a published posting, or bring an outside company to your adviser."
      title="No application yet"
    />
  {:else}
    <div class="grid gap-3">
      {#each applications as application (application.applicationId)}
        {@const guidance = applicationGuidance({
          offerStatus: application.offerStatus,
          status: application.status
        })}
        <Card>
          <CardHeader class="gap-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">
                  {application.postingTitle}
                </CardTitle>
                <CardDescription>
                  {application.companyName} · {application.programCode.toUpperCase()}
                </CardDescription>
              </div>
              <StatusBadge
                label={statusLabel(application.status)}
                tone={applicationTone[application.status]}
              />
            </div>
          </CardHeader>
          <CardContent class="space-y-3">
            <p class="text-[13px] text-muted-foreground">
              Sent {formatManilaDateTime(application.submittedAt)}
              {#if application.nextStepAt}
                · next step {formatManilaDateTime(application.nextStepAt)}
              {/if}
            </p>
            <p class="text-[13px] leading-5 text-foreground">
              Next: {guidance.nextActorLabel}. {guidance.nextAction}
            </p>
            {#if application.offerStatus}
              <div class="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={`Offer ${statusLabel(application.offerStatus)}`}
                  tone={offerTone[application.offerStatus]}
                />
                {#if application.offerDeadline}
                  <span class="text-[13px] text-muted-foreground">
                    Answer by {formatManilaDate(application.offerDeadline)}
                  </span>
                {/if}
              </div>
            {/if}
            <Button href={applicationHref(application.applicationId)} size="lg" variant="outline">
              Open the application
            </Button>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
