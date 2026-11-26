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
  import { applicationTone, formatDate, statusLabel } from "#lib/ojt/format.js";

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
    description="Name, program, and year level only. The student folder and the journal stay with the school."
    title="Application queue"
  />

  {#if !data.applications.ok}
    <Banner
      description={data.applications.failure.message}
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
        {#each applications as application (application.id)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-foreground">
                {application.studentName}
              </p>
              <p class="text-[13px] text-muted-foreground">
                {application.programCode} · year {application.yearLevel} · {application.postingTitle}
              </p>
              <p class="text-[13px] text-muted-foreground">
                Sent {formatDate(application.submittedAt)}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <StatusBadge
                label={statusLabel(application.status)}
                tone={applicationTone[application.status]}
              />
              <Button
                href={`/employer/applications/${application.id}`}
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
