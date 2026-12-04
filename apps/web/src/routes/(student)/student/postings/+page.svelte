<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { untrack } from "svelte";
  import CalendarClockIcon from "@lucide/svelte/icons/calendar-clock";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";
  import UsersIcon from "@lucide/svelte/icons/users";

  import {
    Banner,
    EmptyState,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/types.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";
  import { postingEligibilityNote } from "#lib/ojt/posting-eligibility.js";
  import type { PostingEligibilityState } from "#lib/ojt/posting-eligibility.js";
  import SearchForm from "@/routes/(student)/student/search-form.svelte";

  import { postingBoardOptions } from "./posting-query.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let search = $state(untrack(() => data.search));
  const board = $derived({ ...data, search });

  const options = $derived(
    postingBoardOptions(
      data.scope,
      board,
      search === data.search ? data : undefined
    )
  );

  const query = createQuery(() => options);
  const confirmed = $derived(query.data ?? data);

  const postings = $derived(confirmed.postings.ok ? confirmed.postings.value : []);
  const student = $derived(confirmed.student.ok ? confirmed.student.value : null);
  const appliedIds = $derived(new Set(confirmed.appliedPostingIds));

  const noteFor = (posting: (typeof postings)[number]) =>
    postingEligibilityNote({
      alreadyApplied: appliedIds.has(posting.id),
      hasActivePlacement: student?.placementState === "active",
      ojtStartYear: posting.ojtStartYear,
      yearLevel: student?.yearLevel ?? null,
    });

  const eligibilityTone: Record<PostingEligibilityState, StatusTone> = {
    applied: "active",
    blocked: "warning",
    open: "success",
    unknown: "neutral",
  };

  const postingHref = (postingId: string) =>
    search.length > 0
      ? `/student/postings/${postingId}?search=${encodeURIComponent(search)}`
      : `/student/postings/${postingId}`;
</script>

<svelte:head>
  <title>Postings · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Compare the published postings for your program and the active term. An offer is not clearance to start OJT."
    title="Find a company"
  >
    {#snippet actions()}
      <Button href="/student/applications" size="lg" variant="outline">My applications</Button>
    {/snippet}
  </PageHeader>

  <div class="flex flex-wrap items-end gap-3">
    <SearchForm
      id="posting-search"
      onSearch={(term) => {
        search = term;
      }}
      placeholder="Posting title"
      value={data.search}
    />
    {#if search.length > 0}
      <Button
        href="/student/postings"
        size="lg"
        variant="ghost"
        onclick={() => {
          search = "";
        }}
      >Clear the search</Button>
    {/if}
  </div>

  {#if query.isFetching && search.length > 0}
    <p class="text-sm text-muted-foreground" role="status">Refreshing the postings…</p>
  {/if}

  {#if !confirmed.postings.ok}
    <Banner
      description={confirmed.postings.failure.message}
      title="Postings are not available"
      tone="warning"
    />
  {:else if !confirmed.applicationsOk}
    <Banner
      description="The list cannot read your applications, so an applied posting may look open. Reload the page before you apply."
      title="Your application state is not available"
      tone="warning"
    />
  {:else if !confirmed.studentOk}
    <Banner
      description="The list cannot read your year level and placement state, so each card shows the posting rule only. The school checks your record when you apply."
      title="Your eligibility is not available"
      tone="warning"
    />
  {:else if postings.length === 0 && search.length > 0}
    <EmptyState
      description={`No published posting matches "${search}". Clear the search to see every open posting for your program.`}
      title="No posting matches your search"
    >
      {#snippet action()}
        <Button
          href="/student/postings"
          size="lg"
          variant="outline"
          onclick={() => {
            search = "";
          }}
        >Clear the search</Button>
      {/snippet}
    </EmptyState>
  {:else if postings.length === 0}
    <EmptyState
      description="Your program has no published posting in the active term. You can also bring a company that you found outside Catalyst to your adviser."
      title="No open posting"
    />
  {:else}
    <div class="grid gap-3">
      {#each postings as posting (posting.id)}
        {@const note = noteFor(posting)}
        <Card>
          <CardHeader class="gap-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">{posting.title}</CardTitle>
                <CardDescription>
                  {posting.companyName} · {posting.programCode.toUpperCase()} · {posting.workMode}
                </CardDescription>
              </div>
              <StatusBadge
                label={note.label}
                tone={eligibilityTone[note.state]}
              />
            </div>
          </CardHeader>
          <CardContent class="space-y-3">
            <dl class="grid gap-2 text-[13px] text-muted-foreground sm:grid-cols-3">
              <div class="flex items-center gap-2">
                <MapPinIcon class="size-4 shrink-0" aria-hidden="true" />
                <dt class="sr-only">Location</dt>
                <dd class="min-w-0 break-words">{posting.location}</dd>
              </div>
              <div class="flex items-center gap-2">
                <CalendarClockIcon class="size-4 shrink-0" aria-hidden="true" />
                <dt class="sr-only">Application deadline</dt>
                <dd>Apply by {formatManilaDate(posting.applicationDeadline)}</dd>
              </div>
              <div class="flex items-center gap-2">
                <UsersIcon class="size-4 shrink-0" aria-hidden="true" />
                <dt class="sr-only">Slots</dt>
                <dd>
                  {posting.slots - posting.filledSlots} of {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} free
                </dd>
              </div>
            </dl>
            <p class="text-[13px] leading-5 text-foreground">{note.detail}</p>
            <Button href={postingHref(posting.id)} size="lg" variant="outline">
              Open the posting
            </Button>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The postings could not refresh. Reopen Find a company to check the list."
      tone="warning"
    />
  {/if}
</div>
