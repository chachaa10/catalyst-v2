<script lang="ts">
  import {
    Banner,
    EmptyState,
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
  import {
    applicationTone,
    formatDate,
    offerTone,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const applications = $derived(
    data.applications.ok ? data.applications.value : []
  );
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
      <Button href="/student/postings">Find a company</Button>
    {/snippet}
  </PageHeader>

  {#if !data.applications.ok}
    <Banner
      description={data.applications.failure.message}
      title="Applications are not available"
      tone="warning"
    />
  {:else if applications.length === 0}
    <EmptyState
      description="Apply to a published posting, or bring an outside company to your adviser."
      title="No application yet"
    />
  {:else}
    <div class="grid gap-3">
      {#each applications as application (application.id)}
        <Card>
          <CardHeader class="gap-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">
                  {application.postingTitle}
                </CardTitle>
                <CardDescription>{application.companyName}</CardDescription>
              </div>
              <StatusBadge
                label={statusLabel(application.status)}
                tone={applicationTone[application.status]}
              />
            </div>
          </CardHeader>
          <CardContent class="space-y-3">
            <p class="text-[13px] text-muted-foreground">
              Sent {formatDate(application.submittedAt)}
              {#if application.nextStepAt}
                · next step {formatDate(application.nextStepAt)}
              {/if}
            </p>
            {#if application.offerStatus}
              <div class="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={`Offer ${statusLabel(application.offerStatus)}`}
                  tone={offerTone[application.offerStatus]}
                />
                {#if application.offerDeadline}
                  <span class="text-[13px] text-muted-foreground">
                    Answer by {formatDate(application.offerDeadline)}
                  </span>
                {/if}
              </div>
            {/if}
            <Button href={`/student/applications/${application.id}`} variant="outline">
              Open the application
            </Button>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
