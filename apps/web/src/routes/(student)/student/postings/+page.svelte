<script lang="ts">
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
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";
  import { postingEligibilityNote } from "#lib/ojt/posting-eligibility.js";
  import type { PostingEligibilityState } from "#lib/ojt/posting-eligibility.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const postings = $derived(data.postings.ok ? data.postings.value : []);
  const student = $derived(data.student.ok ? data.student.value : null);
  const appliedIds = $derived(new Set(data.appliedPostingIds));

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
    data.search.length > 0
      ? `/student/postings/${postingId}?search=${encodeURIComponent(data.search)}`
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

  <form class="flex flex-wrap items-end gap-3" method="get" role="search">
    <div class="grid gap-1.5">
      <Label for="posting-search">Search</Label>
      <Input
        class="w-64"
        id="posting-search"
        name="search"
        placeholder="Posting title"
        type="search"
        value={data.search}
      />
    </div>
    <Button type="submit" size="lg" variant="outline">Search</Button>
    {#if data.search.length > 0}
      <Button href="/student/postings" size="lg" variant="ghost">Clear the search</Button>
    {/if}
  </form>

  {#if !data.postings.ok}
    <Banner
      description={data.postings.failure.message}
      title="Postings are not available"
      tone="warning"
    />
  {:else if !data.applicationsOk}
    <Banner
      description="The list cannot read your applications, so an applied posting may look open. Reload the page before you apply."
      title="Your application state is not available"
      tone="warning"
    />
  {:else if !data.studentOk}
    <Banner
      description="The list cannot read your year level and placement state, so each card shows the posting rule only. The school checks your record when you apply."
      title="Your eligibility is not available"
      tone="warning"
    />
  {:else if postings.length === 0 && data.search.length > 0}
    <EmptyState
      description={`No published posting matches "${data.search}". Clear the search to see every open posting for your program.`}
      title="No posting matches your search"
    >
      {#snippet action()}
        <Button href="/student/postings" size="lg" variant="outline">Clear the search</Button>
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
</div>
