<script lang="ts">
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";

  import { Banner, EmptyState, StatusBadge } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import SearchForm from "@/routes/(student)/student/search-form.svelte";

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
  <StudentPageHeader
    description="Each application keeps its own state. The company answers first. The adviser folder check still controls the start."
    title="My applications"
  />

  {#if data.applications.ok && (applications.length > 0 || data.search.length > 0)}
    <div class="flex flex-wrap items-end gap-3">
      <div class="max-w-[30rem]">
        <SearchForm
          id="application-search"
          placeholder="Posting or company"
          value={data.search}
        />
      </div>
      {#if data.search.length > 0}
        <Button href="/student/applications" size="lg" variant="ghost">Clear the search</Button>
      {/if}
      {#if applications.length > 0}
        <p class="text-sm font-normal text-muted-foreground tabular-nums">
          {applications.length} application{#if applications.length === 1}{:else}s{/if}
        </p>
      {/if}
    </div>
  {/if}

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
        <Button href="/student/applications" size="lg">Clear the search</Button>
      {/snippet}
    </EmptyState>
  {:else if applications.length === 0}
    <EmptyState
      description="Apply to a published posting, or bring an outside company to your adviser."
      title="No application yet"
    />
  {:else}
    <div class="overflow-hidden rounded-2xl bg-card">
      <ul class="divide-y divide-border/70">
        {#each applications as application (application.applicationId)}
          <li>
            <a
              href={applicationHref(application.applicationId)}
              class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4 transition-colors hover:bg-primary-soft/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none sm:p-5"
            >
              <div class="min-w-0 flex-1 basis-64">
                <div class="space-y-1">
                  <span
                    class="block text-base font-semibold text-balance text-foreground"
                  >{application.postingTitle}</span>
                  <p class="text-sm font-normal break-words text-muted-foreground">
                    {application.companyName} · {application.programCode.toUpperCase()}
                  </p>
                </div>
                <div
                  class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-normal tabular-nums text-muted-foreground"
                >
                  <span>
                    Sent {formatManilaDateTime(application.submittedAt)}
                  </span>
                  {#if application.nextStepAt}
                    <span>Next step {formatManilaDateTime(application.nextStepAt)}</span>
                  {/if}
                </div>
              </div>
              <div class="flex shrink-0 flex-col items-end gap-2 text-right">
                {#if application.offerStatus === "open" && application.offerDeadline}
                  <span
                    class="text-sm font-semibold tabular-nums text-wallet-deep"
                  >
                    Answer by {formatManilaDate(application.offerDeadline)}
                  </span>
                {/if}
                <div class="flex flex-wrap items-center justify-end gap-3">
                  {#if application.offerStatus === "declined" || application.offerStatus === "expired"}
                    <StatusBadge
                      class="shrink-0"
                      label={`Offer ${statusLabel(application.offerStatus)}`}
                      tone={offerTone[application.offerStatus]}
                    />
                  {/if}
                  <StatusBadge
                    class="shrink-0"
                    label={statusLabel(application.status)}
                    tone={applicationTone[application.status]}
                  />
                  <ArrowRightIcon
                    class="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</div>
